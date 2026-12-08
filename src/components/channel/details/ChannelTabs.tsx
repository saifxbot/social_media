'use client';

import { useEffect, useState, useMemo, useCallback, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { PostActions } from '@/components/shared/dashboard';
import { PostActionSizes } from '@/components/shared/dashboard/PostActions';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  ListVideo,
  Film,
  Plus,
  Search,
  Globe,
  Lock,
  EyeOff,
  ThumbsUp,
  MessageSquare,
  Eye,
  MoreHorizontal,
  Trash2,
  Pencil,
  X,
  Camera,
  Settings,
  Radio,
  FileText,
  Loader2,
} from 'lucide-react';
import { Posts } from '@/components/posts';
import { VideoCard } from '@/components/videos/VideoCard';
import { ApiVideo } from '@/app/(protected)/videos/types';
import type { AgeGate } from '@/lib/moderation/videoPolicy';
import { GetPost } from '@/types/definitions';
import { cn } from '@/lib/cn';
import { format } from 'date-fns';
import { useCreatePostModal } from '@/hooks/useCreatePostModal';
import { useDialogs } from '@/hooks/useDialogs';
import { GoLiveModal } from '@/components/channel/live/GoLiveModal';
import { LivePlayer } from '@/components/channel/live/LivePlayer';
import {
  AmanahButton,
  AmanahEmptyState,
  AmanahFeaturedVideoCard,
  AmanahPlaylistCard,
  AmanahSelect,
  AmanahShortsCard,
} from '@/components/shared/amanah';
import { getDateFnsLocale } from '@/i18n/dateFnsLocale';
import { useLocale, useTranslations } from 'next-intl';
import { useToast } from '@/hooks/useToast';
import { useFeatureFlags } from '@/hooks/useFeatureFlags';
import { fileNameToUrl } from '@/lib/storage/fileNameToUrl';
import { VideoGridSkeleton, ShortsCardSkeleton } from '@/components/videos/VideoSkeleton';
import { ChannelFeaturedSkeleton } from '@/components/shared/loading/ChannelDetailsSkeleton';
import { LoadingSkeleton as LoadingRegion } from '@/components/shared/loading/LoadingSkeleton';

export interface ChannelVideo {
  id: number;
  postId?: number | null;
  postType?: string | null;
  videoUrl?: string | null;
  title: string;
  description: string | null;
  thumbnail: string | null;
  videoFileName: string;
  duration: number | null;
  aspectRatio: string | null;
  width: number | null;
  height: number | null;
  createdAt: string;
  stats: {
    views: number;
    likes: number;
  };
  /** Admin-set video policy (see src/lib/moderation/videoPolicy.ts). */
  isAgeRestricted?: boolean;
  isSensitive?: boolean;
  ageGate?: AgeGate;
}

interface ChannelPlaylist {
  id: number;
  title: string;
  description: string | null;
  createdAt: string;
  videoCount: number;
  thumbnail: string | null;
  visibility?: string;
}

interface StudioPost {
  id: number;
  content: string | null;
  description: string | null;
  postType: string;
  visibility: string;
  createdAt: string;
  thumbnail: string | null;
  duration: number | null;
  views: number;
  likes: number;
  comments: number;
  isLiked: boolean;
  mediaCount: number;
  hasVideo: boolean;
  videoUrl?: string | null;
}

interface ChannelInfo {
  id: number;
  name: string;
  about: string | null;
  avatar: string | null;
  banner: string | null;
}

interface ChannelTabsProps {
  videos: ChannelVideo[];
  isLoading: boolean;
  handle: string;
  isOwner?: boolean;
  ownerId: string;
  activeTab?: string;
  setActiveTab?: (tab: string) => void;
  channel?: ChannelInfo;
  onChannelUpdate?: (updated: ChannelInfo) => void;
}

function formatDuration(seconds: number) {
  const m = Math.floor(seconds / 60);
  const s = String(seconds % 60).padStart(2, '0');
  return `${m}:${s}`;
}

function formatDate(dateStr: string, locale?: string | null) {
  return format(new Date(dateStr), 'MMM dd, yyyy', { locale: getDateFnsLocale(locale) });
}

function isShort(video: ChannelVideo) {
  if (video.postType === 'SHORT') return true;
  if (video.postType === 'VIDEO') return false;
  if (video.postType === 'PODCAST') return false;
  if (video.postType === 'LIVE') return false;
  if (video.height && video.width && video.height > video.width) return true;
  if (video.aspectRatio === '9:16') return true;
  if (video.duration && video.duration <= 60) return true;
  return false;
}

// Same rules as everywhere else: videos use the video files hostname, images the public site.
function getMediaUrl(fileName: string | null) {
  return fileNameToUrl(fileName);
}

function mapChannelVideoToApiVideo(video: ChannelVideo, channel?: ChannelInfo): ApiVideo {
  const thumbUrl = getMediaUrl(video.thumbnail);
  const videoUrl = getMediaUrl(video.videoUrl || video.videoFileName);
  const channelName = channel?.name || 'Channel';
  const avatarUrl = getMediaUrl(channel?.avatar ?? null);
  return {
    id: video.id,
    title: video.title || 'Video',
    description: video.description ?? null,
    thumbnail: thumbUrl,
    duration: video.duration,
    createdAt: video.createdAt ?? new Date().toISOString(),
    url: videoUrl ?? '',
    category: 'ENTERTAINMENT',
    uploader: {
      id: '',
      name: channelName,
      username: null,
      profilePhoto: avatarUrl,
    },
    channel: {
      id: channel?.id ?? 0,
      name: channelName,
      handle: '',
      avatar: avatarUrl ?? '',
      subscriberCount: 0,
      isSubscribedByMe: false,
    },
    stats: {
      views: video.stats?.views ?? 0,
      comments: 0,
    },
    videoLikes: video.stats?.likes ?? 0,
    likedByMe: false,
    postId: video.postId ?? video.id,
    isAgeRestricted: video.isAgeRestricted,
    isSensitive: video.isSensitive,
    ageGate: video.ageGate,
  };
}

function VideoThumbnail({ video, className = '' }: { video: ChannelVideo; className?: string }) {
  const thumbUrl = getMediaUrl(video.thumbnail);
  const videoUrl = getMediaUrl(video.videoUrl || video.videoFileName);

  return (
    <div className={`relative overflow-hidden rounded-xl bg-muted ${className}`}>
      {/* Play Icon Overlay */}
      <svg
        className="pointer-events-none absolute left-[50%] top-[50%] z-10 -translate-x-1/2 -translate-y-1/2 opacity-80 transition-transform group-hover:scale-110"
        width="40"
        height="40"
        viewBox="0 0 62 65"
        fill="none"
        xmlns="http://www.w3.org/2000/svg">
        <path
          d="M56.5792 23.8983C58.1402 24.7283 59.4459 25.9675 60.3564 27.483C61.2669 28.9984 61.748 30.733 61.748 32.501C61.748 34.269 61.2669 36.0036 60.3564 37.519C59.4459 39.0345 58.1402 40.2737 56.5792 41.1038L14.9402 63.7465C8.2355 67.3963 0 62.6513 0 55.147V9.85825C0 2.35075 8.2355 -2.391 14.9402 1.25225L56.5792 23.8983Z"
          fill="white"
        />
      </svg>

      {thumbUrl ? (
        <img src={thumbUrl} alt={video.title} className="h-full w-full object-cover" />
      ) : videoUrl ? (
        <video src={`${videoUrl}#t=0.1`} muted playsInline preload="metadata" className="h-full w-full object-cover" />
      ) : (
        <div className="flex h-full items-center justify-center bg-slate-200 text-slate-400 dark:bg-slate-800 dark:text-slate-500">
          <svg className="h-10 w-10 text-muted-foreground" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z"
            />
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
        </div>
      )}
      {video.duration && (
        <span className="absolute bottom-2 right-2 z-10 rounded bg-black/75 px-1.5 py-0.5 text-xs text-white">
          {formatDuration(video.duration)}
        </span>
      )}
    </div>
  );
}

