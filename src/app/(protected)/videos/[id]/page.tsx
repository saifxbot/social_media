'use client';

import { useEffect, useState, useMemo, useCallback } from 'react';
import { useQueryClient, useQuery } from '@tanstack/react-query';
import { useSession } from 'next-auth/react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';

import { CONTENT_SOURCE, CONTENT_TYPE, type ShareMethod } from '@/lib/analytics-events';
import { useEngagementTracking } from '@/hooks/useEngagementTracking';
import { VideoPlayer } from '../components/VideoPlayer';
import { VideoPolicyGate } from '@/components/videos/VideoPolicyGate';
import { ActionButtons } from '../components/ActionButtons';
import { EnhancedCommentSection } from '../components/EnhancedCommentSection';
import { ShareModal } from '../components/ShareModal';
import { VideoInfo } from '../components/VideoInfo';
import { UpNextSection } from '../components/UpNextSection';

import { useVideoQuery, VideoRemovedError } from '../quries/useVideoQuery';
import { useLikeVideoMutation } from '../mutations/useLikeVideoMutation';
import { useSubscribeMutation } from '../mutations/useSubscriptionMutation';
import { cn } from '@/lib/cn';
import { useLocale, useTranslations } from 'next-intl';

import { ApiVideo } from '../types';
import { formatViews, timeAgo as formatTimeAgo } from '../utils';
import { NO_THUMBNAIL } from '../constants';

/* ================= SINGLE VIDEO WATCH PAGE ================= */

