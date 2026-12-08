'use client';

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
  type SyntheticEvent,
} from 'react';
import { useRouter } from 'next/navigation';
import { ImageOff } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { GetPost } from '@/types/definitions';
import { cn } from '@/lib/cn';
import useOnScreen from '@/hooks/useOnScreen';
import { eventTracker } from '@/lib/event-tracker';
import { VideoCardMenu } from '@/components/videos/VideoCardMenu';
import { VideoPolicyThumbnailOverlay } from '@/components/videos/VideoPolicyThumbnailOverlay';

function getPreviewUrl(url: string) {
  return url.includes('_720p') ? url.replace('_720p', '_480p') : url;
}

function formatViews(count: number): string {
  if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(1)}M views`;
  if (count >= 1_000) return `${(count / 1_000).toFixed(1)}K views`;
  return `${count} views`;
}

function formatDuration(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  if (h > 0) return `${h}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

const THUMBNAIL_ASPECT_RATIO = { aspectRatio: '16/9' };

function onKeyDownForOpen(onOpen: () => void) {
  return (e: { key: string }) => {
    if (e.key === 'Enter') onOpen();
  };
}

function onMetadataHandler(setDuration: Dispatch<SetStateAction<number | null>>) {
  return (e: SyntheticEvent<HTMLVideoElement>) => {
    const d = e.currentTarget.duration;
    if (Number.isFinite(d) && d > 0) setDuration(Math.round(d));
  };
}

interface VideoCardProps {
  post: GetPost;
  routePath?: string;
}

export function VideoCard({ post, routePath = '/videos' }: VideoCardProps) {
  const router = useRouter();
  const [hidden, setHidden] = useState(false);
  const [duration, setDuration] = useState<number | null>(
    (post.visualMedia[0]?.duration as number | undefined) ?? null,
  );

  const cardRef = useRef<HTMLDivElement>(null);
  const isOnScreen = useOnScreen(cardRef, '0px');
  const hasTrackedImpression = useRef(false);
  const firstMedia = post.visualMedia[0];
  const isVideo = firstMedia?.type === 'VIDEO';
  const title = post.content || post.description || `Post ${post.id}`;
  const views = firstMedia?.views;
  const timeAgo = formatDistanceToNow(new Date(post.createdAt), { addSuffix: true });
  const avatarInitial = (post.user.name?.[0] ?? post.user.username?.[0] ?? '?').toUpperCase();

  const onOpen = useCallback(() => {
    const currentPath = typeof window !== 'undefined' ? window.location.pathname : routePath || '/videos';
    const params = new URLSearchParams();
    params.set('post', String(post.id));
    if (post.postType === 'SHORT') params.set('player', 'shorts');
    router.push(`${currentPath}?${params.toString()}`, { scroll: false });
  }, [router, routePath, post.id, post.postType]);

  useEffect(() => {
    if (isOnScreen && !hasTrackedImpression.current) {
      hasTrackedImpression.current = true;
      eventTracker.incrementContentSeen();
    }
  }, [isOnScreen]);

  const shareUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}${routePath}?post=${post.id}`
      : `${routePath}?post=${post.id}`;

  const onMetadata = onMetadataHandler(setDuration);
  const onKeyDown = onKeyDownForOpen(onOpen);
  const onNotInterested = useCallback(() => setHidden(true), []);

  if (hidden) return null;

  return (
    <div ref={cardRef} className="flex w-full flex-col gap-3">
      {/* Thumbnail */}
      <div
        className="group/card relative w-full cursor-pointer overflow-hidden rounded-2xl bg-muted"
        style={THUMBNAIL_ASPECT_RATIO}
        onClick={onOpen}
        role="button"
        tabIndex={0}
        aria-label={title}
        onKeyDown={onKeyDown}>
        {firstMedia ? (
          isVideo ? (
            <video
              src={getPreviewUrl(firstMedia.url)}
              muted
              playsInline
              preload="metadata"
              onLoadedMetadata={onMetadata}
              className="h-full w-full object-cover transition-transform duration-300 group-hover/card:scale-[1.03]"
            />
          ) : (
            <img
              src={firstMedia.url}
              alt=""
              className="h-full w-full object-cover transition-transform duration-300 group-hover/card:scale-[1.03]"
            />
          )
        ) : (
          <div className="flex h-full w-full items-center justify-center text-muted-foreground">
            <ImageOff className="h-10 w-10" />
          </div>
        )}
        {isVideo && <VideoPolicyThumbnailOverlay policy={firstMedia} />}

        <div className="pointer-events-none absolute inset-0 bg-black/10 transition-colors group-hover/card:bg-black/20" />

        {/* Duration badge */}
        {isVideo && duration != null && (
          <div className="absolute bottom-2 left-2 rounded bg-black/70 px-1.5 py-0.5 text-[11px] font-semibold leading-tight text-white">
            {formatDuration(duration)}
          </div>
        )}
      </div>

      {/* Info row: avatar | title+meta | three-dots */}
      <div className="flex items-start gap-3 px-1 pb-1">
        <div
          className="mt-0.5 shrink-0 cursor-pointer"
          onClick={onOpen}
          role="button"
          tabIndex={0}
          aria-label={`Open ${title}`}
          onKeyDown={onKeyDown}>
          {post.user.profilePhoto ? (
            <img src={post.user.profilePhoto} alt={post.user.name} className="h-9 w-9 rounded-full object-cover" />
          ) : (
            <div
              className={cn(
                'flex h-9 w-9 items-center justify-center rounded-full bg-primary/10 text-sm font-semibold text-primary',
              )}>
              {avatarInitial}
            </div>
          )}
        </div>

        <div
          className="min-w-0 flex-1 cursor-pointer"
          onClick={onOpen}
          role="button"
          tabIndex={0}
          aria-label={`Open ${title}`}
          onKeyDown={onKeyDown}>
          <p className="line-clamp-2 text-sm font-semibold leading-snug text-foreground">{title}</p>
          <p className="mt-1 truncate text-xs text-muted-foreground">{post.user.name}</p>
          <p className="truncate text-xs text-muted-foreground">
            {isVideo && views !== undefined ? `${formatViews(views)} · ${timeAgo}` : timeAgo}
          </p>
        </div>

        <div className="shrink-0">
          <VideoCardMenu
            shareUrl={shareUrl}
            title={title}
            reportTargetType="POST"
            reportTargetId={post.id}
            onNotInterested={onNotInterested}
          />
        </div>
      </div>
    </div>
  );
}
