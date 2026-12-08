'use client';

import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { useSession } from 'next-auth/react';
import { usePathname } from 'next/navigation';
import {
  Heart,
  MessageCircle,
  Share2,
  Plus,
  Flag,
  Volume2,
  VolumeX,
  Play,
  Pause,
  X,
  Bookmark,
  ChevronUp,
  ChevronDown,
} from 'lucide-react';
import { GetPost, GetComment } from '@/types/definitions';
import { cn } from '@/lib/cn';
import { usePostLikesMutations } from '@/features/posts';
import { useCreateCommentMutations } from '@/features/comments';
import { CommentCreate } from '@/components/comments';
import { getComments } from '@/lib/client_data_fetching/getComments';
import { getReplies } from '@/lib/client_data_fetching/getReplies';
import { useQuery } from '@tanstack/react-query';
import { ShareModal } from '@/app/(protected)/videos/components/ShareModal';
import { AddToPlaylistDialog } from '@/app/(protected)/videos/components/AddToPlaylistDialog';
import { VideoCardMenu } from '@/components/videos/VideoCardMenu';
import { useVideoAnalytics } from '@/hooks/useVideoAnalytics';
import { useQualifiedViewTracking } from '@/hooks/useQualifiedViewTracking';
import { CONTENT_SOURCE, CONTENT_TYPE, type ShareMethod } from '@/lib/analytics-events';
import { useTranslations } from 'next-intl';
import { formatDistanceToNowStrict } from 'date-fns';
import { VideoPolicyGate } from './VideoPolicyGate';
import { ReportCommentButton } from '@/components/shared/report/ReportCommentButton';
import { useFeatureFlag } from '@/hooks/useFeatureFlags';
import { FeatureFlagKey } from '@/lib/featureFlagKeys';

function getInitials(name: string) {
  const parts = name.trim().split(/\s+/);
  const first = parts[0]?.[0] ?? '';
  const second = parts[1]?.[0] ?? '';
  return (first + second).toUpperCase() || name.slice(0, 2).toUpperCase();
}

function CommentRepliesList({ parentId }: { parentId: number }) {
  const {
    data: replies,
    isPending,
    isError,
  } = useQuery<GetComment[]>({
    queryKey: ['comments', parentId, 'replies'],
    queryFn: () => getReplies({ parentId }),
  });

  if (isPending) return <p className="mt-2 pl-8 text-[10px] text-muted-foreground">Loading replies...</p>;
  if (isError) return <p className="mt-2 pl-8 text-[10px] text-red-500">Error loading replies.</p>;
  if (!replies?.length) return null;

  return (
    <div className="mt-2 flex flex-col gap-3 border-l border-border/60 pl-6">
      {replies.map((reply) => {
        const replyInitials = getInitials(reply.user.name ?? reply.user.username ?? '?');
        return (
          <div key={reply.id} className="flex flex-col gap-1">
            <div className="flex items-center gap-2">
              <div className="flex h-5 w-5 shrink-0 items-center justify-center overflow-hidden rounded-full bg-muted">
                {reply.user.profilePhoto ? (
                  <img src={reply.user.profilePhoto} alt="" className="h-full w-full object-cover" />
                ) : (
                  <span className="text-[8px] font-semibold text-primary">{replyInitials}</span>
                )}
              </div>
              <span className="text-[11px] font-semibold text-foreground">
                {reply.user.name ?? reply.user.username}
              </span>
              <span className="text-[9px] text-muted-foreground">
                {formatDistanceToNowStrict(new Date(reply.createdAt))} ago
              </span>
            </div>
            <p className="pl-7 text-xs leading-relaxed text-foreground/90">{reply.content}</p>
            <ReportCommentButton
              commentId={reply.id}
              authorId={reply.user.id}
              className="w-fit pl-7 text-[10px] font-semibold text-muted-foreground transition-colors hover:text-foreground"
            />
          </div>
        );
      })}
    </div>
  );
}

