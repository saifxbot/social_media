'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { Play, SkipForward, Volume2 } from 'lucide-react';
import { AmanahIcon, AmanahTypography, AmanahMediaTile } from '@/components/shared/amanah';
import { ApiVideo } from '../types';
import { VideoHeroSkeleton } from '@/components/shared/loading/VideosPageSkeleton';
import { LoadingSkeleton } from '@/components/shared/loading/LoadingSkeleton';

interface HeroFeaturedVideoProps {
  video?: ApiVideo | null;
  loading?: boolean;
}

function formatDuration(seconds: number) {
  const total = Math.floor(seconds);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const remainder = String(total % 60).padStart(2, '0');
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, '0')}:${remainder}` : `${minutes}:${remainder}`;
}

export function HeroFeaturedVideo({ video, loading = false }: HeroFeaturedVideoProps) {
  const router = useRouter();

  if (loading) {
    return (
      <LoadingSkeleton>
        <VideoHeroSkeleton />
      </LoadingSkeleton>
    );
  }
  if (!video) return null;

  const title = video.title;
  const thumbnail = video.thumbnail || undefined;
  const duration =
    typeof video.duration === 'number' && Number.isFinite(video.duration) && video.duration > 0
      ? formatDuration(video.duration)
      : null;

  const handleClick = () => {
    router.push(`/videos/${video.id}`);
  };

  return (
    <AmanahMediaTile
      src={thumbnail}
      alt={title}
      type="video"
      aspectRatio="21/9"
      onOpen={handleClick}
      showTypeBadge={false}
      policy={video ?? undefined}
      className="group relative max-h-[420px] min-h-[260px] w-full cursor-pointer overflow-hidden rounded-3xl bg-[var(--amanah-surface-raised)] shadow-[var(--amanah-shadow-2)] transition-all duration-300 hover:shadow-lg"
      mediaClassName="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105">
      {/* Scrim Overlay */}
      <span className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-black/10" />

      {/* Center Big Play Button */}
      <span className="pointer-events-none absolute inset-0 flex items-center justify-center">
        <span className="flex h-16 w-16 items-center justify-center rounded-full bg-white/25 backdrop-blur-md transition-all duration-300 group-hover:scale-110 group-hover:bg-white/40">
          <AmanahIcon size={24} className="text-white">
            <Play className="translate-x-0.5 fill-white text-white" />
          </AmanahIcon>
        </span>
      </span>

      {/* Bottom Left Content Title */}
      <span className="pointer-events-none absolute bottom-12 left-6 right-6 max-w-2xl">
        <AmanahTypography
          variant="heading"
          className="text-xl font-bold leading-tight text-white drop-shadow-md sm:text-2xl">
          {title}
        </AmanahTypography>
      </span>

      {/* Bottom Timeline & Video Controls */}
      <span className="backdrop-blur-xs pointer-events-none absolute inset-x-0 bottom-0 bg-black/60 px-6 py-2.5">
        {/* Progress bar */}
        <span className="mb-2 block h-1 w-full overflow-hidden rounded-full bg-white/30">
          <span className="block h-full w-0 rounded-full bg-[var(--amanah-primary)]" />
        </span>

        <span className="flex items-center gap-4 text-xs text-white">
          <AmanahIcon size={16} className="text-white">
            <Play className="fill-white" />
          </AmanahIcon>
          <AmanahIcon size={16} className="text-white">
            <SkipForward className="fill-white" />
          </AmanahIcon>
          <AmanahIcon size={16} className="text-white">
            <Volume2 />
          </AmanahIcon>
          {duration && (
            <AmanahTypography variant="metadata" className="text-[11px] font-medium text-white opacity-90">
              0:00 / {duration}
            </AmanahTypography>
          )}
        </span>
      </span>
    </AmanahMediaTile>
  );
}
