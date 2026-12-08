'use client';

/* eslint-disable @typescript-eslint/naming-convention */
import React, { memo, useCallback, useMemo, useState, useEffect, useRef } from 'react';
import { useSession } from 'next-auth/react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { cn } from '@/lib/cn';
import formatDistanceStrict from 'date-fns/formatDistanceStrict';
import { AnimatePresence, motion } from 'framer-motion';
import { GetPost, GetPostBase, GetVisualMedia, PostId } from '@/types/definitions';
import { isEqual } from 'lodash';
import { useQuery } from '@tanstack/react-query';
import { HighlightedMentionsAndHashTags } from '@/components/shared/misc';
import { usePostRepostsMutations } from '@/features/posts';
import {
  AmanahAvatar,
  AmanahBadge,
  AmanahGalleryCard,
  AmanahPhotoCard,
  AmanahPostCard,
  AmanahTypography,
  AmanahVideoCard,
} from '@/components/shared/amanah';
import { eventTracker } from '@/lib/event-tracker';
import { Comments } from '@/components/comments';
import ProfileBlock from '@/components/profile';
import { Bookmark, Film, Users } from 'lucide-react';
import useOnScreen from '@/hooks/useOnScreen';
import { ShareModal } from '@/app/(protected)/videos/components/ShareModal';
import { useBusinessPagePostAnalytics } from '@/hooks/useBusinessPagePostAnalytics';
import { CONTENT_SOURCE, CONTENT_TYPE, type ContentSource } from '@/lib/analytics-events';
import { useUniqueReachTracking } from '@/hooks/useUniqueReachTracking';
import { buildNegativeFeedbackEvent } from '@/lib/analytics/negative-feedback-event';
import { PostOptions } from './PostOptions';
import { PostVisualMediaContainer } from './PostVisualMediaContainer';
import { RepostButton } from './RepostButton';
import { getRepostTarget } from '@/lib/posts/getRepostTarget';
import { useCreatePostModal } from '@/hooks/useCreatePostModal';
import { useTranslations } from 'next-intl';

/** The API answered 410: a moderator removed this post for violating the guidelines. */
class PostRemovedError extends Error {}

function buildMediaCard({
  postId,
  visualMedia,
  content,
  description,
  authorName,
  authorId,
  formatMediaAlt,
  contentSource,
}: Pick<GetPostBase, 'visualMedia' | 'content' | 'description'> & {
  postId: number;
  authorName: string;
  authorId: string;
  formatMediaAlt: (index: number) => string;
  contentSource: ContentSource;
}) {
  if (visualMedia.length === 0) return null;
  const visualMediaContent = (
    <PostVisualMediaContainer
      postId={postId}
      visualMedia={visualMedia}
      videoTitle={content || description || undefined}
      creatorName={authorName}
      creatorId={authorId}
      contentSource={contentSource}
    />
  );
  if (visualMedia.length > 1) {
    return (
      <AmanahGalleryCard
        items={visualMedia.map((item: GetVisualMedia, mediaIndex: number) => ({
          id: item.videoId ?? `${item.url}-${mediaIndex}`,
          src: item.url,
          alt: content || description || formatMediaAlt(mediaIndex + 1),
          type: item.type === 'VIDEO' ? 'video' : 'image',
        }))}
        media={visualMediaContent}
        className="border-0 shadow-none"
      />
    );
  }
  if (visualMedia[0]?.type === 'VIDEO') {
    return <AmanahVideoCard media={visualMediaContent} className="border-0 shadow-none" />;
  }
  return <AmanahPhotoCard media={visualMediaContent} className="border-0 shadow-none" />;
}