function EmptyState({
  message,
  title,
  actionLabel,
  onAction,
}: {
  message: string;
  title?: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  const tVideos = useTranslations('videos');

  return (
    <div className="flex min-h-64 w-full flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-background/40 px-6 py-12 text-center">
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-primary/10 text-primary">
        <ListVideo className="h-7 w-7" />
      </div>
      <h3 className="text-base font-semibold text-foreground">{title ?? tVideos('nothingHereYet')}</h3>
      <p className="mt-1 max-w-md text-sm text-muted-foreground">{message}</p>
      {actionLabel && onAction && (
        <AmanahButton size="small" leadingIcon={<Plus className="h-4 w-4" />} onClick={onAction} className="mt-5">
          {actionLabel}
        </AmanahButton>
      )}
    </div>
  );
}

function LoadingSkeleton() {
  return (
    <LoadingRegion>
      <VideoGridSkeleton count={4} showAvatar />
    </LoadingRegion>
  );
}

function ShortsLoadingSkeleton() {
  return (
    <LoadingRegion>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
        {[0, 1, 2, 3, 4, 5].map((index) => (
          <ShortsCardSkeleton key={index} />
        ))}
      </div>
    </LoadingRegion>
  );
}

// ─── Visibility Badge ──────────────────────────────────────────────────────
function VisibilityBadge({ visibility }: { visibility: string }) {
  const tCommon = useTranslations('common');
  const tChannels = useTranslations('channels');
  const config: Record<string, { icon: React.ReactNode; label: string; color: string }> = {
    PUBLIC: { icon: <Globe className="h-3.5 w-3.5" />, label: tCommon('public'), color: 'text-green-600' },
    UNLISTED: {
      icon: <EyeOff className="h-3.5 w-3.5" />,
      label: tChannels('visibilityUnlisted'),
      color: 'text-yellow-600',
    },
    PRIVATE: { icon: <Lock className="h-3.5 w-3.5" />, label: tCommon('private'), color: 'text-red-500' },
  };
  const c = config[visibility] || config.PUBLIC;
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-medium ${c.color}`}>
      {c.icon} {c.label}
    </span>
  );
}

// ─── Studio Table Row ──────────────────────────────────────────────────────
function StudioTableRow({
  post,
  onClick,
  onDelete,
}: {
  post: StudioPost;
  onClick: () => void;
  onDelete: (id: number) => void;
}) {
  const [showMenu, setShowMenu] = useState(false);
  const thumbSrc = post.thumbnail;
  const tVideos = useTranslations('videos');
  const tCommon = useTranslations('common');
  const tChannels = useTranslations('channels');
  const dateLocale = getDateFnsLocale(useLocale());

  return (
    <tr
      className="group cursor-pointer border-b border-border/40 transition-colors hover:bg-accent/30"
      onClick={onClick}>
      {/* Checkbox */}
      <td className="w-12 px-4 py-3" onClick={(e) => e.stopPropagation()}>
        <input type="checkbox" className="h-4 w-4 rounded border-border text-primary focus:ring-primary/30" />
      </td>

      {/* Video/Content */}
      <td className="min-w-[280px] px-4 py-3">
        <div className="flex items-center gap-3">
          <div className="relative h-16 w-28 flex-shrink-0 overflow-hidden rounded-lg bg-muted">
            {thumbSrc && !thumbSrc.toLowerCase().endsWith('.mp4') ? (
              <img src={thumbSrc} alt={post.content || ''} className="h-full w-full object-cover" />
            ) : post.videoUrl ? (
              <video
                src={`${post.videoUrl}#t=0.1`}
                muted
                playsInline
                preload="metadata"
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center bg-slate-100 dark:bg-slate-800">
                <FileText className="h-6 w-6 text-slate-400" />
              </div>
            )}
            {post.duration && (
              <span className="absolute bottom-1 right-1 rounded bg-black/75 px-1 py-0.5 text-[10px] text-white">
                {formatDuration(post.duration)}
              </span>
            )}
          </div>
          <div className="min-w-0">
            <p className="line-clamp-1 text-sm font-medium text-foreground transition-colors group-hover:text-primary">
              {post.content || tChannels('untitled')}
            </p>
            <p className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">
              {post.description || tVideos('noDescription')}
            </p>
          </div>
        </div>
      </td>

      {/* Visibility */}
      <td className="w-32 min-w-[120px] whitespace-nowrap px-4 py-3">
        <VisibilityBadge visibility={post.visibility} />
      </td>

      {/* Date */}
      <td className="w-32 min-w-[120px] whitespace-nowrap px-4 py-3">
        <div className="text-xs text-muted-foreground">
          <div>{format(new Date(post.createdAt), 'MMM dd, yyyy', { locale: dateLocale })}</div>
          <div className="text-[10px]">{tChannels('uploaded')}</div>
        </div>
      </td>

      {/* Views */}
      <td className="w-24 min-w-[90px] whitespace-nowrap px-4 py-3 text-center">
        <span className="text-sm text-foreground">{post.views.toLocaleString()}</span>
      </td>

      {/* Comments */}
      <td className="w-28 min-w-[110px] whitespace-nowrap px-4 py-3 text-center">
        <span className="inline-flex items-center gap-1 text-sm text-muted-foreground">
          <MessageSquare className="h-3.5 w-3.5" /> {post.comments}
        </span>
      </td>

      {/* Likes */}
      <td className="w-24 min-w-[90px] whitespace-nowrap px-4 py-3 text-center">
        <span className="inline-flex items-center gap-1 text-sm text-muted-foreground">
          <ThumbsUp className="h-3.5 w-3.5" /> {post.likes}
        </span>
      </td>

      {/* Actions */}
      <td className="w-20 min-w-[80px] whitespace-nowrap px-4 py-3 text-center" onClick={(e) => e.stopPropagation()}>
        <div className="relative inline-block text-left">
          <button
            onClick={() => setShowMenu(!showMenu)}
            className="rounded-full p-1.5 transition-colors hover:bg-accent">
            <MoreHorizontal className="h-4 w-4 text-muted-foreground" />
          </button>
          {showMenu && (
            <div className="absolute right-0 top-8 z-20 w-36 rounded-lg border border-border bg-popover py-1 shadow-lg rtl:left-0 rtl:right-auto">
              <button
                onClick={() => {
                  onDelete(post.id);
                  setShowMenu(false);
                }}
                className="flex w-full items-center gap-2 px-3 py-2 text-xs text-red-500 hover:bg-accent">
                <Trash2 className="h-3.5 w-3.5" /> {tCommon('delete')}
              </button>
            </div>
          )}
        </div>
      </td>
    </tr>
  );
}

