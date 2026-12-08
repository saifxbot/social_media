'use client';

import { useQuery } from '@tanstack/react-query';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Heart, MessageCircle, Repeat, Share2, X, Plus, MoreVertical, Flag, Settings, Check } from 'lucide-react';
import { useSearchParams, usePathname } from 'next/navigation';
import { useCallback, useMemo, useState, useEffect, useRef, type MouseEvent } from 'react';
import { useSession } from 'next-auth/react';
import format from 'date-fns/format';
import { formatDistanceToNowStrict } from 'date-fns';
import { useOverlayTriggerState } from 'react-stately';
import { Modal } from '@/components/shared/modals';
import { getComments } from '@/lib/client_data_fetching/getComments';
import { getReplies } from '@/lib/client_data_fetching/getReplies';
import { GetComment, GetPost } from '@/types/definitions';
import { cn } from '@/lib/cn';
import { usePostLikesMutations } from '@/features/posts';
import { getRepostTarget } from '@/lib/posts/getRepostTarget';
import { useCreatePostModal } from '@/hooks/useCreatePostModal';
import { CommentCreate } from '@/components/comments';
import { useCreateCommentMutations } from '@/features/comments';
import { ShareModal } from '@/app/(protected)/videos/components/ShareModal';
import { AddToPlaylistDialog } from '@/app/(protected)/videos/components/AddToPlaylistDialog';
import { ReportVideoDialog } from '@/app/(protected)/videos/components/ReportVideo';
import { VideoPlayer, ShortsPlayer } from '@/components/videos';
import type { VideoQualityControl } from '@/components/videos/VideoPlayer';
import { VideoPolicyGate } from '@/components/videos/VideoPolicyGate';
import { useEngagementTracking } from '@/hooks/useEngagementTracking';
import { CONTENT_SOURCE, CONTENT_TYPE, type ShareMethod } from '@/lib/analytics-events';
import { resolveContentSourceFromPath } from '@/lib/analytics/business-page-post-analytics';
import { useBusinessPagePostAnalytics } from '@/hooks/useBusinessPagePostAnalytics';
import type { PostLikeAnalyticsContext } from '@/features/posts/hooks/usePostLikesMutations';
import { AmanahImage } from '@/components/shared/amanah';
import { useFeatureFlag } from '@/hooks/useFeatureFlags';
import { FeatureFlagKey } from '@/lib/featureFlagKeys';
import { ReportCommentButton } from '@/components/shared/report/ReportCommentButton';
import { getDateFnsLocale } from '@/i18n/dateFnsLocale';
import { useLocale, useTranslations } from 'next-intl';

const MODAL_TRANSITION = { duration: 0.18 };

function getInitials(name: string) {
  const parts = name.trim().split(/\s+/);
  const first = parts[0]?.[0] ?? '';
  const second = parts[1]?.[0] ?? '';
  return (first + second).toUpperCase() || name.slice(0, 2).toUpperCase();
}

function CommentRepliesList({ parentId }: { parentId: number }) {
  const t = useTranslations('comments');
  const dateLocale = getDateFnsLocale(useLocale());
  const {
    data: replies,
    isPending,
    isError,
  } = useQuery<GetComment[]>({
    queryKey: ['comments', parentId, 'replies'],
    queryFn: () => getReplies({ parentId }),
  });

  if (isPending) {
    return <p className="mt-2 pl-8 text-[10px] text-muted-foreground">{t('loadingReplies')}</p>;
  }

  if (isError) {
    return <p className="mt-2 pl-8 text-[10px] text-red-500">{t('errorLoadingReplies')}</p>;
  }

  if (!replies?.length) {
    return null;
  }

  return (
    <div className="mt-2 flex flex-col gap-4 border-l border-border pl-8">
      {replies.map((reply) => {
        const replyInitials = getInitials(reply.user.name ?? reply.user.username ?? '?');
        return (
          <div key={reply.id} className="flex flex-col gap-1.5">
            <div className="flex items-center gap-2">
              <div className="flex h-5 w-5 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#E5E5EA]">
                {reply.user.profilePhoto ? (
                  <img src={reply.user.profilePhoto} alt="" className="h-full w-full object-cover" />
                ) : (
                  <span className="text-[8px] font-medium leading-3 text-[#5FA0FA]">{replyInitials}</span>
                )}
              </div>
              <span className="text-[10px] font-medium leading-3 text-foreground">
                {reply.user.name ?? reply.user.username}
              </span>
              <span className="text-[9px] font-light text-muted-foreground">
                {t('timeAgo', {
                  time: formatDistanceToNowStrict(new Date(reply.createdAt), { locale: dateLocale }),
                })}
              </span>
            </div>
            <p className="text-xs font-light leading-4 tracking-[-0.24px] text-foreground">{reply.content}</p>
            <ReportCommentButton
              commentId={reply.id}
              authorId={reply.user.id}
              className="w-fit text-[10px] font-semibold text-muted-foreground transition-colors hover:text-foreground"
            />
          </div>
        );
      })}
    </div>
  );
}