function CommentItem({ comment }: { comment: GetComment }) {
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
    <div className="flex flex-col gap-1.5 border-b border-border/40 pb-3 last:border-b-0">
      <div className="flex items-center gap-2">
        <div className="flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-full bg-muted">
          {user.profilePhoto ? (
            <img src={user.profilePhoto} alt="" className="h-full w-full object-cover" />
          ) : (
            <span className="text-xs font-semibold text-primary">{initials}</span>
          )}
        </div>
        <div className="flex min-w-0 flex-col">
          <span className="truncate text-xs font-semibold text-foreground">{user.name ?? user.username}</span>
          <span className="text-[10px] text-muted-foreground">
            {formatDistanceToNowStrict(new Date(comment.createdAt))} ago
          </span>
        </div>
      </div>

      <p className="pl-9 text-xs leading-relaxed text-foreground/90">{content}</p>

      <div className="flex select-none items-center gap-3 pl-9 text-[10px] text-muted-foreground">
        {commentsEnabled && (
          <button
            onClick={() => setIsReplying((prev) => !prev)}
            type="button"
            className="font-semibold transition-colors hover:text-foreground">
            Reply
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
            className="font-semibold text-primary transition-colors hover:underline">
            {repliesShown
              ? 'Hide replies'
              : `View ${comment._count.replies} reply${comment._count.replies > 1 ? 's' : ''}`}
          </button>
        )}
      </div>

      {commentsEnabled && isReplying && (
        <div className="mt-2 flex w-full items-start gap-2 pl-9">
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            <textarea
              value={replyContent}
              onChange={(e) => setReplyContent(e.target.value)}
              onInput={(e) => {
                const textarea = e.currentTarget;
                textarea.style.height = 'auto';
                // Include the two 1px borders in the border-box height.
                textarea.style.height = `${textarea.scrollHeight + 2}px`;
              }}
              placeholder={`Reply to @${user.username || user.name}...`}
              className="slim-scrollbar max-h-40 min-h-[36px] w-full resize-none overflow-y-auto overflow-x-hidden rounded-xl border border-border bg-background p-2 text-xs text-foreground outline-none transition-colors focus:border-primary"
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
                className="rounded px-2 py-1 text-[10px] font-semibold text-muted-foreground transition-colors hover:bg-accent">
                Cancel
              </button>
              <button
                onClick={handleReplySubmit}
                disabled={!replyContent.trim() || createReplyMutation.isPending}
                type="button"
                className="rounded-lg bg-primary px-2.5 py-1 text-[10px] font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50">
                {createReplyMutation.isPending ? 'Sending...' : 'Reply'}
              </button>
            </div>
          </div>
        </div>
      )}

      {repliesShown && <CommentRepliesList parentId={comment.id} />}
    </div>
  );
}

function ShortsCommentsSection({ postId }: { postId: number }) {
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
      <div className="flex flex-col gap-4 p-4">
        {[0, 1, 2].map((id) => (
          <div key={`comment-skel-${id}`} className="flex flex-col gap-2">
            <div className="flex items-center gap-2">
              <div className="h-6 w-6 animate-pulse rounded-full bg-muted" />
              <div className="h-3 w-24 animate-pulse rounded bg-muted" />
            </div>
            <div className="h-4 w-full animate-pulse rounded bg-muted" />
          </div>
        ))}
      </div>
    );
  }

  if (isError) {
    return <p className="p-4 text-xs text-muted-foreground">Could not load comments.</p>;
  }

  if (!comments?.length) {
    return (
      <p className="p-6 text-center text-xs italic text-muted-foreground">No comments yet. Be the first to comment!</p>
    );
  }

  return (
    <div className="flex flex-col gap-4 p-4">
      {comments.map((comment) => (
        <CommentItem key={comment.id} comment={comment} />
      ))}
    </div>
  );
}