// ─── Studio Table Skeleton ─────────────────────────────────────────────────
function StudioTableSkeleton() {
  return (
    <div className="space-y-3">
      {[1, 2, 3].map((i) => (
        <div key={i} className="flex items-center gap-4 px-4 py-3">
          <div className="h-4 w-4 animate-pulse rounded bg-muted" />
          <div className="h-16 w-28 animate-pulse rounded-lg bg-muted" />
          <div className="flex-1 space-y-2">
            <div className="h-4 w-3/4 animate-pulse rounded bg-muted" />
            <div className="h-3 w-1/2 animate-pulse rounded bg-muted" />
          </div>
          <div className="h-4 w-16 animate-pulse rounded bg-muted" />
          <div className="h-4 w-20 animate-pulse rounded bg-muted" />
          <div className="h-4 w-12 animate-pulse rounded bg-muted" />
        </div>
      ))}
    </div>
  );
}

// ─── Studio Content View ───────────────────────────────────────────────────
function StudioContentView({
  handle,
  postType,
  tabLabel,
  uploadLabel,
  defaultPostType,
  contentColumnLabel,
  hideHeader = false,
  onUpload,
  uploadDisabled = false,
}: {
  handle: string;
  postType: string;
  tabLabel: string;
  uploadLabel: string;
  defaultPostType: string;
  contentColumnLabel?: string;
  hideHeader?: boolean;
  onUpload?: () => void;
  /** The content type is switched off by an admin feature flag: hide the upload actions. */
  uploadDisabled?: boolean;
}) {
  const tPages = useTranslations('pages');
  const tChannels = useTranslations('channels');
  const router = useRouter();
  const primaryColumnLabel =
    contentColumnLabel ||
    (postType === 'POST'
      ? tChannels('columnContent')
      : postType === 'SHORT'
      ? tChannels('columnShort')
      : postType === 'PODCAST'
      ? tChannels('columnPodcast')
      : postType === 'LIVE'
      ? tChannels('columnStream')
      : tChannels('columnVideo'));
  const { confirm } = useDialogs();
  const { launchCreatePost } = useCreatePostModal();
  const [posts, setPosts] = useState<StudioPost[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const handleUpload = () => {
    if (onUpload) {
      onUpload();
      return;
    }
    launchCreatePost({ defaultPostType, autoOpenUpload: defaultPostType !== 'POST' });
  };

  const handleVideoCardClick = useCallback(
    (item: { id: number; postId?: number | null }) => {
      const targetPostId = item.postId || item.id;
      const currentPath = typeof window !== 'undefined' ? window.location.pathname : '';
      const params = new URLSearchParams(typeof window !== 'undefined' ? window.location.search : '');
      params.set('post', String(targetPostId));
      router.push(`${currentPath}?${params.toString()}`, { scroll: false });
    },
    [router],
  );

  const loadPosts = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await fetch(`/api/channels/${handle}/posts?type=${postType}`);
      if (res.ok) {
        const data = await res.json();
        setPosts(data.posts ?? []);
      }
    } catch (e) {
      console.error(`Failed to load ${tabLabel}`, e);
    } finally {
      setIsLoading(false);
    }
  }, [handle, postType, tabLabel]);

  useEffect(() => {
    loadPosts();
  }, [loadPosts]);

  const filteredPosts = useMemo(() => {
    if (!searchQuery.trim()) return posts;
    const q = searchQuery.toLowerCase();
    return posts.filter(
      (p) =>
        (p.content && p.content.toLowerCase().includes(q)) ||
        (p.description && p.description.toLowerCase().includes(q)),
    );
  }, [posts, searchQuery]);

  const handleDelete = (postId: number) => {
    confirm({
      title: tChannels('deleteContentTitle'),
      message: tChannels('deleteContentMessage'),
      onConfirm: async () => {
        try {
          const res = await fetch(`/api/posts/${postId}`, { method: 'DELETE' });
          if (res.ok) {
            setPosts((prev) => prev.filter((p) => p.id !== postId));
          }
        } catch (e) {
          console.error('Failed to delete post:', e);
        }
      },
    });
  };

  const emptyCopy = (() => {
    switch (postType) {
      case 'SHORT':
        return { title: tChannels('noShortsYet'), message: tChannels('uploadFirstShort') };
      case 'POST':
        return { title: tChannels('noPostsYet'), message: tChannels('uploadFirstPost') };
      case 'PODCAST':
        return { title: tChannels('noPodcastsYet'), message: tChannels('uploadFirstPodcast') };
      case 'LIVE':
        return { title: tChannels('noStreamsYet'), message: tChannels('uploadFirstStream') };
      default:
        return { title: tChannels('noVideosYet'), message: tChannels('uploadFirstVideo') };
    }
  })();

  return (
    <div className="space-y-6">
      {/* Studio Header */}
      {!hideHeader && (
        <div className="flex items-start justify-between">
          <div>
            <h1 className="text-2xl font-bold text-foreground">{tChannels('channelContentTitle')}</h1>
            <p className="mt-1 text-sm text-muted-foreground">{tChannels('channelContentDescription')}</p>
          </div>
          {!uploadDisabled && (
            <button
              onClick={handleUpload}
              className="flex items-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-primary/90">
              <Plus className="h-4 w-4" />
              {uploadLabel}
            </button>
          )}
        </div>
      )}

      {/* Search bar */}
      <div className="relative max-w-sm">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <input
          type="text"
          placeholder={tChannels('filterContentPlaceholder')}
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="w-full rounded-lg border border-border bg-background py-2 pl-10 pr-4 text-sm placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
        />
      </div>

      {/* Table */}
      {isLoading ? (
        <StudioTableSkeleton />
      ) : filteredPosts.length === 0 ? (
        <EmptyState
          title={searchQuery.trim() ? 'No matching content' : `No ${tabLabel.toLowerCase()} yet`}
          message={
            searchQuery.trim()
              ? tPages('noDiscoverSearchDescription')
              : `Upload your first ${tabLabel.toLowerCase().replace(/s$/, '')} to start building your channel.`
          }
          actionLabel={searchQuery.trim() || uploadDisabled ? undefined : uploadLabel}
          onAction={searchQuery.trim() || uploadDisabled ? undefined : handleUpload}
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border/60 bg-white dark:bg-slate-900/50">
          <table className="w-full min-w-[840px] text-left">
            <thead>
              <tr className="border-b border-border/60 bg-slate-50/80 dark:bg-slate-800/50">
                <th className="w-12 px-4 py-3.5">
                  <input type="checkbox" className="h-4 w-4 rounded border-border text-primary focus:ring-primary/30" />
                </th>
                <th className="min-w-[280px] whitespace-nowrap px-4 py-3.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  {primaryColumnLabel}
                </th>
                <th className="w-32 min-w-[120px] whitespace-nowrap px-4 py-3.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  {tChannels('columnVisibility')}
                </th>
                <th className="w-32 min-w-[120px] whitespace-nowrap px-4 py-3.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  {tChannels('columnDate')}
                </th>
                <th className="w-24 min-w-[90px] whitespace-nowrap px-4 py-3.5 text-center text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  {tChannels('columnViews')}
                </th>
                <th className="w-28 min-w-[110px] whitespace-nowrap px-4 py-3.5 text-center text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  {tChannels('columnComments')}
                </th>
                <th className="w-24 min-w-[90px] whitespace-nowrap px-4 py-3.5 text-center text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  {tChannels('columnLikes')}
                </th>
                <th className="w-20 min-w-[80px] whitespace-nowrap px-4 py-3.5 text-center text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  {tChannels('columnActions')}
                </th>
              </tr>
            </thead>
            <tbody>
              {filteredPosts.map((post) => (
                <StudioTableRow
                  key={post.id}
                  post={post}
                  onClick={() => handleVideoCardClick(post)}
                  onDelete={handleDelete}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export const ChannelTabs = ({
  videos,
  isLoading,
  handle,
  isOwner = false,
  ownerId,
  activeTab: passedActiveTab,
  setActiveTab: passedSetActiveTab,
  channel: channelProp,
  onChannelUpdate,
}: ChannelTabsProps) => {
  const tCommon = useTranslations('common');
  const tVideos = useTranslations('videos');
  const tChannels = useTranslations('channels');
  const tNav = useTranslations('nav');
  const featureFlags = useFeatureFlags();
  const tSettings = useTranslations('settings');
  const tPages = useTranslations('pages');
  const locale = useLocale();
  const { showToast } = useToast();
  const [localActiveTab, setLocalActiveTab] = useState('home');
  const [hasCommunityPosts, setHasCommunityPosts] = useState<boolean | null>(null);
  const activeTab = passedActiveTab ?? localActiveTab;
  const setActiveTab = passedSetActiveTab ?? setLocalActiveTab;

  const regularVideos = videos.filter((v) => !isShort(v) && v.postType !== 'LIVE' && v.postType !== 'PODCAST');
  const shorts = videos.filter((v) => isShort(v));
  const lives = videos.filter((v) => v.postType === 'LIVE');
  const podcasts = videos.filter((v) => v.postType === 'PODCAST');
  const featured = regularVideos[0];

  const router = useRouter();
  const { alert, confirm } = useDialogs();

  const handleVideoCardClick = useCallback(
    (item: { id: number; postId?: number | null }) => {
      const targetPostId = item.postId || item.id;
      const currentPath = typeof window !== 'undefined' ? window.location.pathname : '';
      const params = new URLSearchParams(typeof window !== 'undefined' ? window.location.search : '');
      params.set('post', String(targetPostId));
      router.push(`${currentPath}?${params.toString()}`, { scroll: false });
    },
    [router],
  );

  const handleCommunityPostsStateChange = useCallback((hasContent: boolean, loading: boolean) => {
    setHasCommunityPosts(loading ? null : hasContent);
  }, []);

  const [playlists, setPlaylists] = useState<ChannelPlaylist[]>([]);
  const [playlistsLoading, setPlaylistsLoading] = useState(false);
  const [playlistsLoaded, setPlaylistsLoaded] = useState(false);
  const [createPlaylistOpen, setCreatePlaylistOpen] = useState(false);
  const [createTitle, setCreateTitle] = useState('');
  const [createDescription, setCreateDescription] = useState('');
  const [createThumbnail, setCreateThumbnail] = useState<File | null>(null);
  const [createVisibility, setCreateVisibility] = useState<'PUBLIC' | 'PRIVATE' | 'UNLISTED'>('PUBLIC');
  const [isCreatingPlaylist, setIsCreatingPlaylist] = useState(false);
  const [playlistError, setPlaylistError] = useState('');

  const [videoPosts, setVideoPosts] = useState<GetPost[]>([]);
  const [videoPostsLoading, setVideoPostsLoading] = useState(false);
  const [videoPostsLoaded, setVideoPostsLoaded] = useState(false);

  // Live streaming state
  const [goLiveOpen, setGoLiveOpen] = useState(false);
  const [liveStreamData, setLiveStreamData] = useState<{
    isLive: boolean;
    stream?: {
      id: string;
      title: string;
      description?: string;
      viewerCount: number;
      startedAt?: string;
      playbackUrl: string;
      webrtcPlaybackUrl: string;
    };
    channel?: { name: string; avatar: string | null };
  } | null>(null);
  const [liveCheckLoading, setLiveCheckLoading] = useState(false);

  // Channel Studio state
  const [internalChannel, setInternalChannel] = useState<ChannelInfo | null>(channelProp ?? null);
  const effectiveChannel = channelProp ?? internalChannel;

  const [studioName, setStudioName] = useState(channelProp?.name ?? '');
  const [studioAbout, setStudioAbout] = useState(channelProp?.about ?? '');
  const [studioAvatar, setStudioAvatar] = useState<string | null>(channelProp?.avatar ?? null);
  const [studioBanner, setStudioBanner] = useState<string | null>(channelProp?.banner ?? null);
  const [studioSaving, setStudioSaving] = useState(false);
  const [studioError, setStudioError] = useState('');
  const studioAvatarRef = useRef<HTMLInputElement>(null);
  const studioBannerRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (channelProp) {
      setInternalChannel(channelProp);
      setStudioName(channelProp.name);
      setStudioAbout(channelProp.about ?? '');
      setStudioAvatar(channelProp.avatar);
      setStudioBanner(channelProp.banner);
    } else if (handle && isOwner) {
      // Fallback: fetch channel details if channelProp was not passed
      fetch(`/api/channels/${handle}`)
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (data?.channel) {
            setInternalChannel(data.channel);
            setStudioName(data.channel.name);
            setStudioAbout(data.channel.about ?? '');
            setStudioAvatar(data.channel.avatar);
            setStudioBanner(data.channel.banner);
          }
        })
        .catch((err) => console.error('Failed to fetch fallback channel data:', err));
    }
  }, [channelProp, handle, isOwner]);

  const handleStudioSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveChannel) {
      const msg = tChannels('channelNotLoadedUpdate');
      setStudioError(msg);
      showToast({ type: 'error', title: tChannels('errorTitle'), message: msg });
      return;
    }

    const trimmedName = studioName.trim();
    if (!trimmedName) {
      const msg = tChannels('channelNameRequired');
      setStudioError(msg);
      showToast({ type: 'error', title: tChannels('validationErrorTitle'), message: msg });
      return;
    }
    if (trimmedName.length > 100) {
      const msg = tChannels('channelNameMaxLength');
      setStudioError(msg);
      showToast({ type: 'error', title: tChannels('validationErrorTitle'), message: msg });
      return;
    }
    if (studioAbout.length > 1000) {
      const msg = tChannels('channelDescriptionMaxLength');
      setStudioError(msg);
      showToast({ type: 'error', title: tChannels('validationErrorTitle'), message: msg });
      return;
    }

    setStudioSaving(true);
    setStudioError('');
    try {
      const fd = new FormData();
      fd.append('channelId', String(effectiveChannel.id));
      fd.append('name', trimmedName);
      fd.append('about', studioAbout.trim());
      const res = await fetch('/api/channels/update', { method: 'PUT', body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save');
      setStudioName(data.channel.name);
      setStudioAbout(data.channel.about ?? '');
      setInternalChannel((prev) => (prev ? { ...prev, ...data.channel } : data.channel));
      onChannelUpdate?.(data.channel);
      showToast({
        type: 'success',
        title: tChannels('successTitle'),
        message: tChannels('channelUpdatedSuccess'),
      });
    } catch (err: any) {
      const errorMsg = err.message || tCommon('somethingWentWrong');
      setStudioError(errorMsg);
      showToast({
        type: 'error',
        title: tChannels('errorTitle'),
        message: errorMsg,
      });
    } finally {
      setStudioSaving(false);
    }
  };

  const handleStudioAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!effectiveChannel) {
      const msg = tChannels('channelNotLoadedAvatar');
      setStudioError(msg);
      showToast({ type: 'error', title: tChannels('errorTitle'), message: msg });
      return;
    }
    setStudioSaving(true);
    setStudioError('');
    try {
      const fd = new FormData();
      fd.append('channelId', String(effectiveChannel.id));
      fd.append('name', studioName || effectiveChannel.name);
      fd.append('avatar', file);
      const res = await fetch('/api/channels/update', { method: 'PUT', body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to upload avatar');
      setStudioAvatar(data.channel.avatar);
      setInternalChannel((prev) => (prev ? { ...prev, ...data.channel } : data.channel));
      onChannelUpdate?.(data.channel);
      showToast({
        type: 'success',
        title: tChannels('successTitle'),
        message: tChannels('channelPictureUpdatedSuccess'),
      });
    } catch (err: any) {
      const msg = err.message || tChannels('avatarUploadFailed');
      setStudioError(msg);
      showToast({
        type: 'error',
        title: tChannels('errorTitle'),
        message: msg,
      });
    } finally {
      setStudioSaving(false);
    }
  };

  const handleStudioBannerChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!effectiveChannel) {
      const msg = tChannels('channelNotLoadedBanner');
      setStudioError(msg);
      showToast({ type: 'error', title: tChannels('errorTitle'), message: msg });
      return;
    }
    setStudioSaving(true);
    setStudioError('');
    try {
      const fd = new FormData();
      fd.append('channelId', String(effectiveChannel.id));
      fd.append('name', studioName || effectiveChannel.name);
      fd.append('banner', file);
      const res = await fetch('/api/channels/update', { method: 'PUT', body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to upload banner');
      setStudioBanner(data.channel.banner);
      setInternalChannel((prev) => (prev ? { ...prev, ...data.channel } : data.channel));
      onChannelUpdate?.(data.channel);
      showToast({
        type: 'success',
        title: tChannels('successTitle'),
        message: tChannels('channelBannerUpdatedSuccess'),
      });
    } catch (err: any) {
      const msg = err.message || tChannels('bannerUploadFailed');
      setStudioError(msg);
      showToast({
        type: 'error',
        title: tChannels('errorTitle'),
        message: msg,
      });
    } finally {
      setStudioSaving(false);
    }
  };

  const loadVideoPosts = async () => {
    if (videoPostsLoaded) return;
    setVideoPostsLoading(true);
    try {
      const res = await fetch(`/api/posts/videos?userId=${ownerId}&limit=20`);
      if (res.ok) {
        const data = await res.json();
        setVideoPosts(data ?? []);
      }
    } catch (e) {
      console.error('Failed to load video posts', e);
    } finally {
      setVideoPostsLoading(false);
      setVideoPostsLoaded(true);
    }
  };

  useEffect(() => {
    loadVideoPosts();
  }, [ownerId]);

  // Check live stream status for this channel
  const checkLiveStatus = useCallback(async () => {
    if (!handle) return;
    setLiveCheckLoading(true);
    try {
      const res = await fetch(`/api/live/active?channelHandle=${handle}`);
      if (res.ok) {
        const data = await res.json();
        setLiveStreamData(data);
      }
    } catch (e) {
      console.error('Failed to check live status', e);
    } finally {
      setLiveCheckLoading(false);
    }
  }, [handle]);

  // Check live status when switching to the live tab
  useEffect(() => {
    if (activeTab === 'live') {
      checkLiveStatus();
    }
  }, [activeTab, checkLiveStatus]);

  // Poll live stream status while live to keep viewer count and details in sync
  useEffect(() => {
    if (activeTab !== 'live' || !liveStreamData?.isLive || !handle) return;

    const interval = setInterval(async () => {
      try {
        const res = await fetch(`/api/live/active?channelHandle=${handle}`);
        if (res.ok) {
          const data = await res.json();
          // Only update if stream state is still live
          setLiveStreamData(data);
        }
      } catch (e) {
        console.error('Failed to poll live status', e);
      }
    }, 10000); // Poll every 10 seconds

    return () => clearInterval(interval);
  }, [activeTab, liveStreamData?.isLive, handle]);

  const loadPlaylists = async (force = false) => {
    if (playlistsLoaded && !force) return;
    setPlaylistsLoading(true);
    try {
      const endpoint = isOwner ? '/api/playlists' : `/api/channels/${handle}/playlists`;
      const res = await fetch(endpoint);
      if (res.ok) {
        const data = await res.json();
        setPlaylists(data.playlists ?? []);
      }
    } catch (e) {
      console.error('Failed to load playlists', e);
    } finally {
      setPlaylistsLoading(false);
      setPlaylistsLoaded(true);
    }
  };

  const handleCreatePlaylistSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!createTitle.trim()) return;

    setIsCreatingPlaylist(true);
    setPlaylistError('');

    try {
      const form = new FormData();
      form.set('title', createTitle.trim());
      form.set('description', createDescription.trim());
      form.set('visibility', createVisibility);
      if (createThumbnail) form.set('thumbnail', createThumbnail);
      const res = await fetch('/api/playlists', { method: 'POST', body: form });

      const resData = await res.json();
      if (!res.ok) {
        throw new Error(resData.errorMessage || resData.error || 'Failed to create playlist');
      }

      setCreateThumbnail(null);
      setCreateTitle('');
      setCreateDescription('');
      setCreateVisibility('PUBLIC');
      setCreatePlaylistOpen(false);
      loadPlaylists(true);
    } catch (err: any) {
      setPlaylistError(err.message || 'Failed to create playlist');
    } finally {
      setIsCreatingPlaylist(false);
    }
  };

  const handleDeletePlaylist = (e: React.MouseEvent, playlistId: number) => {
    e.stopPropagation();
    confirm({
      title: tChannels('deletePlaylistTitle'),
      message: tChannels('deletePlaylistMessage'),
      onConfirm: async () => {
        try {
          const res = await fetch(`/api/playlists/${playlistId}`, { method: 'DELETE' });

          if (!res.ok) {
            const errData = await res.json();
            throw new Error(errData.error || 'Failed to delete playlist');
          }

          loadPlaylists(true);
        } catch (err: any) {
          alert({
            title: tChannels('couldNotDeletePlaylist'),
            message: err.message || tChannels('pleaseTryAgain'),
          });
        }
      },
    });
  };

  const triggerClass =
    'rounded-none border-b-2 !shadow-none border-transparent text-sm font-medium text-gray-400 data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:text-foreground px-6 py-2.5 transition-colors hover:text-foreground';

  return (
    <div>
      <Tabs
        value={activeTab}
        onValueChange={(val) => {
          setActiveTab(val);
          if (val === 'playlists') loadPlaylists();
        }}
        className="w-full">
        <TabsList className="flex h-auto w-full max-w-[859px] justify-start gap-0 rounded-none border-0 border-b border-border bg-transparent p-0">
          <TabsTrigger value="home" className={triggerClass}>
            {tNav('home')}
          </TabsTrigger>
          <TabsTrigger value="videos" className={triggerClass}>
            {tCommon('videos')}
          </TabsTrigger>
          <TabsTrigger value="shorts" className={triggerClass}>
            {tVideos('shorts')}
          </TabsTrigger>
          <TabsTrigger value="playlists" className={triggerClass}>
            {tVideos('playlists')}
          </TabsTrigger>
          <TabsTrigger value="live" className={triggerClass}>
            {tVideos('live')}
          </TabsTrigger>
          <TabsTrigger value="podcasts" className={triggerClass}>
            {tVideos('podcasts')}
          </TabsTrigger>
          <TabsTrigger value="post" className={triggerClass}>
            {tCommon('posts')}
          </TabsTrigger>
          {isOwner && (
            <TabsTrigger value="studio" className={triggerClass}>
              <Settings className="mr-1.5 h-3.5 w-3.5" />
              {tChannels('channelStudioTitle')}
            </TabsTrigger>
          )}
        </TabsList>

        {/* Home Tab */}
        <TabsContent value="home" className="mt-8 space-y-10 rounded-2xl bg-white p-5 dark:bg-card">
          {/* 1. Featured Video Section */}
          {isLoading ? (
            <LoadingRegion>
              <ChannelFeaturedSkeleton />
            </LoadingRegion>
          ) : featured ? (
            <AmanahFeaturedVideoCard
              heading={tChannels('featuredVideo')}
              title={featured.title}
              description={featured.description || tVideos('noDescription')}
              thumbnail={getMediaUrl(featured.thumbnail) || ''}
              date={formatDate(featured.createdAt, locale)}
              time={featured.duration ? formatDuration(featured.duration) : undefined}
              onPlay={() => handleVideoCardClick(featured)}
              className="cursor-pointer"
              onClick={() => handleVideoCardClick(featured)}
            />
          ) : null}

          {/* 2. Videos Section */}
          {(isLoading || regularVideos.length > 0) && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h3
                  className="cursor-pointer text-base font-semibold text-[var(--amanah-text)] transition-colors hover:text-[var(--amanah-primary)]"
                  onClick={() => setActiveTab('videos')}>
                  {tCommon('videos')}
                </h3>
                <button
                  onClick={() => setActiveTab('videos')}
                  className="text-xs font-semibold text-[var(--amanah-primary)] hover:underline">
                  {tCommon('seeAll')}
                </button>
              </div>
              {isLoading ? (
                <LoadingSkeleton />
              ) : (
                <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                  {regularVideos.slice(0, 4).map((video) => (
                    <div key={video.id} className="w-full">
                      <VideoCard video={mapChannelVideoToApiVideo(video, effectiveChannel ?? channelProp)} />
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* 3. Shorts Section */}
          {(isLoading || shorts.length > 0) && (
            <div className="border-[var(--amanah-border)]/40 space-y-4 border-t pt-8">
              <div className="flex items-center justify-between">
                <h3
                  className="cursor-pointer text-base font-semibold text-[var(--amanah-text)] transition-colors hover:text-[var(--amanah-primary)]"
                  onClick={() => setActiveTab('shorts')}>
                  {tVideos('shorts')}
                </h3>
                <button
                  onClick={() => setActiveTab('shorts')}
                  className="text-xs font-semibold text-[var(--amanah-primary)] hover:underline">
                  {tCommon('seeAll')}
                </button>
              </div>
              {isLoading ? (
                <ShortsLoadingSkeleton />
              ) : (
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
                  {shorts.slice(0, 6).map((short) => (
                    <div key={short.id} className="w-full">
                      <VideoCard
                        video={mapChannelVideoToApiVideo(short, effectiveChannel ?? channelProp)}
                        variant="shorts"
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* 4. Posts Section */}
          <div className={cn('space-y-4 border-t border-border/40 pt-8', hasCommunityPosts === false && 'hidden')}>
            <div className="flex items-center justify-between">
              <h3
                className="cursor-pointer text-base font-semibold text-foreground transition-colors hover:text-primary"
                onClick={() => setActiveTab('post')}>
                {tVideos('communityPosts')}
              </h3>
              <button
                onClick={() => setActiveTab('post')}
                className="text-xs font-semibold text-primary hover:underline">
                {tCommon('seeAll')}
              </button>
            </div>
            <Posts type="profile" userId={ownerId} onContentStateChange={handleCommunityPostsStateChange} />
          </div>
        </TabsContent>

        {/* Videos Tab */}
        <TabsContent value="videos" className="mt-8 rounded-2xl bg-white p-5 dark:bg-card">
          {isOwner ? (
            <StudioContentView
              handle={handle}
              postType="VIDEO"
              tabLabel={tCommon('videos')}
              uploadLabel={tChannels('uploadVideo')}
              defaultPostType="VIDEO"
            />
          ) : isLoading ? (
            <LoadingSkeleton />
          ) : regularVideos.length === 0 ? (
            <EmptyState message={tVideos('noVideosUploadedYet')} />
          ) : (
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {regularVideos.map((video) => (
                <div key={video.id} className="w-full">
                  <VideoCard video={mapChannelVideoToApiVideo(video, effectiveChannel ?? channelProp)} />
                </div>
              ))}
            </div>
          )}
        </TabsContent>

        {/* Shorts Tab */}
        <TabsContent value="shorts" className="mt-8 rounded-2xl bg-white p-5 dark:bg-card">
          {isOwner ? (
            <StudioContentView
              handle={handle}
              postType="SHORT"
              tabLabel={tVideos('shorts')}
              uploadLabel={tChannels('uploadShort')}
              defaultPostType="SHORT"
              uploadDisabled={!featureFlags.SHORT_VIDEOS_ENABLED}
            />
          ) : isLoading ? (
            <ShortsLoadingSkeleton />
          ) : shorts.length === 0 ? (
            <AmanahEmptyState message={tVideos('noShortsUploadedYet')} />
          ) : (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
              {shorts.map((short) => (
                <div key={short.id} className="w-full">
                  <VideoCard
                    video={mapChannelVideoToApiVideo(short, effectiveChannel ?? channelProp)}
                    variant="shorts"
                  />
                </div>
              ))}
            </div>
          )}
        </TabsContent>

        {/* Post Tab */}
        <TabsContent value="post" className="mt-8 rounded-2xl bg-white p-5 dark:bg-card">
          {isOwner ? (
            <StudioContentView
              handle={handle}
              postType="POST"
              tabLabel={tCommon('posts')}
              uploadLabel={tPages('createPost')}
              defaultPostType="POST"
              contentColumnLabel={tChannels('columnContent')}
            />
          ) : (
            <Posts type="profile" userId={ownerId} />
          )}
        </TabsContent>

        {/* Channel Studio Tab */}
        {isOwner && (
          <TabsContent value="studio" className="mt-8 rounded-2xl bg-white p-6 dark:bg-card">
            <div className="w-full space-y-8">
              <div>
                <h2 className="text-xl font-bold text-foreground">{tChannels('channelStudioTitle')}</h2>
                <p className="mt-1 text-sm text-muted-foreground">{tChannels('channelStudioDescription')}</p>
              </div>

              {studioError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600 dark:border-red-900/30 dark:bg-red-950/20 dark:text-red-400">
                  {studioError}
                </div>
              )}

              {/* Banner */}
              <div className="space-y-2">
                <label className="text-sm font-semibold text-foreground">{tChannels('channelBanner')}</label>
                <div
                  className="group relative h-40 w-full cursor-pointer overflow-hidden rounded-xl border border-border bg-gradient-to-br from-primary/20 to-primary/10"
                  onClick={() => !studioSaving && studioBannerRef.current?.click()}>
                  {studioBanner ? (
                    <img
                      src={studioBanner}
                      alt={tChannels('channelBanner')}
                      className="h-full w-full object-cover object-top"
                    />
                  ) : (
                    <div className="h-full w-full bg-gradient-to-br from-primary/20 to-primary/10" />
                  )}
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 rounded-xl bg-black/40 transition-colors group-hover:bg-black/50">
                    {studioSaving ? (
                      <div className="h-6 w-6 animate-spin rounded-full border-2 border-white border-t-transparent" />
                    ) : (
                      <>
                        <Camera className="h-6 w-6 text-white" />
                        <span className="text-xs font-semibold text-white">{tChannels('changeBanner')}</span>
                      </>
                    )}
                  </div>
                  <input
                    ref={studioBannerRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={handleStudioBannerChange}
                    disabled={studioSaving}
                  />
                </div>
                <p className="text-xs text-muted-foreground">{tChannels('bannerRecommended')}</p>
              </div>

              {/* Avatar */}
              <div className="space-y-2">
                <label className="text-sm font-semibold text-foreground">{tChannels('channelPicture')}</label>
                <div className="flex items-center gap-4">
                  <div
                    className="group relative h-20 w-20 flex-shrink-0 cursor-pointer overflow-hidden rounded-full border border-border bg-muted"
                    onClick={() => !studioSaving && studioAvatarRef.current?.click()}>
                    {studioAvatar ? (
                      <img src={studioAvatar} alt={tChannels('channelPicture')} className="h-full w-full object-cover" />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-2xl font-bold text-primary">
                        {studioName.charAt(0).toUpperCase() || '?'}
                      </div>
                    )}
                    <div className="absolute inset-0 flex items-center justify-center rounded-full bg-black/40 opacity-0 transition-opacity group-hover:opacity-100">
                      {studioSaving ? (
                        <div className="h-5 w-5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                      ) : (
                        <Camera className="h-5 w-5 text-white" />
                      )}
                    </div>
                    <input
                      ref={studioAvatarRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={handleStudioAvatarChange}
                      disabled={studioSaving}
                    />
                  </div>
                  <div className="text-sm text-muted-foreground">
                    <p className="font-medium text-foreground">{tChannels('profilePicture')}</p>
                    <p>{tChannels('clickToUploadPicture')}</p>
                    <p>{tChannels('avatarRecommended')}</p>
                  </div>
                </div>
              </div>

              {/* Name & Description form */}
              <form onSubmit={handleStudioSave} className="space-y-5">
                <div>
                  <label className="mb-1.5 block text-sm font-semibold text-foreground">{tChannels('channelName')}</label>
                  <input
                    type="text"
                    value={studioName}
                    onChange={(e) => setStudioName(e.target.value)}
                    maxLength={100}
                    required
                    disabled={studioSaving}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2.5 text-sm placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:opacity-60"
                    placeholder={tChannels('channelNamePlaceholder')}
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-semibold text-foreground">{tCommon('description')}</label>
                  <textarea
                    value={studioAbout}
                    onChange={(e) => setStudioAbout(e.target.value)}
                    maxLength={1000}
                    disabled={studioSaving}
                    rows={4}
                    className={cn(
                      'w-full resize-none rounded-lg border bg-background px-3 py-2.5 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 disabled:opacity-60',
                      studioAbout.length > 1000
                        ? 'border-red-500 focus:border-red-500 focus:ring-red-500/20'
                        : studioAbout.length === 1000
                        ? 'border-amber-500/80 focus:border-amber-500 focus:ring-amber-500/20'
                        : 'border-border focus:border-primary focus:ring-primary/20',
                    )}
                    placeholder={tChannels('channelAboutPlaceholder')}
                  />
                  <div className="mt-1 flex items-center justify-between text-xs">
                    <div>
                      {studioAbout.length > 1000 ? (
                        <p className="font-medium text-red-500">{tChannels('descriptionMaxExceeded')}</p>
                      ) : studioAbout.length === 1000 ? (
                        <p className="font-medium text-amber-500">{tChannels('descriptionMaxReached')}</p>
                      ) : null}
                    </div>
                    <p
                      className={cn(
                        'text-muted-foreground',
                        studioAbout.length > 1000 && 'font-semibold text-red-500',
                        studioAbout.length === 1000 && 'font-semibold text-amber-500',
                        studioAbout.length >= 900 && studioAbout.length < 1000 && 'text-amber-600 dark:text-amber-400',
                      )}>
                      {studioAbout.length}/1000
                    </p>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={studioSaving || !studioName.trim() || studioAbout.length > 1000}
                  className="flex items-center gap-2 rounded-lg bg-primary px-6 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-primary/90 disabled:opacity-50">
                  {studioSaving ? (
                    <>
                      <div className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                      {tSettings('saving')}
                    </>
                  ) : (
                    tSettings('saveChanges')
                  )}
                </button>
              </form>
            </div>
          </TabsContent>
        )}

        {/* Playlists Tab */}
        <TabsContent value="playlists" className="mt-8 rounded-2xl bg-white p-5 dark:bg-card">
          <div className="mb-6 flex items-center justify-between">
            <h2 className="text-xl font-bold text-foreground">{tVideos('playlists')}</h2>
            {isOwner && (
              <button
                onClick={() => {
                  setCreateThumbnail(null);
                  setPlaylistError('');
                  setCreatePlaylistOpen(true);
                }}
                className="flex items-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-primary/90">
                <Plus className="h-4 w-4" />
                {tChannels('createPlaylist')}
              </button>
            )}
          </div>

          {playlistsLoading ? (
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3].map((i) => (
                <div key={i} className="flex flex-col gap-2">
                  <div className="aspect-video animate-pulse rounded-xl bg-muted" />
                  <div className="h-4 w-3/4 animate-pulse rounded bg-muted" />
                </div>
              ))}
            </div>
          ) : playlists.length === 0 ? (
            <AmanahEmptyState message={tVideos('noPlaylistsYet')} />
          ) : (
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {playlists.map((pl) => {
                const thumbUrl = pl.thumbnail?.startsWith('uploads/') ? `/${pl.thumbnail}` : getMediaUrl(pl.thumbnail);
                return (
                  <AmanahPlaylistCard
                    key={pl.id}
                    title={pl.title}
                    thumbnail={thumbUrl || ''}
                    videoCount={pl.videoCount}
                    visibility={pl.visibility}
                    description={pl.description || undefined}
                    action={
                      isOwner ? (
                        <button
                          onClick={(e) => handleDeletePlaylist(e, pl.id)}
                          className="flex h-7 w-7 items-center justify-center rounded-full bg-red-500 text-white shadow-sm transition hover:bg-red-600 active:scale-95"
                          title={tChannels('deletePlaylist')}>
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      ) : undefined
                    }
                    onClick={() => {
                      if (pl.firstVideoId) {
                        router.push(`/videos/${pl.firstVideoId}?playlistId=${pl.id}`);
                      } else {
                        alert({
                          title: tChannels('playlistEmptyTitle'),
                          message: tChannels('playlistEmptyMessage'),
                        });
                      }
                    }}
                  />
                );
              })}
            </div>
          )}

          {/* Create Playlist Dialog */}
          {createPlaylistOpen && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
              <div
                className="absolute inset-0 bg-black/55 backdrop-blur-sm"
                onClick={() => setCreatePlaylistOpen(false)}
              />
              <div className="relative max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl border border-border/80 bg-card p-6 shadow-2xl transition-all">
                <div className="mb-4 flex items-center justify-between border-b border-border/50 pb-3">
                  <h3 className="text-base font-bold text-foreground">{tVideos('createNewPlaylist')}</h3>
                  <button
                    onClick={() => setCreatePlaylistOpen(false)}
                    className="flex h-8 w-8 items-center justify-center rounded-full transition hover:bg-accent/80 active:scale-95">
                    <X className="h-5 w-5 text-muted-foreground" />
                  </button>
                </div>

                {playlistError && (
                  <div className="mb-4 rounded-lg border border-red-500/20 bg-red-500/10 p-3 text-xs font-semibold text-red-500">
                    {playlistError}
                  </div>
                )}

                <form onSubmit={handleCreatePlaylistSubmit} className="space-y-4">
                  <div>
                    <label htmlFor="playlist-thumbnail" className="mb-1 block text-xs font-semibold text-muted-foreground">
                      {tChannels('playlistThumbnailOptional')}
                    </label>
                    <input id="playlist-thumbnail" type="file" accept="image/jpeg,image/png,image/webp"
                      disabled={isCreatingPlaylist}
                      onChange={(e) => setCreateThumbnail(e.target.files?.[0] ?? null)}
                      className="w-full rounded-lg border border-border bg-background p-2 text-sm"
                      aria-describedby="playlist-thumbnail-help" />
                    <p id="playlist-thumbnail-help" className="mt-1 text-xs text-muted-foreground">
                      {tChannels('playlistThumbnailHelp')}
                    </p>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-muted-foreground">{tCommon('name')}</label>
                    <input
                      type="text"
                      placeholder={tVideos('playlistTitlePlaceholder')}
                      value={createTitle}
                      onChange={(e) => setCreateTitle(e.target.value)}
                      maxLength={50}
                      required
                      disabled={isCreatingPlaylist}
                      className="w-full rounded-lg border border-border bg-background px-3 py-2.5 text-sm placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-muted-foreground">
                      {tVideos('descriptionOptional')}
                    </label>
                    <textarea
                      placeholder={tVideos('playlistDescriptionPlaceholder')}
                      value={createDescription}
                      onChange={(e) => setCreateDescription(e.target.value)}
                      maxLength={200}
                      disabled={isCreatingPlaylist}
                      className="h-20 w-full resize-none rounded-lg border border-border bg-background px-3 py-2.5 text-sm placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-muted-foreground">
                      {tVideos('privacy')}
                    </label>
                    <AmanahSelect
                      value={createVisibility}
                      onChange={(e) => setCreateVisibility(e.target.value as any)}
                      disabled={isCreatingPlaylist}
                      className="min-h-0 rounded-lg py-2.5 ps-3">
                      <option value="PUBLIC">{tVideos('visibilityPublic')}</option>
                      <option value="PRIVATE">{tVideos('visibilityPrivate')}</option>
                      <option value="UNLISTED">{tVideos('visibilityUnlisted')}</option>
                    </AmanahSelect>
                  </div>

                  <div className="flex gap-3 pt-2">
                    <button
                      type="submit"
                      disabled={isCreatingPlaylist || !createTitle.trim()}
                      className="flex flex-1 items-center justify-center gap-1 rounded-lg bg-primary py-2.5 text-sm font-semibold text-primary-foreground transition hover:bg-primary/95 disabled:opacity-50">
                      {isCreatingPlaylist ? <Loader2 className="h-4 w-4 animate-spin" /> : tCommon('create')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setCreatePlaylistOpen(false)}
                      disabled={isCreatingPlaylist}
                      className="rounded-lg border border-border px-5 py-2.5 text-sm font-medium transition hover:bg-accent">
                      {tCommon('cancel')}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </TabsContent>

        {/* Live Tab */}
        <TabsContent value="live" className="mt-8 rounded-2xl bg-white p-5 dark:bg-card">
          {isOwner ? (
            <div className="space-y-6">
              {/* Header */}
              <div className="flex items-start justify-between">
                <div>
                  <h1 className="text-2xl font-bold text-foreground">{tChannels('liveStreamingTitle')}</h1>
                  <p className="mt-1 text-sm text-muted-foreground">{tChannels('liveStreamingDescription')}</p>
                </div>
                {featureFlags.LIVE_STREAMING_ENABLED && (
                  <button
                    onClick={() => setGoLiveOpen(true)}
                    className="flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2.5 text-sm font-medium text-white shadow-sm shadow-red-600/20 transition-all hover:bg-red-700 hover:shadow-red-700/25">
                    <Radio className="h-4 w-4" />
                    Go Live
                  </button>
                )}
              </div>

              {/* Current live stream (if active) */}
              {liveStreamData?.isLive && liveStreamData.stream && (
                <div className="rounded-xl border-2 border-red-200 bg-red-50/50 p-4 dark:border-red-900/30 dark:bg-red-950/10">
                  <div className="mb-3 flex items-center gap-2">
                    <span className="flex items-center gap-1.5 rounded-md bg-red-600 px-2.5 py-1 text-[11px] font-bold text-white">
                      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" />
                      {tChannels('liveNow')}
                    </span>
                    <span className="text-sm font-semibold text-foreground">{liveStreamData.stream.title}</span>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {tChannels('viewersWatching', { count: liveStreamData.stream.viewerCount })}
                  </p>
                </div>
              )}

              {/* Past live content */}
              <div className="space-y-4 border-t border-border/50 pt-6">
                <h2 className="text-lg font-bold text-foreground">{tChannels('pastStreams')}</h2>
                <StudioContentView
                  handle={handle}
                  postType="LIVE"
                  tabLabel={tChannels('pastStreams')}
                  uploadLabel={tChannels('goLive')}
                  defaultPostType="LIVE"
                  hideHeader={true}
                  onUpload={() => setGoLiveOpen(true)}
                  uploadDisabled={!featureFlags.LIVE_STREAMING_ENABLED}
                />
              </div>

              {/* GoLive Modal */}
              <GoLiveModal
                isOpen={goLiveOpen}
                onClose={() => setGoLiveOpen(false)}
                channelHandle={handle}
                onStreamStarted={() => {
                  checkLiveStatus();
                }}
                onStreamEnded={() => {
                  setLiveStreamData(null);
                }}
              />
            </div>
          ) : liveCheckLoading ? (
            <LoadingSkeleton />
          ) : liveStreamData?.isLive && liveStreamData.stream ? (
            <LivePlayer
              playbackUrl={liveStreamData.stream.playbackUrl}
              webrtcPlaybackUrl={liveStreamData.stream.webrtcPlaybackUrl}
              title={liveStreamData.stream.title}
              channelName={liveStreamData.channel?.name}
              channelAvatar={liveStreamData.channel?.avatar}
              viewerCount={liveStreamData.stream.viewerCount}
              startedAt={liveStreamData.stream.startedAt}
              onStreamEnd={() => setLiveStreamData(null)}
            />
          ) : lives.length === 0 ? (
            <EmptyState message={tVideos('noLiveStreamsYet')} />
          ) : (
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {lives.map((video) => (
                <div key={video.id} className="w-full">
                  <VideoCard video={mapChannelVideoToApiVideo(video, effectiveChannel ?? channelProp)} />
                </div>
              ))}
            </div>
          )}
        </TabsContent>

        {/* Podcasts Tab */}
        <TabsContent value="podcasts" className="mt-8 rounded-2xl bg-white p-5 dark:bg-card">
          {isOwner ? (
            <StudioContentView
              handle={handle}
              postType="PODCAST"
              tabLabel={tVideos('podcasts')}
              uploadLabel={tChannels('uploadPodcast')}
              defaultPostType="PODCAST"
            />
          ) : isLoading ? (
            <LoadingSkeleton />
          ) : podcasts.length === 0 ? (
            <EmptyState message={tVideos('noPodcastsUploadedYet')} />
          ) : (
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {podcasts.map((video) => (
                <div key={video.id} className="w-full">
                  <VideoCard video={mapChannelVideoToApiVideo(video, effectiveChannel ?? channelProp)} />
                </div>
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
};
