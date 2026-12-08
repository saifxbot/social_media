'use client';

import { cn } from '@/lib/cn';
import { useMemo } from 'react';
import { mergeProps, useFocusRing, usePress } from 'react-aria';
import { GetVisualMedia } from '@/types/definitions';
import { FeedVideoPlayer } from './FeedVideoPlayer';
import { VideoAdGate } from '@/components/ads/VideoAdGate';
import { VideoPolicyGate } from '@/components/videos/VideoPolicyGate';
import { useTranslations } from 'next-intl';
import { type ContentSource } from '@/lib/analytics-events';

export function PostVisualMedia({
  fallbackContentId,
  creatorId,
  visualMedia,
  onClick,
  height,
  colSpan,
  contentSource,
}: {
  fallbackContentId: string;
  creatorId: string;
  visualMedia: GetVisualMedia;
  onClick: () => void;
  height: string;
  colSpan: number;
  contentSource: ContentSource;
}) {
  const t = useTranslations('posts');
  const { type, url, isBlurred, videoId, duration, thumbnail } = visualMedia;
  const { pressProps, isPressed } = usePress({
    onPress: onClick,
  });
  const { focusProps, isFocusVisible } = useFocusRing();
  const style = useMemo(() => ({ height }), [height]);

  if (type === 'VIDEO') {
    return (
      <div className={cn('relative overflow-hidden', colSpan === 1 ? 'col-span-1' : 'col-span-2')} style={style}>
        <VideoPolicyGate
          key={videoId ?? url}
          policy={visualMedia}
          thumbnail={thumbnail}
          className="aspect-auto h-full rounded-none">
          <VideoAdGate contentKey={videoId ?? url} className="h-full w-full" requireUserPlay>
            {({ contentReady, onPlayIntercept, autoPlaySignal }) => (
              <FeedVideoPlayer
                src={url}
                videoId={videoId}
                contentId={videoId ?? fallbackContentId}
                contentSource={contentSource}
                creatorId={creatorId}
                poster={thumbnail}
                durationHint={duration}
                onExpand={onClick}
                playbackEnabled={contentReady}
                onPlayIntercept={onPlayIntercept}
                autoPlaySignal={autoPlaySignal}
              />
            )}
          </VideoAdGate>
        </VideoPolicyGate>
        {isBlurred && (
          <div className="pointer-events-none absolute inset-0 z-40 flex items-center justify-center bg-black/60">
            <div className="max-w-[80%] p-3 text-center text-white">
              <svg
                className="mx-auto mb-1 h-8 w-8"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
                xmlns="http://www.w3.org/2000/svg">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
                />
              </svg>
              <p className="text-sm font-semibold">{t('contentModerated')}</p>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      {...mergeProps(pressProps, focusProps)}
      role="button"
      tabIndex={0}
      className={cn(
        'group relative cursor-pointer overflow-hidden focus:outline-none',
        colSpan === 1 ? 'col-span-1' : 'col-span-2',
        isFocusVisible && 'border-4 border-primary',
      )}
      style={style}>
      <img
        src={url}
        alt=""
        loading="lazy"
        decoding="async"
        className={cn(
          'h-full w-full object-cover transition-transform duration-300 group-hover:scale-105',
          isPressed && 'brightness-75',
        )}
      />
      {isBlurred && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/60">
          <div className="max-w-[80%] p-3 text-center text-white">
            <svg
              className="mx-auto mb-1 h-8 w-8"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              xmlns="http://www.w3.org/2000/svg">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
              />
            </svg>
            <p className="text-sm font-semibold">{t('contentModerated')}</p>
          </div>
        </div>
      )}
    </div>
  );
}
