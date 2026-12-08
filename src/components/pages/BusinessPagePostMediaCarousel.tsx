'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import useEmblaCarousel from 'embla-carousel-react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useVisualMediaModal } from '@/hooks/useVisualMediaModal';
import type { GetVisualMedia } from '@/types/definitions';
import { VisualMediaType } from '@prisma/client';
import { AmanahImage } from '@/components/shared/amanah';
import { useTranslations } from 'next-intl';
import { VideoPolicyGate } from '@/components/videos/VideoPolicyGate';
import type { VideoPolicy } from '@/lib/moderation/videoPolicy';
import { useQualifiedViewTracking } from '@/hooks/useQualifiedViewTracking';
import { CONTENT_SOURCE } from '@/lib/analytics-events';

/** Videos carry the admin-set age restriction / sensitive policy (see businessPagePosts.ts). */
type MediaItem = { type: string; url: string; videoId?: number | null } & Partial<VideoPolicy>;

const SLIDE_HEIGHT = 520;

function toVisualMedia(media: MediaItem[]): GetVisualMedia[] {
  return media.map((item) => ({
    ...item,
    type: item.type as VisualMediaType,
  }));
}

function SingleMediaSlide({
  item,
  onOpen,
  imageAlt,
  contentId,
  userId,
  creatorId,
}: {
  item: MediaItem;
  onOpen?: () => void;
  imageAlt: string;
  contentId: string;
  userId?: string | null;
  creatorId?: string | null;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  useQualifiedViewTracking({
    videoRef,
    contentId: item.type === 'VIDEO' ? contentId : undefined,
    videoId: item.type === 'VIDEO' ? item.videoId : undefined,
    userId,
    creatorId,
    contentSource: CONTENT_SOURCE.BUSINESS_PAGE,
  });
  if (item.type === 'VIDEO') {
    return (
      <VideoPolicyGate policy={item} className="aspect-auto h-full rounded-none">
        <video ref={videoRef} src={item.url} controls playsInline className="h-full w-full bg-black object-contain" />
      </VideoPolicyGate>
    );
  }

  if (onOpen) {
    return (
      <button type="button" onClick={onOpen} className="block h-full w-full">
        <AmanahImage src={item.url} alt={imageAlt} variant="media" className="h-full w-full object-cover" />
      </button>
    );
  }

  return <AmanahImage src={item.url} alt={imageAlt} variant="media" className="h-full w-full object-cover" />;
}

export function BusinessPagePostMediaCarousel({
  media,
  postTitle,
  postId,
  userId,
  creatorId,
}: {
  media: MediaItem[];
  postTitle?: string;
  postId: number;
  userId?: string | null;
  creatorId?: string | null;
}) {
  const t = useTranslations('pages');
  const [emblaRef, emblaApi] = useEmblaCarousel({ axis: 'x', align: 'start', loop: false });
  const [current, setCurrent] = useState(0);
  const [canScrollPrev, setCanScrollPrev] = useState(false);
  const [canScrollNext, setCanScrollNext] = useState(false);
  const { showVisualMediaModal } = useVisualMediaModal();
  const imageAlt = t('postImageAlt');

  const openModal = useCallback(
    (index: number) => {
      showVisualMediaModal({
        visualMedia: toVisualMedia(media),
        initialSlide: index,
        postId,
        videoTitle: postTitle,
      });
    },
    [media, postId, postTitle, showVisualMediaModal],
  );

  useEffect(() => {
    if (!emblaApi) return;

    const onSelect = () => {
      setCurrent(emblaApi.selectedScrollSnap());
      setCanScrollPrev(emblaApi.canScrollPrev());
      setCanScrollNext(emblaApi.canScrollNext());
    };

    onSelect();
    emblaApi.on('select', onSelect);
    emblaApi.on('reInit', onSelect);

    return () => {
      emblaApi.off('select', onSelect);
      emblaApi.off('reInit', onSelect);
    };
  }, [emblaApi]);

  if (media.length === 0) return null;

  if (media.length === 1) {
    return (
      <div className="border-y border-border/30">
        <div style={{ height: SLIDE_HEIGHT }}>
          <SingleMediaSlide
            item={media[0]}
            onOpen={() => openModal(0)}
            imageAlt={imageAlt}
            contentId={`post:${postId}:media:0`}
            userId={userId}
            creatorId={creatorId}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="relative border-y border-border/30">
      <div ref={emblaRef} className="overflow-hidden" style={{ height: SLIDE_HEIGHT }}>
        <div className="flex h-full">
          {media.map((item, index) => (
            <div key={item.url} className="min-w-0 shrink-0 grow-0 basis-full" style={{ height: SLIDE_HEIGHT }}>
              <SingleMediaSlide
                item={item}
                onOpen={item.type === 'PHOTO' ? () => openModal(index) : undefined}
                imageAlt={imageAlt}
                contentId={`post:${postId}:media:${index}`}
                userId={userId}
                creatorId={creatorId}
              />
            </div>
          ))}
        </div>
      </div>

      <div className="pointer-events-none absolute bottom-3 left-1/2 z-10 flex -translate-x-1/2 flex-col items-center gap-2">
        <div className="flex gap-1.5">
          {media.map((item, index) => (
            <span
              key={item.url}
              className={cn(
                'h-2 w-2 rounded-full transition',
                index === current ? 'scale-110 bg-primary' : 'bg-white/50',
              )}
            />
          ))}
        </div>
        <span className="rounded-full bg-black/60 px-3 py-1 text-xs font-medium text-white">
          {current + 1} / {media.length}
        </span>
      </div>

      {canScrollPrev && (
        <button
          type="button"
          aria-label={t('previousImage')}
          onClick={() => emblaApi?.scrollPrev()}
          className="absolute left-2 top-1/2 z-10 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-black/50 text-white hover:bg-black/70">
          <ChevronLeft className="h-5 w-5" />
        </button>
      )}
      {canScrollNext && (
        <button
          type="button"
          aria-label={t('nextImage')}
          onClick={() => emblaApi?.scrollNext()}
          className="absolute right-2 top-1/2 z-10 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-black/50 text-white hover:bg-black/70">
          <ChevronRight className="h-5 w-5" />
        </button>
      )}
    </div>
  );
}