export const Post = memo(
  ({
    id: postId,
    commentsShown,
    toggleComments,
    contentSource = CONTENT_SOURCE.DIRECT_LINK,
  }: PostId & {
    toggleComments: (postId: number) => void;
    index?: number;
    contentSource?: ContentSource;
  }) => {
    const t = useTranslations('videos');
    const tPosts = useTranslations('posts');
    const { data: session } = useSession();
    const pathname = usePathname();
    const router = useRouter();
    const userId = session?.user?.id;
    const postRef = useRef<HTMLDivElement>(null);
    const isOnScreen = useOnScreen(postRef, '0px');
    const hasTrackedImpression = useRef(false);
    const [hidden, setHidden] = useState(false);
    const negativeExposureRef = useRef<{ postId: number; exposureId: string } | null>(null);
    const onQualifiedExposure = useCallback(
      (exposureId: string) => {
        negativeExposureRef.current = { postId, exposureId };
      },
      [postId],
    );
    const trackNegativeFeedback = useCallback(
      (action: 'hide' | 'report') => {
        const exposure = negativeExposureRef.current;
        const event = buildNegativeFeedbackEvent({
          postId,
          viewerId: userId,
          exposureId: exposure?.postId === postId ? exposure.exposureId : null,
          contentSource,
          action,
        });
        if (event) eventTracker.track(event);
      },
      [postId, userId, contentSource],
    );
    const onNotInterested = useCallback(() => {
      trackNegativeFeedback('hide');
      setHidden(true);
    }, [trackNegativeFeedback]);
    const onReportSubmitted = useCallback(() => trackNegativeFeedback('report'), [trackNegativeFeedback]);

    const { data, isPending, isError, error } = useQuery<GetPost | null>({
      queryKey: ['posts', postId],
      queryFn: async () => {
        const res = await fetch(`/api/posts/${postId}`);
        // 404: deleted, moderated, or not visible to this viewer — shown as "no longer exists".
        if (res.status === 404) return null;
        if (res.status === 410) throw new PostRemovedError();
        if (!res.ok) {
          throw new Error('Error getting post');
        }
        return (await res.json()) as GetPost;
      },
      staleTime: 60000 * 10,
      retry: (failureCount, err) => !(err instanceof PostRemovedError) && failureCount < 3,
    });

    useUniqueReachTracking({
      elementRef: postRef,
      contentId: postId,
      contentType: CONTENT_TYPE.POST,
      viewerId: userId,
      creatorId: data?.user.id,
      contentSource,
      enabled: Boolean(data),
      onExposed: onQualifiedExposure,
    });

    const { likes, commentProps, trackShare } = useBusinessPagePostAnalytics({
      post: data,
      postId,
      elementRef: postRef,
      viewerUserId: userId,
      contentSource: CONTENT_SOURCE.HOMEPAGE_FEED,
    });

    const { likeMutation, unLikeMutation } = likes;
    const { repostMutation } = usePostRepostsMutations({
      postId,
      targetId: data ? getRepostTarget(data).id : postId,
    });

    const videoMedia = data?.visualMedia?.find((m) => m.type === 'VIDEO');
    const videoId = videoMedia?.videoId;
    const [isInWatchLater, setIsInWatchLater] = useState(false);
    const [isShareOpen, setIsShareOpen] = useState(false);
    const { launchQuotePost } = useCreatePostModal();

    useEffect(() => {
      if (videoMedia) {
        setIsInWatchLater(videoMedia.isInWatchLater ?? false);
      }
    }, [videoMedia]);

    useEffect(() => {
      if (isOnScreen && !hasTrackedImpression.current) {
        hasTrackedImpression.current = true;
        eventTracker.incrementContentSeen();
      }
    }, [isOnScreen]);

    const handleWatchLaterToggle = useCallback(
      async (e: React.MouseEvent) => {
        e.preventDefault();
        e.stopPropagation();
        if (!session || !videoId) return;

        setIsInWatchLater((prev) => {
          const next = !prev;
          fetch(prev ? `/api/videos/watch-later?videoId=${videoId}` : '/api/videos/watch-later', {
            method: prev ? 'DELETE' : 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: prev ? undefined : JSON.stringify({ videoId }),
          })
            .then((res) => {
              if (!res.ok) {
                setIsInWatchLater(prev);
              }
            })
            .catch(() => {
              setIsInWatchLater(prev);
            });
          return next;
        });
      },
      [session, videoId],
    );

    const likePost = useCallback(() => likeMutation.mutate(), [likeMutation]);
    const unLikePost = useCallback(() => unLikeMutation.mutate(), [unLikeMutation]);
    const handleLikeToggle = useCallback(
      (isSelected: boolean) => {
        if (isSelected) {
          likePost();
        } else {
          unLikePost();
        }
      },
      [likePost, unLikePost],
    );
    const handleCommentsToggle = useCallback(() => {
      toggleComments(postId);
    }, [postId, toggleComments]);
    const handleLikeClick = useCallback(() => {
      handleLikeToggle(!data?.isLiked);
    }, [data?.isLiked, handleLikeToggle]);
    const handleShareToggle = useCallback(() => setIsShareOpen((prev) => !prev), []);
    const handleRepostClick = useCallback(() => {
      if (!data || repostMutation.isPending) return;
      // Repost works like a Facebook share: it always opens the repost dialog and never undoes.
      // A share is removed by deleting it from the profile, like any other post.
      const target = getRepostTarget(data);
      // Empty text makes a plain repost, which is one per user and public posts by others only;
      // otherwise text is required and the repost becomes a post of its own.
      const canPlainRepost =
        target.visibility === 'PUBLIC' && target.user.id !== session?.user?.id && !target.isReposted;
      launchQuotePost({ quoteOf: target, textRequired: !canPlainRepost });
    }, [data, repostMutation.isPending, launchQuotePost, session?.user?.id]);
    const variants = useMemo(
      () => ({
        animate: {
          height: 'auto',
          overflow: 'visible',
        },
        exit: {
          height: 0,
          overflow: 'hidden',
        },
      }),
      [],
    );

    if (hidden) return null;
    if (isPending) return <AmanahPostCard loading authorName={tPosts('loadingPost')} timestamp="" className="mb-3" />;
    if (isError && error instanceof PostRemovedError) {
      return <p className="p-4 text-muted-foreground">{tPosts('contentRemoved')}</p>;
    }
    if (isError) return <p className="p-4 text-destructive">{tPosts('errorLoadingPost')}</p>;
    if (!data) return <p className="p-4 text-muted-foreground">{tPosts('postNoLongerExists')}</p>;

    const {
      content,
      createdAt,
      user: author,
      visualMedia,
      isLiked,
      _count,
      description,
      visibility,
      category,
      allowComment,
      allowShare,
      allowRepost,
      postType,
      liveStream,
      repostOf,
      quoteOf,
      isQuote,
      quoteUnavailable,
    } = data;
    const isOwnPost = userId === author.id;
    const numberOfLikes = _count.postLikes;
    // A repost card acts on its original: use the original's count, state, author and settings
    const repostTarget = getRepostTarget(data);
    // Every share counts: plain reposts plus reposts with text
    const numberOfReposts = repostTarget._count.reposts + (repostTarget._count.quotes ?? 0);
    const isTargetOwnPost = userId === repostTarget.user.id;
    const canRepost = repostTarget.allowRepost && repostTarget.visibility === 'PUBLIC' && !isTargetOwnPost && !!userId;
    // Quoting is allowed on your own posts too, and on any post whose author allows reposting
    const canQuote = repostTarget.allowRepost && !!userId;
    const hasVideo = visualMedia.some((m) => m.type === 'VIDEO');
    const isLivePost = postType === 'LIVE' && liveStream;
    const fallbackAuthor = author.name || author.username || tPosts('amanahUser');
    const formatMediaAlt = (index: number) => tPosts('postMediaAlt', { index });
    const mediaCard = buildMediaCard({
      postId,
      visualMedia,
      content,
      description,
      authorName: fallbackAuthor,
      authorId: author.id,
      formatMediaAlt,
      contentSource,
    });
    // Open a post's modal. The feed has its own modal driven by `?post=`, so only the URL changes there
    // (no server render, no feed reload); other pages go to Discover, which hosts the same modal.
    const openEmbeddedPost = (embeddedId: number) => {
      if (pathname === '/feed') {
        const url = new URL(window.location.href);
        url.searchParams.set('post', String(embeddedId));
        window.history.pushState(null, '', `${url.pathname}${url.search}`);
      } else {
        router.push(`/discover?post=${embeddedId}`, { scroll: false });
      }
    };
    // Embeds another post (the original of a plain repost, or the post a quote refers to)
    const renderEmbed = (embedded: GetPostBase) => {
      const embeddedName = embedded.user.name || embedded.user.username || tPosts('amanahUser');
      const embeddedMediaCard = buildMediaCard({
        postId: embedded.id,
        visualMedia: embedded.visualMedia,
        content: embedded.content,
        description: embedded.description,
        authorName: embeddedName,
        authorId: embedded.user.id,
        formatMediaAlt,
        contentSource,
      });
      return (
        <div
          role="link"
          tabIndex={0}
          // Capture phase: a click anywhere on the embed (including its image, which would otherwise open
          // the full-screen media viewer) opens the embedded post's own modal. Real links inside, such as
          // mentions and hashtags, keep working.
          onClickCapture={(e) => {
            if ((e.target as HTMLElement).closest('a')) return;
            e.preventDefault();
            e.stopPropagation();
            openEmbeddedPost(embedded.id);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && e.target === e.currentTarget) openEmbeddedPost(embedded.id);
          }}
          className="block cursor-pointer overflow-hidden rounded-2xl border border-[var(--amanah-border)] transition-colors hover:bg-[var(--amanah-hover)]">
          <div className="flex items-center gap-2 p-3 pb-2">
            <AmanahAvatar name={embeddedName} src={embedded.user.profilePhoto} size="small" />
            <div className="min-w-0 flex-1">
              <AmanahTypography variant="label" className="truncate">
                {embedded.user.name || embedded.user.username}
              </AmanahTypography>
              <AmanahTypography variant="metadata" muted>
                {formatDistanceStrict(new Date(embedded.createdAt), new Date())}
              </AmanahTypography>
            </div>
          </div>
          {embedded.content && (
            <div className="px-3 pb-3 text-sm text-[var(--amanah-text)]">
              <HighlightedMentionsAndHashTags text={embedded.content} />
            </div>
          )}
          {embeddedMediaCard}
        </div>
      );
    };
    const embeddedPost = repostOf ?? quoteOf;
    const quotedPost = embeddedPost ? (
      renderEmbed(embeddedPost)
    ) : isQuote && quoteUnavailable ? (
      <div className="rounded-2xl border border-dashed border-[var(--amanah-border)] p-3 text-sm text-muted-foreground">
        {tPosts('quotedPostUnavailable')}
      </div>
    ) : null;

    return (
      <div ref={postRef}>
        <AmanahPostCard
          authorName={fallbackAuthor}
          authorAvatar={author.profilePhoto}
          timestamp={formatDistanceStrict(new Date(createdAt), new Date())}
          className="mb-3 transition-shadow hover:shadow-[var(--amanah-shadow-lg)]"
          header={
            <ProfileBlock
              name={author.name!}
              username={author.username!}
              time={formatDistanceStrict(new Date(createdAt), new Date())}
              photoUrl={author.profilePhoto!}
            />
          }
          headerAction={
            <>
              {hasVideo && (
                <div className="flex items-center gap-1.5">
                  <AmanahBadge className="gap-1 px-2 py-1">
                    <Film className="h-3.5 w-3.5" aria-hidden="true" />
                    {tPosts('video')}
                  </AmanahBadge>
                  {liveStream && (
                    <span className="flex items-center gap-1 rounded-full border border-red-200/50 bg-red-50 px-2.5 py-1 text-[10px] font-bold tracking-wider text-red-600 dark:border-red-800/30 dark:bg-red-950/40 dark:text-red-400">
                      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-red-600" />
                      {tPosts('wasLive')}
                    </span>
                  )}
                  {session && videoId && (
                    <button
                      type="button"
                      onClick={handleWatchLaterToggle}
                      aria-pressed={isInWatchLater}
                      aria-label={isInWatchLater ? t('removeFromWatchLater') : t('saveToWatchLater')}
                      title={isInWatchLater ? t('removeFromWatchLater') : t('saveToWatchLater')}
                      className={cn(
                        'flex h-8 w-8 items-center justify-center rounded-full border border-border/60 bg-card text-foreground shadow-sm transition-colors hover:bg-muted',
                        isInWatchLater && 'border-primary/50 bg-primary/10 text-primary',
                      )}>
                      <Bookmark className={cn('h-4 w-4', isInWatchLater && 'fill-primary')} strokeWidth={2} />
                    </button>
                  )}
                </div>
              )}
              <PostOptions
                postId={postId}
                content={content}
                visualMedia={visualMedia}
                description={description}
                visibility={visibility}
                category={category}
                allowComment={allowComment}
                allowShare={allowShare}
                allowRepost={allowRepost}
                isOwnPost={isOwnPost}
                isPlainRepost={!!data.repostOfId && !isQuote}
                onNotInterested={onNotInterested}
                onReportSubmitted={onReportSubmitted}
              />
            </>
          }
          content={
            content && !isLivePost ? <HighlightedMentionsAndHashTags text={content} shouldAddLinks /> : undefined
          }
          quotedPost={quotedPost}
          media={
            isLivePost ? (
              <Link
                href={`/live/${liveStream.id}`}
                className="group relative block overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-br from-indigo-900 via-purple-900 to-pink-900 p-6 text-white shadow-lg transition-all duration-300 hover:scale-[1.01] active:scale-[0.99]">
                <div className="absolute inset-0 bg-gradient-to-tr from-pink-500/20 via-purple-500/0 to-indigo-500/20 opacity-0 transition-opacity duration-500 group-hover:opacity-100" />

                <div className="relative z-10 flex h-36 flex-col justify-between">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      {liveStream.status === 'LIVE' ? (
                        <span className="flex animate-pulse items-center gap-1.5 rounded-full bg-red-600 px-3 py-1 text-xs font-semibold tracking-wider text-white shadow-lg shadow-red-600/30">
                          <span className="h-2 w-2 rounded-full bg-white" />
                          {tPosts('live')}
                        </span>
                      ) : (
                        <span className="flex items-center gap-1.5 rounded-full border border-white/10 bg-black/40 px-3 py-1 text-xs font-semibold tracking-wider text-white backdrop-blur-md">
                          <span className="h-2 w-2 animate-ping rounded-full bg-yellow-400" />
                          {tPosts('starting')}
                        </span>
                      )}
                    </div>

                    {liveStream.status === 'LIVE' && (
                      <span className="flex items-center gap-1.5 rounded-full border border-white/10 bg-black/40 px-3 py-1 text-xs font-medium text-white backdrop-blur-md">
                        <Users className="h-3.5 w-3.5" aria-hidden="true" />
                        {tPosts('watching', { count: liveStream.viewerCount })}
                      </span>
                    )}
                  </div>

                  <div className="mt-4">
                    <h3 className="line-clamp-1 text-lg font-bold tracking-tight transition-colors group-hover:text-pink-200">
                      {content || tPosts('untitledLiveStream')}
                    </h3>
                    {description && (
                      <p className="mt-1 line-clamp-2 text-sm leading-relaxed text-white/70">{description}</p>
                    )}
                  </div>

                  <div className="absolute bottom-6 right-6 flex h-10 w-10 translate-y-2 transform items-center justify-center rounded-full bg-white text-purple-900 opacity-0 shadow-md transition-all duration-300 group-hover:translate-y-0 group-hover:opacity-100">
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      viewBox="0 0 24 24"
                      fill="currentColor"
                      className="ml-0.5 h-5 w-5">
                      <path
                        fillRule="evenodd"
                        d="M4.5 5.653c0-1.426 1.529-2.33 2.779-1.643l11.54 6.348c1.295.712 1.295 2.573 0 3.285L7.28 19.991c-1.25.687-2.779-.217-2.779-1.643V5.653z"
                        clipRule="evenodd"
                      />
                    </svg>
                  </div>
                </div>
              </Link>
            ) : (
              mediaCard
            )
          }
          like={{
            count: numberOfLikes,
            selected: isLiked,
            onClick: handleLikeClick,
            label: isLiked ? tPosts('unlikePost') : tPosts('likePost'),
          }}
          comment={
            allowComment
              ? { count: _count.comments, onClick: handleCommentsToggle, label: tPosts('showComments') }
              : undefined
          }
          repostSlot={
            canRepost || canQuote ? (
              <RepostButton
                count={numberOfReposts}
                disabled={repostMutation.isPending}
                onClick={handleRepostClick}
                label={tPosts('repost')}
              />
            ) : undefined
          }
          share={allowShare ? { onClick: handleShareToggle, label: tPosts('sharePost') } : undefined}
          footer={
            <>
              <AnimatePresence>
                {commentsShown && (
                  <motion.div
                    key={`${postId}-comments`}
                    variants={variants}
                    initial={false}
                    animate="animate"
                    exit="exit">
                    <Comments postId={postId} {...commentProps} />
                  </motion.div>
                )}
              </AnimatePresence>
              {isShareOpen && (
                <ShareModal
                  isOpen={isShareOpen}
                  onClose={() => setIsShareOpen(false)}
                  videoUrl={
                    typeof window !== 'undefined'
                      ? `${window.location.origin}/discover?post=${postId}`
                      : `/discover?post=${postId}`
                  }
                  videoTitle={content || description || tPosts('postFallback')}
                  onShare={trackShare}
                />
              )}
            </>
          }
        />
      </div>
    );
  },
  (oldProps, newProps) => isEqual(oldProps, newProps),
);

Post.displayName = 'Post';