export function ShortsPlayer({
  post,
  onClose,
  onNavigate,
}: {
  post: GetPost;
  onClose?: () => void;
  onNavigate?: (nextPostId: number) => void;
}) {
  const t = useTranslations('videos');

  const firstMedia = post.visualMedia[0];
  const videoRef = useRef<HTMLVideoElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [isPlaying, setIsPlaying] = useState(true);
  const [isMuted, setIsMuted] = useState(false);
  const [progress, setProgress] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [isShareOpen, setIsShareOpen] = useState(false);
  const [playlistDialogOpen, setPlaylistDialogOpen] = useState(false);
  const [isDescExpanded, setIsDescExpanded] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);

  const { data: session } = useSession();
  const pathname = usePathname();
  useQualifiedViewTracking({
    videoRef,
    contentId: firstMedia?.videoId ?? `post:${post.id}`,
    videoId: firstMedia?.videoId,
    userId: session?.user?.id,
    creatorId: post.user.id,
    contentSource: CONTENT_SOURCE.DISCOVER_PAGE,
  });

  useEffect(() => {
    setVideoFailed(false);
  }, [firstMedia?.url]);

  const { likeMutation, unLikeMutation } = usePostLikesMutations({ postId: post.id });

  // Fetch sequence of shorts for Doom Scrolling
  const { data: shortsList } = useQuery<{ id: number }[]>({
    queryKey: ['doom-shorts-sequence'],
    queryFn: async () => {
      try {
        const res = await fetch('/api/videos?filter=latest&type=SHORT&limit=30');
        if (res.ok) {
          const data = await res.json();
          const list = Array.isArray(data.videos) ? data.videos : [];
          if (list.length > 0) return list.map((v: any) => ({ id: v.postId || v.id }));
        }
      } catch {
        /* fall through */
      }

      try {
        const res = await fetch('/api/posts/discover?limit=30');
        if (res.ok) {
          const data = await res.json();
          const list = (Array.isArray(data) ? data : []).filter(
            (p: any) => p.postType === 'SHORT' || p.visualMedia[0]?.type === 'VIDEO',
          );
          if (list.length > 0) return list.map((p: any) => ({ id: p.id }));
        }
      } catch {
        /* ignore */
      }

      return [];
    },
    staleTime: 5 * 60 * 1000,
  });

  const currentIndex = useMemo(() => {
    if (!shortsList || shortsList.length === 0) return -1;
    return shortsList.findIndex((item) => item.id === post.id);
  }, [shortsList, post.id]);

  const goToNextShort = useCallback(() => {
    if (!onNavigate || !shortsList || shortsList.length === 0) return;
    const nextIdx = currentIndex >= 0 && currentIndex < shortsList.length - 1 ? currentIndex + 1 : 0;
    const nextId = shortsList[nextIdx]?.id;
    if (nextId && nextId !== post.id) {
      onNavigate(nextId);
    }
  }, [onNavigate, shortsList, currentIndex, post.id]);

  const goToPrevShort = useCallback(() => {
    if (!onNavigate || !shortsList || shortsList.length === 0) return;
    const prevIdx = currentIndex > 0 ? currentIndex - 1 : shortsList.length - 1;
    const prevId = shortsList[prevIdx]?.id;
    if (prevId && prevId !== post.id) {
      onNavigate(prevId);
    }
  }, [onNavigate, shortsList, currentIndex, post.id]);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      const active = document.activeElement;
      const isInput =
        active &&
        (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA' || (active as HTMLElement).isContentEditable);
      if (isInput) return;

      if (e.key === 'ArrowDown' || e.key === 'PageDown') {
        e.preventDefault();
        goToNextShort();
      } else if (e.key === 'ArrowUp' || e.key === 'PageUp') {
        e.preventDefault();
        goToPrevShort();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [goToNextShort, goToPrevShort]);

  const wheelCooldownRef = useRef(false);
  const handleWheel = useCallback(
    (e: React.WheelEvent) => {
      if (wheelCooldownRef.current) return;
      if (Math.abs(e.deltaY) < 40) return;

      wheelCooldownRef.current = true;
      setTimeout(() => {
        wheelCooldownRef.current = false;
      }, 600);

      if (e.deltaY > 0) {
        goToNextShort();
      } else {
        goToPrevShort();
      }
    },
    [goToNextShort, goToPrevShort],
  );

  // Analytics tracking
  const { onVideoStart, onVideoPause, onTimeUpdate } = useVideoAnalytics({
    videoId: String(firstMedia?.videoId || post.id),
    userId: session?.user?.id,
    creatorId: post.user.id,
    contentSource: CONTENT_SOURCE.DISCOVER_PAGE,
    videoTitle: post.content || post.description || undefined,
    creatorName: post.user.name || post.user.username,
  });

  const postUrl = useMemo(() => {
    if (typeof window === 'undefined') return '';
    return `${window.location.origin}${pathname}?post=${post.id}`;
  }, [post.id, pathname]);

  const togglePlay = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      video.play().catch(() => {});
      setIsPlaying(true);
      onVideoStart(video.duration || 0);
    } else {
      video.pause();
      setIsPlaying(false);
      onVideoPause(video.currentTime || 0, video.duration || 0);
    }
  }, [onVideoStart, onVideoPause]);

  const toggleMute = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    const video = videoRef.current;
    if (!video) return;
    video.muted = !video.muted;
    setIsMuted(video.muted);
  }, []);

  const handleTimeProgress = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    setCurrentTime(video.currentTime);
    if (video.duration) {
      setDuration(video.duration);
      setProgress((video.currentTime / video.duration) * 100);
    }
    onTimeUpdate(video.currentTime, video.duration || 0);
  }, [onTimeUpdate]);

  const handleSeek = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const video = videoRef.current;
    if (!video || !video.duration) return;
    const newTime = (parseFloat(e.target.value) / 100) * video.duration;
    video.currentTime = newTime;
    setProgress(parseFloat(e.target.value));
  }, []);

  const handleLikeToggle = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      if (post.isLiked) {
        unLikeMutation.mutate();
      } else {
        likeMutation.mutate();
      }
    },
    [post.isLiked, likeMutation, unLikeMutation],
  );

  return (
    <div
      onWheel={handleWheel}
      className="relative flex h-[calc(100dvh-6rem)] max-h-[820px] select-none items-stretch justify-center overflow-hidden rounded-2xl border border-white/15 bg-black shadow-2xl md:h-[85vh]">
      {/* CENTRAL VERTICAL SHORTS PLAYER */}
      <div
        ref={containerRef}
        onClick={togglePlay}
        className="group relative flex aspect-[9/16] h-full shrink-0 cursor-pointer items-center justify-center overflow-hidden bg-black">
        {/* Admin-set age restriction / sensitive-content blur; keyed so it resets per short. */}
        <VideoPolicyGate
          key={post.id}
          policy={firstMedia ?? {}}
          thumbnail={firstMedia?.thumbnail}
          className="aspect-auto h-full rounded-none">
          {firstMedia?.url && !videoFailed ? (
            <video
              ref={videoRef}
              src={firstMedia.url}
              poster={firstMedia.thumbnail || undefined}
              autoPlay
              loop
              playsInline
              muted={isMuted}
              onError={() => {
                setIsPlaying(false);
                setVideoFailed(true);
              }}
              onTimeUpdate={handleTimeProgress}
              onPlay={() => {
                setIsPlaying(true);
                onVideoStart(videoRef.current?.duration || 0);
              }}
              onPause={() => {
                setIsPlaying(false);
                onVideoPause(videoRef.current?.currentTime || 0, videoRef.current?.duration || 0);
              }}
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="relative flex h-full w-full flex-col items-center justify-center gap-3 bg-slate-950 px-16 text-center text-white">
              <img
                src="/images/shorts-placeholder.svg"
                alt=""
                className="absolute inset-0 h-full w-full object-cover opacity-40"
              />
              <p className="relative font-semibold">
                {videoFailed ? 'This video is unavailable.' : 'No video source available.'}
              </p>
              {videoFailed && <p className="relative text-sm text-slate-200">Please try again later.</p>}
            </div>
          )}
        </VideoPolicyGate>

        {/* Play / Pause indicator overlay on tap */}
        {!videoFailed && !isPlaying && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/30">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-black/60 text-white backdrop-blur-md">
              <Play className="h-7 w-7 translate-x-0.5 fill-white" />
            </div>
          </div>
        )}

        {/* Top Controls Overlay */}
        <div className="pointer-events-auto absolute left-3 right-3 top-3 z-20 flex items-center justify-between">
          <div className="flex items-center gap-2">
            {onClose && (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onClose();
                }}
                type="button"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur-md transition-colors hover:bg-black/70"
                title="Close video">
                <X className="h-4 w-4" />
              </button>
            )}
            <button
              onClick={toggleMute}
              type="button"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur-md transition-colors hover:bg-black/70"
              title={isMuted ? 'Unmute' : 'Mute'}>
              {isMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* FLOATING ACTION BAR (Right Side of Short Video) */}
        <div
          className="pointer-events-auto absolute bottom-14 right-3 z-30 flex flex-col items-center gap-3"
          onClick={(e) => e.stopPropagation()}>
          {/* Like Button */}
          <div className="flex flex-col items-center gap-0.5">
            <button
              onClick={handleLikeToggle}
              type="button"
              className="flex h-10 w-10 items-center justify-center rounded-full bg-black/60 text-white backdrop-blur-md transition-transform hover:scale-110 hover:bg-black/80 active:scale-95"
              title={post.isLiked ? 'Unlike' : 'Like'}>
              <Heart
                className={cn(
                  'h-5 w-5 transition-colors',
                  post.isLiked ? 'fill-red-500 text-red-500' : 'text-white hover:text-red-400',
                )}
              />
            </button>
            <span className="rounded-full bg-black/60 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-white drop-shadow-md">
              {post._count.postLikes}
            </span>
          </div>

          {/* Comments Button (Toggles right side drawer) */}
          <div className="flex flex-col items-center gap-0.5">
            <button
              onClick={() => setCommentsOpen((prev) => !prev)}
              type="button"
              className={cn(
                'flex h-10 w-10 items-center justify-center rounded-full bg-black/60 text-white backdrop-blur-md transition-transform hover:scale-110 hover:bg-black/80 active:scale-95',
                commentsOpen && 'bg-primary text-primary-foreground',
              )}
              title="Comments">
              <MessageCircle className="h-5 w-5" />
            </button>
            <span className="rounded-full bg-black/60 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-white drop-shadow-md">
              {post._count.comments}
            </span>
          </div>

          {/* Share Button */}
          <div className="flex flex-col items-center gap-0.5">
            <button
              onClick={() => setIsShareOpen(true)}
              type="button"
              className="flex h-10 w-10 items-center justify-center rounded-full bg-black/60 text-white backdrop-blur-md transition-transform hover:scale-110 hover:bg-black/80 active:scale-95"
              title={t('share')}>
              <Share2 className="h-5 w-5" />
            </button>
            <span className="rounded-full bg-black/60 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-white drop-shadow-md">
              {t('share')}
            </span>
          </div>

          {/* Save / Playlist Button */}
          {firstMedia?.videoId && (
            <div className="flex flex-col items-center gap-0.5">
              <button
                onClick={() => setPlaylistDialogOpen(true)}
                type="button"
                className="flex h-10 w-10 items-center justify-center rounded-full bg-black/60 text-white backdrop-blur-md transition-transform hover:scale-110 hover:bg-black/80 active:scale-95"
                title={t('saveToPlaylist')}>
                <Plus className="h-5 w-5" />
              </button>
              <span className="rounded-full bg-black/60 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-white drop-shadow-md">
                Save
              </span>
            </div>
          )}

          {/* Video actions */}
          {firstMedia?.videoId && (
            <VideoCardMenu
              key={firstMedia.videoId}
              videoId={firstMedia.videoId}
              shareUrl={postUrl}
              title={post.content ?? t('shortFallback')}
              reportTargetType="VIDEO"
              reportTargetId={firstMedia.videoId}
              overlaid
            />
          )}

          {/* Doom Scroll Up / Down Navigation Controls */}
          {onNavigate && (
            <div className="flex flex-col gap-1.5 border-t border-white/15 pt-1.5">
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  goToPrevShort();
                }}
                type="button"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur-md transition-transform hover:scale-110 hover:bg-black/80 active:scale-95"
                title="Previous Short (Up Arrow / Scroll Up)">
                <ChevronUp className="h-5 w-5" />
              </button>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  goToNextShort();
                }}
                type="button"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur-md transition-transform hover:scale-110 hover:bg-black/80 active:scale-95"
                title="Next Short (Down Arrow / Scroll Down)">
                <ChevronDown className="h-5 w-5" />
              </button>
            </div>
          )}
        </div>

        {/* BOTTOM CREATOR & CAPTION OVERLAY */}
        <div
          className="pointer-events-auto absolute bottom-4 left-3 right-16 z-20 flex flex-col gap-2 text-left"
          onClick={(e) => e.stopPropagation()}>
          {/* Creator Info */}
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full border border-white/20 bg-primary/20 text-xs font-bold text-white">
              {post.user.profilePhoto ? (
                <img src={post.user.profilePhoto} alt="" className="h-full w-full object-cover" />
              ) : (
                getInitials(post.user.name ?? post.user.username ?? '?')
              )}
            </div>
            <div className="flex min-w-0 flex-col">
              <span className="truncate text-sm font-bold text-white drop-shadow">
                {post.user.name ?? post.user.username}
              </span>
              <span className="truncate text-[11px] text-white/80 drop-shadow">@{post.user.username || 'user'}</span>
            </div>
          </div>

          {/* Caption Text */}
          {(post.content || post.description) && (
            <div className="text-xs leading-snug text-white/90 drop-shadow">
              <p className={cn('whitespace-pre-wrap', !isDescExpanded && 'line-clamp-2')}>
                {post.content || post.description}
              </p>
              {(post.content || post.description || '').length > 70 && (
                <button
                  onClick={() => setIsDescExpanded((prev) => !prev)}
                  type="button"
                  className="mt-0.5 text-[11px] font-bold text-white opacity-90 hover:underline">
                  {isDescExpanded ? 'Less' : 'More'}
                </button>
              )}
            </div>
          )}
        </div>

        {/* Bottom Scrubber Progress Bar */}
        <div
          className="pointer-events-auto absolute bottom-0 left-0 right-0 z-30 h-1 cursor-pointer bg-white/20 transition-all group-hover:h-2"
          onClick={(e) => e.stopPropagation()}>
          <div className="h-full bg-red-500 transition-all duration-100" style={{ width: `${progress}%` }} />
          <input
            type="range"
            min="0"
            max="100"
            value={progress}
            onChange={handleSeek}
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          />
        </div>
      </div>

      {/* RIGHT SIDEBAR: COMMENTS PANEL (Connected with zero gap!) */}
      {commentsOpen && (
        <div className="absolute inset-0 z-40 flex h-full w-full min-w-0 flex-col bg-white duration-200 animate-in fade-in slide-in-from-right-4 dark:bg-card sm:relative sm:inset-auto sm:z-auto sm:w-[400px] sm:shrink-0 sm:border-l sm:border-border">
          {/* Comments Panel Header */}
          <div className="flex shrink-0 items-center justify-between border-b border-border bg-muted/30 p-4 pr-16 sm:pr-4">
            <h3 className="flex items-center gap-2 text-sm font-bold text-foreground">
              <MessageCircle className="h-4 w-4 text-primary" />
              Comments ({post._count.comments})
            </h3>
            <button
              onClick={() => setCommentsOpen(false)}
              type="button"
              className="flex h-7 w-7 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
              title="Close comments">
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Comments List */}
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
            <ShortsCommentsSection postId={post.id} />
          </div>

          {/* Comment Creation Form */}
          <div className="max-h-[50%] shrink-0 overflow-y-auto overscroll-contain border-t border-border bg-background p-4">
            <CommentCreate
              postId={post.id}
              creatorId={post.user.id}
              videoId={firstMedia?.videoId}
              contentSource={CONTENT_SOURCE.DISCOVER_PAGE}
            />
          </div>
        </div>
      )}

      {/* Modals for Share, Save, Report */}
      <ShareModal
        isOpen={isShareOpen}
        onClose={() => setIsShareOpen(false)}
        videoUrl={postUrl}
        videoTitle={post.content ?? t('shortFallback')}
      />

      {firstMedia?.videoId && (
        <>
          <AddToPlaylistDialog
            videoId={firstMedia.videoId}
            isOpen={playlistDialogOpen}
            onClose={() => setPlaylistDialogOpen(false)}
          />
        </>
      )}
    </div>
  );
}