export default function VideoWatchPage() {
  const t = useTranslations('videos');
  const tCommon = useTranslations('common');
  const locale = useLocale();
  const timeAgo = useCallback((date: string) => formatTimeAgo(date, locale), [locale]);
  const queryClient = useQueryClient();
  const { data: session } = useSession();
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const videoId = Number(params?.id);
  const playlistId = searchParams?.get('playlistId');

  // Fetch playlist details if playlistId is present
  const {
    data: playlistData,
    isLoading: isPlaylistLoading,
    error: playlistError,
  } = useQuery<{
    playlist: { id: number; title: string };
    videos: ApiVideo[];
  }>({
    queryKey: ['playlist-videos', playlistId],
    queryFn: async () => {
      const res = await fetch(`/api/playlists/${playlistId}`);
      if (!res.ok) throw new Error('Failed to load playlist');
      return res.json();
    },
    enabled: !!playlistId,
  });

  const {
    data: videoData,
    isLoading: isVideoLoading,
    error: videoError,
  } = useVideoQuery(!playlistId ? videoId : undefined);

  // Fetch related videos for the Up Next sidebar (non-playlist mode only)
  const { data: relatedData } = useQuery<{ videos: ApiVideo[] }>({
    queryKey: ['related-videos', videoId],
    queryFn: async () => {
      const res = await fetch(`/api/videos/${videoId}/related`);
      if (!res.ok) throw new Error('Failed to load related videos');
      return res.json();
    },
    enabled: !!videoId && !playlistId,
    staleTime: 5 * 60 * 1000,
  });

  const playlistVideos = playlistData?.videos;
  const displayVideos = useMemo(() => playlistVideos ?? [], [playlistVideos]);

  const [showShareModal, setShowShareModal] = useState(false);
  const [commentCount, setCommentCount] = useState(0);
  const [isDescExpanded, setIsDescExpanded] = useState(false);
  const [videoOverrides, setVideoOverrides] = useState<Partial<ApiVideo> | null>(null);
  const subscribeMutation = useSubscribeMutation();
  const likeMutation = useLikeVideoMutation();
  const engagement = useEngagementTracking({ userId: session?.user.id });

  /* ---------- FIND CURRENT VIDEO (derived, no useEffect delay) ---------- */
  const baseVideo = useMemo<ApiVideo | null>(() => {
    if (!videoId) return null;

    if (playlistId) {
      if (!displayVideos.length) return null;
      return displayVideos.find((v) => v.id === videoId) ?? null;
    }

    return videoData?.video ?? null;
  }, [videoId, playlistId, displayVideos, videoData]);

  const currentVideo = useMemo<ApiVideo | null>(() => {
    if (!baseVideo) return null;
    return videoOverrides ? { ...baseVideo, ...videoOverrides } : baseVideo;
  }, [baseVideo, videoOverrides]);

  // Reset overrides when the base video changes
  const currentVideoId = baseVideo?.id;
  useEffect(() => {
    setVideoOverrides(null);
    if (baseVideo) {
      setCommentCount(baseVideo.stats.comments);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentVideoId]);

  // Redirect if playlist video not found
  useEffect(() => {
    if (playlistId && videoId && displayVideos.length > 0 && !isPlaylistLoading) {
      const found = displayVideos.find((v) => v.id === videoId);
      if (!found) {
        router.push('/videos');
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playlistId, videoId, displayVideos.length, isPlaylistLoading]);

  /* ---------- LIKE ---------- */
  const handleLike = useCallback(() => {
    if (!currentVideo) return;

    likeMutation.mutate(currentVideo.id, {
      onSuccess: (result) => {
        engagement.trackLike({
          objectId: String(currentVideo.id),
          objectType: CONTENT_TYPE.VIDEO,
          creatorId: currentVideo.uploader.id,
          contentSource: CONTENT_SOURCE.VIDEOS_PAGE,
          likedByMe: !result.likedByMe,
        });
      },
      onError: () =>
        setVideoOverrides((prev) => ({
          ...prev,
          likedByMe: currentVideo.likedByMe,
          videoLikes: currentVideo.videoLikes,
        })),
    });

    setVideoOverrides((prev) => {
      const liked = currentVideo.likedByMe;
      return {
        ...prev,
        likedByMe: !liked,
        videoLikes: currentVideo.videoLikes + (liked ? -1 : 1),
      };
    });
  }, [currentVideo, likeMutation, engagement]);

  /* ---------- SUBSCRIBE ---------- */
  const handleSubscribe = useCallback(() => {
    if (!currentVideo?.channel || subscribeMutation.isPending) return;

    const { channel } = currentVideo;
    const wasSubscribed = channel.isSubscribedByMe;

    // Optimistic update — the page reads from ['video', id] / playlist data, so override locally
    setVideoOverrides((prev) => ({
      ...prev,
      channel: {
        ...channel,
        isSubscribedByMe: !wasSubscribed,
        subscriberCount: Math.max(0, channel.subscriberCount + (wasSubscribed ? -1 : 1)),
      },
    }));

    subscribeMutation.mutate(
      { handle: channel.handle, isSubscribed: wasSubscribed },
      {
        onError: () => {
          setVideoOverrides((prev) => ({ ...prev, channel }));
        },
      },
    );
  }, [currentVideo, subscribeMutation]);

  /* ---------- SHARE ---------- */
  const handleShareMethod = useCallback(
    (method: ShareMethod) => {
      if (!currentVideo) return;
      engagement.trackShare({
        objectId: String(currentVideo.id),
        objectType: CONTENT_TYPE.VIDEO,
        creatorId: currentVideo.uploader.id,
        contentSource: CONTENT_SOURCE.VIDEOS_PAGE,
        method,
      });
    },
    [currentVideo, engagement],
  );

  /* ---------- VIEW COUNT ---------- */
  const incrementCurrentVideoViews = useCallback(() => {
    if (!currentVideo) return;

    setVideoOverrides((prev) => ({
      ...prev,
      stats: { ...currentVideo.stats, views: currentVideo.stats.views + 1 },
    }));

    queryClient.setQueryData(['videos'], (old: { videos: ApiVideo[] } | undefined) => {
      if (!old) return old;
      return {
        ...old,
        videos: old.videos.map((v: ApiVideo) =>
          v.id === currentVideo.id ? { ...v, stats: { ...v.stats, views: v.stats.views + 1 } } : v,
        ),
      };
    });

    fetch(`/api/videos/${currentVideo.id}/view`, { method: 'POST' });
  }, [currentVideo, queryClient]);

  /* ---------- SELECT VIDEO ---------- */
  const selectVideo = useCallback(
    (video: ApiVideo) => {
      if (playlistId) {
        router.push(`/videos/${video.id}?playlistId=${playlistId}`);
      } else {
        router.push(`/videos/${video.id}`);
      }
    },
    [playlistId, router],
  );

  const upNextVideos = useMemo(() => {
    if (playlistId) {
      return currentVideo ? displayVideos.filter((v) => v.id !== currentVideo.id) : displayVideos;
    }
    return relatedData?.videos ?? [];
  }, [playlistId, displayVideos, currentVideo, relatedData]);

  const videoSources = useMemo(() => {
    // No processed renditions yet: play the original file. It isn't necessarily 720p, so don't call it that.
    return currentVideo?.sources ?? (currentVideo ? [{ label: 'Original', src: currentVideo.url }] : []);
  }, [currentVideo]);

  const handleShareClick = useCallback(() => {
    setShowShareModal(true);
  }, []);

  const handleShareModalClose = useCallback(() => {
    setShowShareModal(false);
  }, []);

  const handleCommentClick = useCallback(() => {
    document.getElementById('comments-section')?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  const handleBack = useCallback(() => {
    router.back();
  }, [router]);

  const handleCommentsCountChange = useCallback((count: number) => {
    setCommentCount(count);
  }, []);

  const videoUrl = useMemo(() => {
    return currentVideo ? `${window.location.origin}/videos/${currentVideo.id}` : '';
  }, [currentVideo]);

  const isPageLoading = (playlistId ? isPlaylistLoading : isVideoLoading) || !currentVideo;
  const pageError = playlistId ? playlistError : videoError;

  /* ---------- STATES ---------- */
  if (isPageLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      </div>
    );
  }

  if (pageError || !currentVideo) {
    return (
      <div className="flex min-h-screen items-center justify-center text-red-500">
        {pageError instanceof VideoRemovedError ? t('contentRemoved') : pageError?.message || t('videoNotFound')}
      </div>
    );
  }

  /* ================= RENDER ================= */

  return (
    <div className="min-h-screen bg-background">
      <div className="mx-auto max-w-[1800px] p-4 md:p-6">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_400px]">
          {/* LEFT COLUMN */}
          <div className="space-y-4">
            <button
              type="button"
              onClick={handleBack}
              className="flex w-fit items-center gap-2 rounded-lg py-2 pr-4 text-sm font-semibold text-slate-700 transition-colors hover:text-slate-900 dark:text-slate-300 dark:hover:text-white">
              <ArrowLeft className="h-5 w-5" />
              <span>{tCommon('back')}</span>
            </button>
            <VideoPolicyGate key={currentVideo.id} policy={currentVideo} thumbnail={currentVideo.thumbnail}>
              <VideoPlayer
                key={currentVideo.id}
                videoId={currentVideo.id}
                thumbnail={currentVideo.thumbnail || NO_THUMBNAIL}
                autoplay
                sources={videoSources}
                onViewCounted={incrementCurrentVideoViews}
                userId={session?.user?.id}
                creatorId={currentVideo.uploader.id}
                contentSource={CONTENT_SOURCE.VIDEOS_PAGE}
                contentCategory={currentVideo.category || 'ENTERTAINMENT'}
                isCreatorFollowed={currentVideo.channel?.isSubscribedByMe || false}
                videoTitle={currentVideo.videoTitle}
                creatorName={currentVideo.channel?.name || currentVideo.uploader.name || undefined}
                onGoBack={handleBack}
              />
            </VideoPolicyGate>

            <div>
              <h1 className="mb-2 text-xl font-semibold text-foreground">{currentVideo.title}</h1>
            </div>

            <div className="flex flex-col gap-4 border-b border-border/10 pb-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
              <VideoInfo
                channelName={currentVideo.channel?.name || ''}
                channelAvatar={currentVideo.channel?.avatar || ''}
                subscribers={currentVideo.channel?.subscriberCount || 0}
                isSubscribed={currentVideo.channel?.isSubscribedByMe ?? false}
                isOwnChannel={currentVideo.uploader.id === session?.user?.id}
                onSubscribe={handleSubscribe}
              />

              <ActionButtons
                likes={currentVideo.videoLikes}
                comments={commentCount}
                likedByMe={currentVideo.likedByMe}
                isInWatchLater={currentVideo.isInWatchLater}
                onLike={handleLike}
                onShare={handleShareClick}
                onComment={handleCommentClick}
                videoId={currentVideo.id}
                contentSource={CONTENT_SOURCE.VIDEOS_PAGE}
                creatorId={currentVideo.uploader.id}
              />
            </div>

            {/* YouTube-style description box */}
            <div
              onClick={() => setIsDescExpanded((prev) => !prev)}
              className="mt-4 cursor-pointer rounded-xl bg-slate-100 p-4 text-left transition-colors hover:bg-slate-200/80 dark:bg-slate-800/60 dark:hover:bg-slate-800">
              <div className="mb-1 flex gap-2 text-sm font-semibold text-slate-800 dark:text-slate-200">
                <span>{t('views', { count: formatViews(currentVideo.stats.views) })}</span>
                <span>•</span>
                <span>{timeAgo(currentVideo.createdAt)}</span>
              </div>
              <p
                className={cn(
                  'whitespace-pre-wrap text-sm leading-relaxed text-slate-700 dark:text-slate-300',
                  !isDescExpanded && 'line-clamp-2',
                )}>
                {currentVideo.description || t('noDescription')}
              </p>
              <button className="mt-2 block text-xs font-semibold text-slate-600 dark:text-slate-400">
                {isDescExpanded ? t('showLess') : t('showMore')}
              </button>
            </div>

            <div id="comments-section" className="pt-4">
              <EnhancedCommentSection
                videoId={currentVideo.id}
                isOwner={currentVideo.uploader.id === session?.user?.id}
                onCommentsCountChange={handleCommentsCountChange}
                videoCreatorId={currentVideo.uploader.id}
                contentSource={CONTENT_SOURCE.VIDEOS_PAGE}
              />
            </div>
          </div>

          {/* RIGHT COLUMN */}
          <div className="lg:sticky lg:top-6 lg:self-start">
            <UpNextSection
              videos={upNextVideos}
              currentVideoId={currentVideo.id}
              onVideoClick={selectVideo}
              formatViews={formatViews}
              timeAgo={timeAgo}
              title={
                playlistId && playlistData?.playlist?.title
                  ? t('playlistTitle', { title: playlistData.playlist.title })
                  : t('relatedVideos')
              }
            />
          </div>
        </div>

        {/* ShareModal — onShare fires with the exact method after user picks */}
        <ShareModal
          isOpen={showShareModal}
          onClose={handleShareModalClose}
          onShare={handleShareMethod}
          videoUrl={videoUrl}
          videoTitle={currentVideo.title}
        />
      </div>
    </div>
  );
}