function CommentItem({ comment }: { comment: GetComment }) {
  const t = useTranslations('comments');
  const tCommon = useTranslations('common');
  const dateLocale = getDateFnsLocale(useLocale());
  const { user, content } = comment;
  const initials = getInitials(user.name ?? user.username ?? '?');
  const { data: session } = useSession();
  const [isReplying, setIsReplying] = useState(false);
  // Replies follow the admin COMMENTS_ENABLED feature flag (checklist item 4).
  const commentsEnabled = useFeatureFlag(FeatureFlagKey.COMMENTS_ENABLED);
  const [replyContent, setReplyContent] = useState('');
  const [repliesShown, setRepliesShown] = useState(false);

  const { createReplyMutation } = useCreateCommentMutations();

  const handleReplySubmit = useCallback(() => {
    if (!replyContent.trim()) return;
    createReplyMutation.mutate(
      {
        parentId: comment.id,
        content: replyContent,
      },
      {
        onSuccess: () => {
          setReplyContent('');
          setIsReplying(false);
          setRepliesShown(true);
        },
      },
    );
  }, [replyContent, comment.id, createReplyMutation]);

  return (
    <div className="flex flex-col gap-2">
      {/* Author & Header */}
      <div className="flex items-center gap-2">
        <div className="flex h-6 w-6 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#E5E5EA]">
          {user.profilePhoto ? (
            <img src={user.profilePhoto} alt="" className="h-full w-full object-cover" />
          ) : (
            <span className="text-[10px] font-medium leading-4 text-[#5FA0FA]">{initials}</span>
          )}
        </div>
        <span className="text-xs font-medium leading-4 text-foreground">{user.name ?? user.username}</span>
      </div>

      {/* Content */}
      <p className="text-xs font-light leading-4 tracking-[-0.24px] text-foreground">{content}</p>

      {/* Actions / Meta row */}
      <div className="flex select-none items-center gap-3 text-[10px] text-muted-foreground">
        <span>{t('timeAgo', { time: formatDistanceToNowStrict(new Date(comment.createdAt)) })}</span>
        {commentsEnabled && (
          <button
            onClick={() => setIsReplying((prev) => !prev)}
            type="button"
            className="font-semibold transition-colors hover:text-foreground">
            {t('reply')}
          </button>
        )}
        <ReportCommentButton
          commentId={comment.id}
          authorId={comment.user.id}
          className="font-semibold transition-colors hover:text-foreground"
        />
        {comment._count.replies > 0 && (
          <button
            onClick={() => setRepliesShown((prev) => !prev)}
            type="button"
            className="font-semibold text-blue-500 transition-colors hover:text-blue-600">
            {repliesShown ? t('hideReplies') : t('showReplies', { count: comment._count.replies })}
          </button>
        )}
      </div>

      {/* Inline Reply Input Form */}
      {commentsEnabled && isReplying && (
        <div className="mt-2 flex w-full items-start gap-2 pl-8">
          <div className="flex h-5 w-5 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#E5E5EA]">
            {(session?.user as any)?.image ? (
              <img src={(session?.user as any)?.image} alt="" className="h-full w-full object-cover" />
            ) : (
              <span className="text-[8px] font-medium leading-3 text-[#5FA0FA]">
                {getInitials(session?.user?.name ?? '?')}
              </span>
            )}
          </div>
          <div className="flex flex-1 flex-col gap-1.5">
            <textarea
              value={replyContent}
              onChange={(e) => setReplyContent(e.target.value)}
              placeholder={t('replyToName', { name: user.username || user.name })}
              className="min-h-[36px] w-full resize-none rounded-lg border border-border bg-background p-2 text-xs text-foreground outline-none transition-colors focus:border-[#5FA0FA]"
              rows={1}
              autoFocus
            />
            <div className="flex justify-end gap-2">
              <button
                onClick={() => {
                  setIsReplying(false);
                  setReplyContent('');
                }}
                type="button"
                className="rounded px-2 py-1 text-[10px] font-semibold text-muted-foreground transition-colors hover:bg-muted">
                {tCommon('cancel')}
              </button>
              <button
                onClick={handleReplySubmit}
                disabled={!replyContent.trim() || createReplyMutation.isPending}
                type="button"
                className="rounded bg-[#5FA0FA] px-2 py-1 text-[10px] font-semibold text-white transition-colors hover:bg-blue-600 disabled:opacity-50">
                {createReplyMutation.isPending ? t('sending') : t('reply')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Nested Replies List */}
      {repliesShown && <CommentRepliesList parentId={comment.id} />}
    </div>
  );
}

function CommentsList({ postId }: { postId: number }) {
  const t = useTranslations('comments');
  const {
    data: comments,
    isPending,
    isError,
  } = useQuery<GetComment[]>({
    queryKey: ['posts', postId, 'comments'],
    queryFn: () => getComments({ postId }),
  });

  if (isPending) {
    return (
      <div className="flex flex-col gap-6 py-2">
        {[0, 1, 2].map((id) => (
          <div key={`comment-skeleton-${id}`} className="flex flex-col gap-2">
            <div className="flex items-center gap-2">
              <div className="h-6 w-6 animate-pulse rounded-full bg-[#E5E5EA]" />
              <div className="h-3 w-24 animate-pulse rounded bg-[#E5E5EA]" />
            </div>
            <div className="h-4 w-full animate-pulse rounded bg-[#E5E5EA]" />
          </div>
        ))}
      </div>
    );
  }

  if (isError) {
    return <p className="px-0 py-3 text-xs text-muted-foreground">{t('loadError')}</p>;
  }

  if (!comments?.length) {
    return <p className="px-0 py-3 text-center text-xs italic text-muted-foreground/70">{t('empty')}</p>;
  }

  return (
    <div className="flex flex-col gap-6 overflow-y-auto px-0 py-2">
      {comments.map((comment) => (
        <CommentItem key={comment.id} comment={comment} />
      ))}
    </div>
  );
}

function PostHeader({ post }: { post: GetPost }) {
  const dateLocale = getDateFnsLocale(useLocale());
  const dateLabel = format(new Date(post.createdAt), 'MMM d, yyyy', { locale: dateLocale });
  return (
    <div className="flex flex-col gap-2">
      {post.content && (
        <p className="text-base font-normal leading-6 tracking-[-0.32px] text-foreground">{post.content}</p>
      )}
      <div className="flex items-center gap-[10px] text-sm text-foreground">
        <span className="h-[13px] w-px bg-[#E5E5EA]" />
        <span className="leading-5">{dateLabel}</span>
        <span className="h-[13px] w-px bg-[#E5E5EA]" />
      </div>
    </div>
  );
}

function StatsRow({
  post,
  postAnalytics,
  onShareClick,
  onSaveClick,
  onReportClick,
  quality,
}: {
  quality?: VideoQualityControl | null;
  post: GetPost;
  postAnalytics?: PostLikeAnalyticsContext;
  onShareClick: () => void;
  onSaveClick?: () => void;
  onReportClick?: () => void;
}) {
  const t = useTranslations('videos');
  const tCommon = useTranslations('common');
  const tPosts = useTranslations('posts');
  const { data: session } = useSession();
  const { likeMutation, unLikeMutation } = usePostLikesMutations({
    postId: post.id,
    analytics: postAnalytics,
  });
  // Reposts always act on the original (a repost card resolves to its `repostOf`)
  const repostTarget = getRepostTarget(post);
  const { launchQuotePost } = useCreatePostModal();
  const [menuOpen, setMenuOpen] = useState(false);
  const [qualityOpen, setQualityOpen] = useState(false);
  const qualityRef = useRef<HTMLDivElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    function handleOutside(e: globalThis.MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [menuOpen]);

  useEffect(() => {
    if (!qualityOpen) return;
    function handleOutside(e: globalThis.MouseEvent) {
      if (qualityRef.current && !qualityRef.current.contains(e.target as Node)) setQualityOpen(false);
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [qualityOpen]);

  const handleLikeToggle = useCallback(
    (e: MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (post.isLiked) {
        unLikeMutation.mutate();
      } else {
        likeMutation.mutate();
      }
    },
    [post.isLiked, likeMutation, unLikeMutation],
  );

  const handleCommentFocus = useCallback((e: MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const textarea = document.querySelector('[data-comment-input] textarea') as HTMLTextAreaElement | null;
    textarea?.focus();
  }, []);

  const handleRepostClick = useCallback(
    (e: MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      // Repost works like a Facebook share: it always opens the repost dialog and never undoes.
      // Empty text makes a plain repost (one per user, public posts by others only); otherwise text is required.
      const canPlainRepost =
        repostTarget.visibility === 'PUBLIC' && repostTarget.user.id !== session?.user?.id && !repostTarget.isReposted;
      launchQuotePost({ quoteOf: repostTarget, textRequired: !canPlainRepost });
    },
    [repostTarget, launchQuotePost, session?.user?.id],
  );

  const handleShareClick = useCallback(
    (e: MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      onShareClick();
    },
    [onShareClick],
  );

  const isVideo = post.visualMedia[0]?.type === 'VIDEO';

  return (
    <div className="flex items-center gap-4">
      {/* Like Button */}
      <button
        onClick={handleLikeToggle}
        type="button"
        className="flex items-center gap-1.5 text-xs font-semibold text-foreground transition-all hover:opacity-80 focus:outline-none active:scale-95"
        title={post.isLiked ? tCommon('unlike') : tCommon('like')}>
        <Heart
          className={cn(
            'h-5 w-5 transition-transform duration-150',
            post.isLiked ? 'scale-110 fill-red-500 text-red-500' : 'text-foreground hover:text-red-500',
          )}
        />
        <span className="leading-4">{post._count.postLikes}</span>
      </button>

      {/* Comment Button */}
      <button
        onClick={handleCommentFocus}
        type="button"
        className="flex items-center gap-1.5 text-xs font-semibold text-foreground transition-colors hover:opacity-80 focus:outline-none"
        title={tCommon('comment')}>
        <MessageCircle className="h-5 w-5 text-foreground transition-colors hover:text-blue-500" />
        <span className="leading-4">{post._count.comments}</span>
      </button>

      {/* Repost Button: always opens the repost dialog; shows the share count only */}
      {repostTarget.allowRepost && !!session?.user?.id && (
        <button
          onClick={handleRepostClick}
          type="button"
          className="flex items-center gap-1.5 text-xs font-semibold text-foreground transition-colors hover:opacity-80 focus:outline-none"
          title={tPosts('repost')}>
          <Repeat className="h-5 w-5 text-foreground transition-colors hover:text-green-500" />
          <span className="leading-4">{repostTarget._count.reposts + (repostTarget._count.quotes ?? 0)}</span>
        </button>
      )}

      {/* Share Button */}
      <button
        onClick={handleShareClick}
        type="button"
        className="flex items-center gap-1.5 text-xs font-semibold text-foreground transition-colors hover:opacity-80 focus:outline-none"
        title={t('share')}>
        <Share2 className="h-5 w-5 text-foreground transition-colors hover:text-blue-500" />
      </button>

      {/* Save Button (Videos only) */}
      {isVideo && (
        <button
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onSaveClick?.();
          }}
          type="button"
          className="flex items-center gap-1.5 text-xs font-semibold text-foreground transition-colors hover:opacity-80 focus:outline-none"
          title={t('save')}>
          <Plus className="h-5 w-5 text-foreground hover:text-blue-500" />
        </button>
      )}

      {/* Video quality (only when the video has more than one rendition) */}
      {isVideo && quality && (
        <div className="relative" ref={qualityRef}>
          <button
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setQualityOpen((open) => !open);
            }}
            type="button"
            className="flex items-center justify-center rounded-full p-1 text-foreground transition-colors hover:bg-muted"
            title={`Quality: ${quality.current || 'Auto'}`}
            aria-label={`Quality: ${quality.current || 'Auto'}`}>
            <Settings className="h-5 w-5" />
          </button>
          {qualityOpen && (
            <div className="absolute bottom-[calc(100%+8px)] right-0 z-50 min-w-[130px] overflow-hidden rounded-xl border border-border bg-popover text-left text-popover-foreground shadow-lg">
              <div className="border-b border-border px-3 py-2 text-xs font-medium text-muted-foreground">Quality</div>
              {quality.qualities.map((q) => (
                <button
                  key={q.label}
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    quality.select(q);
                    setQualityOpen(false);
                  }}
                  className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-xs font-medium hover:bg-muted">
                  <span>{q.label}</span>
                  {quality.current === q.label && <Check className="h-3.5 w-3.5 text-primary" />}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* More Options / Dots Menu (Videos only) */}
      {isVideo && (
        <div className="relative" ref={dropdownRef}>
          <button
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setMenuOpen(!menuOpen);
            }}
            type="button"
            className="flex items-center justify-center rounded-full p-1 text-foreground transition-colors hover:bg-muted"
            title={t('moreOptions')}>
            <MoreVertical className="h-5 w-5" />
          </button>
          {menuOpen && (
            <div className="absolute right-0 top-[calc(100%+8px)] z-50 w-36 overflow-hidden rounded-xl border border-border bg-popover text-left text-popover-foreground shadow-lg">
              <button
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onReportClick?.();
                  setMenuOpen(false);
                }}
                className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs font-medium text-red-500 hover:bg-muted">
                <Flag className="h-4 w-4" />
                {t('reportVideo')}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function formatViews(
  count: number,
  t: (key: 'views' | 'viewsMillions' | 'viewsThousands', values: { count: string | number }) => string,
): string {
  if (count >= 1_000_000) return t('viewsMillions', { count: (count / 1_000_000).toFixed(1) });
  if (count >= 1_000) return t('viewsThousands', { count: (count / 1_000).toFixed(1) });
  return t('views', { count });
}

function SuggestedVideosSidebar({ currentPostId, authorUserId }: { currentPostId: number; authorUserId?: string }) {
  const t = useTranslations('videos');
  const tComments = useTranslations('comments');
  const tDiscover = useTranslations('discover');
  const dateLocale = getDateFnsLocale(useLocale());
  const { data: posts, isLoading } = useQuery<GetPost[]>({
    queryKey: ['posts', 'suggested', currentPostId, authorUserId],
    queryFn: async () => {
      // 1. Fetch channel/creator videos first if authorUserId is available
      let channelPosts: GetPost[] = [];
      if (authorUserId) {
        try {
          const cRes = await fetch(`/api/posts?userId=${authorUserId}`);
          if (cRes.ok) {
            const cData = (await cRes.json()) as GetPost[];
            channelPosts = (Array.isArray(cData) ? cData : []).filter(
              (p) => p.id !== currentPostId && p.visualMedia[0]?.type === 'VIDEO',
            );
          }
        } catch {
          /* silent fallback */
        }
      }

      // 2. Fetch general discover videos
      let discoverPosts: GetPost[] = [];
      try {
        const res = await fetch('/api/posts/discover?limit=12');
        if (res.ok) {
          const dData = (await res.json()) as GetPost[];
          discoverPosts = (Array.isArray(dData) ? dData : []).filter(
            (p) => p.id !== currentPostId && p.visualMedia[0]?.type === 'VIDEO',
          );
        }
      } catch {
        /* silent fallback */
      }

      // Combine: prioritize creator's videos first, then fill with general discover videos
      const combined = [...channelPosts];
      const seenIds = new Set(channelPosts.map((p) => p.id));
      for (const p of discoverPosts) {
        if (!seenIds.has(p.id)) {
          seenIds.add(p.id);
          combined.push(p);
        }
      }

      return combined.slice(0, 10);
    },
    staleTime: 60_000 * 5,
  });

  const handleSelect = (postId: number) => {
    const url = new URL(window.location.href);
    url.searchParams.set('post', String(postId));
    window.history.replaceState(null, '', url);
  };

  if (isLoading) {
    return (
      <div className="space-y-3">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="flex animate-pulse gap-2">
            <div className="h-20 w-36 shrink-0 rounded-xl bg-muted" />
            <div className="flex-1 space-y-2 py-1">
              <div className="h-3 w-full rounded bg-muted" />
              <div className="h-3 w-2/3 rounded bg-muted" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (!posts?.length) {
    return <p className="py-2 text-xs text-muted-foreground">{t('noSuggestedVideos')}</p>;
  }

  return (
    <div className="space-y-3">
      {posts.map((suggested) => {
        const media = suggested.visualMedia[0];
        const title = suggested.content || suggested.description || tDiscover('postFallback', { id: suggested.id });
        const timeAgo = formatDistanceToNowStrict(new Date(suggested.createdAt), { locale: dateLocale });

        return (
          <div
            key={suggested.id}
            onClick={() => handleSelect(suggested.id)}
            className="group flex cursor-pointer gap-2.5 rounded-xl p-1.5 transition-colors hover:bg-muted/70">
            <div className="relative aspect-video w-36 shrink-0 overflow-hidden rounded-xl bg-muted">
              <AmanahImage
                src={media?.thumbnail}
                alt={title}
                variant="video"
                className="h-full w-full object-cover transition-transform group-hover:scale-105"
              />
            </div>
            <div className="min-w-0 flex-1 space-y-1">
              <h4 className="line-clamp-2 text-xs font-semibold leading-snug text-foreground transition-colors group-hover:text-primary">
                {title}
              </h4>
              <p className="truncate text-[11px] text-muted-foreground">
                {suggested.user.name || suggested.user.username}
              </p>
              <p className="truncate text-[10px] text-muted-foreground/80">
                {media?.views !== undefined ? `${formatViews(media.views, t)} · ` : ''}
                {tComments('timeAgo', { time: timeAgo })}
              </p>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function ModalBody({ post }: { post: GetPost }) {
  const t = useTranslations('videos');
  const shortsEnabled = useFeatureFlag(FeatureFlagKey.SHORT_VIDEOS_ENABLED);
  const tComments = useTranslations('comments');
  const tDiscover = useTranslations('discover');
  const dateLocale = getDateFnsLocale(useLocale());
  const pathname = usePathname();
  const [isShareOpen, setIsShareOpen] = useState(false);
  const [playlistDialogOpen, setPlaylistDialogOpen] = useState(false);
  const [reportDialogOpen, setReportDialogOpen] = useState(false);
  const [qualityControl, setQualityControl] = useState<VideoQualityControl | null>(null);
  const [isDescExpanded, setIsDescExpanded] = useState(false);
  const { data: session } = useSession();
  const modalBodyRef = useRef<HTMLDivElement>(null);
  const engagement = useEngagementTracking({ userId: session?.user?.id });

  const contentSource = useMemo(() => resolveContentSourceFromPath(pathname ?? '/discover'), [pathname]);

  const {
    analytics: postAnalytics,
    commentProps,
    trackShare,
  } = useBusinessPagePostAnalytics({
    post,
    postId: post.id,
    elementRef: modalBodyRef,
    viewerUserId: session?.user?.id,
    contentSource,
  });

  const handleNavigateShort = useCallback(
    (nextPostId: number) => {
      const url = new URL(window.location.href);
      url.searchParams.set('post', String(nextPostId));
      url.searchParams.set('player', 'shorts');
      window.history.replaceState(null, '', url);
    },
    [],
  );

  const firstMedia = post.visualMedia[0];
  const isShort = post.postType === 'SHORT';
  const isVideo = firstMedia?.type === 'VIDEO';

  const postUrl = useMemo(() => {
    if (typeof window === 'undefined') return '';
    return `${window.location.origin}${pathname}?post=${post.id}`;
  }, [post.id, pathname]);

  const handleShareOpen = useCallback(() => setIsShareOpen((prev) => !prev), []);
  const handleShareClose = useCallback(() => setIsShareOpen(false), []);

  const handleShareMethod = useCallback(
    (method: ShareMethod) => {
      if (postAnalytics) {
        trackShare(method);
        return;
      }
      engagement.trackShare({
        objectId: String(post.id),
        objectType: firstMedia?.videoId ? CONTENT_TYPE.VIDEO : CONTENT_TYPE.POST,
        creatorId: post.user.id,
        contentSource,
        method,
      });
    },
    [postAnalytics, trackShare, engagement, post.id, post.user.id, firstMedia?.videoId, contentSource],
  );

  if (isShort) {
    // Short videos switched off by an admin feature flag.
    if (!shortsEnabled) {
      return <p className="p-8 text-center text-sm text-muted-foreground">{t('shortsTurnedOff')}</p>;
    }
    return <ShortsPlayer post={post} onNavigate={handleNavigateShort} />;
  }

  return (
    <>
      {isVideo ? (
        /* YouTube Style Layout for Video Posts */
        <div
          ref={modalBodyRef}
          className="flex max-h-[85vh] w-full flex-col gap-6 overflow-y-auto bg-background p-4 dark:bg-card md:p-6 lg:grid lg:h-[85vh] lg:grid-cols-[1fr_360px] lg:overflow-hidden">
          {/* LEFT MAIN COLUMN — scrolls independently on desktop, with the player pinned to its top */}
          <div className="flex min-w-0 flex-col gap-4 lg:h-full lg:overflow-y-auto lg:pr-1">
            {/* Video Player */}
            <div className="aspect-video w-full shrink-0 overflow-hidden rounded-2xl bg-black lg:sticky lg:top-0 lg:z-10">
              <VideoPolicyGate
                key={post.id}
                policy={firstMedia}
                thumbnail={firstMedia.thumbnail}
                className="h-full rounded-none">
                <VideoPlayer
                  src={firstMedia.url}
                  sources={firstMedia.sources}
                  videoId={firstMedia.videoId}
                  controls
                  onQualityControlChange={setQualityControl}
                  userId={session?.user?.id}
                  creatorId={post.user.id}
                  contentSource={contentSource}
                  videoTitle={post.content || post.description || undefined}
                  creatorName={post.user.name || post.user.username}
                  className="h-full w-full object-contain"
                />
              </VideoPolicyGate>
            </div>

            {/* Video Title */}
            <h1 className="text-lg font-bold leading-snug text-foreground md:text-xl">
              {post.content || post.description || t('videoFallback', { id: post.id })}
            </h1>

            {/* Channel Info & Actions */}
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border/40 pb-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary/10 text-sm font-semibold text-primary">
                  {post.user.profilePhoto ? (
                    <img src={post.user.profilePhoto} alt="" className="h-full w-full object-cover" />
                  ) : (
                    getInitials(post.user.name ?? post.user.username ?? '?')
                  )}
                </div>
                <div className="flex flex-col">
                  <span className="text-sm font-semibold text-foreground">{post.user.name ?? post.user.username}</span>
                  <span className="text-xs text-muted-foreground">@{post.user.username || t('userFallback')}</span>
                </div>
              </div>

              <StatsRow
                post={post}
                postAnalytics={postAnalytics}
                onShareClick={handleShareOpen}
                onSaveClick={() => setPlaylistDialogOpen(true)}
                onReportClick={() => setReportDialogOpen(true)}
                quality={qualityControl}
              />
            </div>

            {/* YouTube Description Box */}
            <div
              onClick={() => setIsDescExpanded((prev) => !prev)}
              className="cursor-pointer space-y-1.5 rounded-2xl border border-border/50 bg-muted/50 p-4 text-left transition-colors hover:bg-muted/80">
              <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
                {firstMedia.views !== undefined && <span>{formatViews(firstMedia.views, t)}</span>}
                {firstMedia.views !== undefined && <span>•</span>}
                <span>
                  {tComments('timeAgo', {
                    time: formatDistanceToNowStrict(new Date(post.createdAt), { locale: dateLocale }),
                  })}
                </span>
              </div>
              <p
                className={cn(
                  'whitespace-pre-wrap text-xs leading-relaxed text-foreground/90',
                  !isDescExpanded && 'line-clamp-2',
                )}>
                {post.description || post.content || t('noDescription')}
              </p>
              <button className="pt-0.5 text-[11px] font-semibold text-muted-foreground">
                {isDescExpanded ? t('showLess') : t('showMore')}
              </button>
            </div>

            {/* Comments Section */}
            <div className="mt-2 space-y-4">
              <h3 className="text-base font-bold text-foreground">
                {tComments('commentsHeading', { count: post._count.comments })}
              </h3>
              <CommentCreate
                postId={post.id}
                creatorId={commentProps?.creatorId ?? post.user.id}
                videoId={firstMedia?.videoId}
                contentSource={commentProps?.contentSource ?? contentSource}
                pageId={commentProps?.pageId}
              />
              <CommentsList postId={post.id} />
            </div>
          </div>

          {/* RIGHT SIDEBAR: SUGGESTED VIDEOS — its own independent scroll region */}
          <div className="flex min-w-0 flex-col gap-3 lg:h-full lg:overflow-y-auto lg:pr-1">
            <h3 className="text-sm font-bold text-foreground">{t('suggestedVideos')}</h3>
            <SuggestedVideosSidebar currentPostId={post.id} authorUserId={post.user.id} />
          </div>
        </div>
      ) : (
        /* Standard Split Layout for Image/Text Posts */
        <>
          <div
            ref={modalBodyRef}
            className="relative flex h-full min-h-[300px] items-center justify-center overflow-hidden bg-black">
            {firstMedia ? (
              <img src={firstMedia.url} alt={post.content ?? ''} className="h-full w-full object-contain" />
            ) : (
              <div className="flex aspect-square w-full items-center justify-center text-muted-foreground">
                {tDiscover('unableToLoadMedia')}
              </div>
            )}
          </div>

          <div className="flex h-full min-h-0 flex-col border-t border-border bg-card md:border-l md:border-t-0">
            <div className="flex shrink-0 flex-col gap-6 px-6 pt-6">
              <div className="flex flex-col gap-4">
                <StatsRow
                  post={post}
                  postAnalytics={postAnalytics}
                  onShareClick={handleShareOpen}
                  onSaveClick={() => setPlaylistDialogOpen(true)}
                  onReportClick={() => setReportDialogOpen(true)}
                />
                <PostHeader post={post} />
              </div>
              <div className="h-px w-full bg-[#E5E5EA] dark:bg-border" />
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto">
              <CommentsList postId={post.id} />
            </div>
            <div className="shrink-0 border-t border-border bg-card px-6 py-3">
              <CommentCreate
                postId={post.id}
                creatorId={commentProps?.creatorId ?? post.user.id}
                videoId={firstMedia?.videoId}
                contentSource={commentProps?.contentSource ?? contentSource}
                pageId={commentProps?.pageId}
              />
            </div>
          </div>
        </>
      )}

      <ShareModal
        isOpen={isShareOpen}
        onClose={handleShareClose}
        onShare={handleShareMethod}
        videoUrl={postUrl}
        videoTitle={post.content ?? t('postShareTitle')}
      />

      {firstMedia?.videoId && (
        <>
          <AddToPlaylistDialog
            videoId={firstMedia.videoId}
            isOpen={playlistDialogOpen}
            onClose={() => setPlaylistDialogOpen(false)}
          />
          <ReportVideoDialog
            videoId={firstMedia.videoId}
            isOpen={reportDialogOpen}
            onClose={() => setReportDialogOpen(false)}
          />
        </>
      )}
    </>
  );
}

function ModalSkeleton() {
  return (
    <>
      <div className="aspect-square w-full animate-pulse bg-muted md:aspect-auto md:h-full" />
      <div className="flex flex-col gap-4 p-6">
        <div className="h-4 w-40 animate-pulse rounded bg-muted" />
        <div className="h-6 w-3/4 animate-pulse rounded bg-muted" />
        <div className="h-4 w-1/3 animate-pulse rounded bg-muted" />
        <div className="h-px w-full bg-border" />
        <div className="h-16 animate-pulse rounded bg-muted" />
      </div>
    </>
  );
}

function ShortsModalSkeleton() {
  return (
    <div className="flex h-[calc(100dvh-6rem)] max-h-[820px] items-stretch justify-center overflow-hidden rounded-2xl border border-white/15 bg-black shadow-2xl md:h-[85vh]">
      <div className="aspect-[9/16] h-full animate-pulse bg-zinc-900" />
    </div>
  );
}

function DiscoverPostModalContent({
  postId,
  onClose,
  shortsHint,
}: {
  postId: number;
  onClose: () => void;
  shortsHint: boolean;
}) {
  const t = useTranslations('videos');
  const tCommon = useTranslations('common');
  const {
    data: post,
    isPending,
    isError,
  } = useQuery<GetPost>({
    queryKey: ['posts', postId],
    queryFn: async () => {
      const res = await fetch(`/api/posts/${postId}`);
      if (!res.ok) throw new Error('Failed to load post.');
      return (await res.json()) as GetPost;
    },
    staleTime: 60_000 * 10,
  });

  const variants = useMemo(
    () => ({
      initial: { opacity: 0, scale: 0.96 },
      animate: { opacity: 1, scale: 1 },
      exit: { opacity: 0, scale: 0.96 },
    }),
    [],
  );

  useEffect(() => {
    document.body.setAttribute('data-media-viewer-open', 'true');
    return () => {
      document.body.removeAttribute('data-media-viewer-open');
    };
  }, []);

  const stopPropagation = useCallback((e: MouseEvent) => e.stopPropagation(), []);
  const isShort = post?.postType === 'SHORT' || (isPending && shortsHint);
  const isVideo = post?.visualMedia[0]?.type === 'VIDEO';

  return (
    <div
      className={cn(
        'amanah-media-viewer fixed inset-0 z-[100] flex items-center justify-center p-4',
        isShort && 'bottom-16 md:bottom-0',
      )}
      onClick={onClose}
      role="presentation">
      <motion.div
        variants={variants}
        initial="initial"
        animate="animate"
        exit="exit"
        transition={MODAL_TRANSITION}
        onClick={stopPropagation}
        className={cn(
          'relative max-h-[90vh]',
          isShort
            ? 'w-auto max-w-fit bg-transparent shadow-none'
            : isVideo
            ? 'w-full max-w-[1240px] overflow-y-auto rounded-2xl bg-card text-card-foreground shadow-2xl'
            : 'grid h-[85vh] max-h-[90vh] min-h-[520px] w-full max-w-[1200px] grid-cols-1 overflow-hidden rounded-2xl bg-card text-card-foreground shadow-2xl md:grid-cols-[1fr_420px]',
        )}>
        <button
          type="button"
          onClick={onClose}
          aria-label={tCommon('close')}
          className={cn(
            'z-50 flex h-10 w-10 items-center justify-center rounded-full border border-white/20 bg-black/70 text-white shadow-2xl backdrop-blur-md transition-all hover:scale-105 hover:bg-black/90',
            isShort ? 'fixed right-4 top-4 sm:right-6 sm:top-6' : 'absolute right-3 top-3',
          )}>
          <X className="h-5 w-5" />
        </button>

        {isPending ? (
          isShort ? (
            <ShortsModalSkeleton />
          ) : (
            <ModalSkeleton />
          )
        ) : isError || !post ? (
          <div className="col-span-full flex items-center justify-center p-10 text-muted-foreground">
            {t('couldNotLoadPost')}
          </div>
        ) : (
          <ModalBody post={post} />
        )}
      </motion.div>
    </div>
  );
}

export function DiscoverPostModal() {
  const searchParams = useSearchParams();
  const postParam = searchParams?.get('post') ?? null;
  const postId = postParam ? Number(postParam) : null;
  const isOpen = postId !== null && !Number.isNaN(postId);
  const shortsHint = searchParams?.get('player') === 'shorts';

  const close = useCallback(() => {
    const url = new URL(window.location.href);
    url.searchParams.delete('post');
    url.searchParams.delete('player');
    window.history.replaceState(null, '', url);
  }, []);

  const state = useOverlayTriggerState({
    isOpen,
    onOpenChange: (open) => {
      if (!open) close();
    },
  });

  return (
    <AnimatePresence>
      {state.isOpen && postId !== null && (
        <Modal state={state}>
          <DiscoverPostModalContent postId={postId} onClose={close} shortsHint={shortsHint} />
        </Modal>
      )}
    </AnimatePresence>
  );
}
