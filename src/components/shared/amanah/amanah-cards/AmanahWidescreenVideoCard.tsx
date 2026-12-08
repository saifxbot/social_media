'use client';

import React from 'react';
import { Play } from 'lucide-react';
import { cn } from '@/lib/cn';
import { AmanahIcon, AmanahTypography } from '../AmanahPrimitives';
import { AmanahMediaTile } from './AmanahMediaTile';
import type { VideoPolicy } from '@/lib/moderation/videoPolicy';

export interface AmanahWidescreenVideoCardProps extends React.HTMLAttributes<HTMLDivElement> {
  thumbnail: string;
  title: string;
  date?: string;
  onClick?: () => void;
  className?: string;
  /** Admin-set age restriction / sensitive flags: blurs and labels the thumbnail. */
  policy?: Partial<VideoPolicy>;
}

export function AmanahWidescreenVideoCard({
  thumbnail,
  title,
  date = 'Nov 28, 2025',
  onClick,
  className,
  policy,
  ...props
}: AmanahWidescreenVideoCardProps) {
  return (
    <div {...props} onClick={onClick} className={cn('group flex w-full cursor-pointer flex-col gap-3', className)}>
      <AmanahMediaTile
        src={thumbnail}
        alt={title}
        type="video"
        aspectRatio="16/9"
        onOpen={onClick}
        showTypeBadge={false}
        policy={policy}
        className="rounded-2xl overflow-hidden shadow-[var(--amanah-shadow-1)] transition-transform duration-500 group-hover:scale-[1.02]"
        mediaClassName="h-full w-full object-cover">
        {/* Scrim Overlay */}
        <span className="pointer-events-none absolute inset-0 bg-black/20 transition-opacity duration-300 group-hover:bg-black/35" />

        {/* Center Play Button Overlay */}
        <span className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-white/30 shadow-[var(--amanah-shadow-1)] backdrop-blur-md transition-all duration-300 group-hover:scale-110 group-hover:bg-white/50">
            <AmanahIcon size={20} className="text-white">
              <Play className="translate-x-0.5 fill-white text-white" />
            </AmanahIcon>
          </span>
        </span>
      </AmanahMediaTile>

      <div className="flex flex-col gap-1 px-0.5">
        <AmanahTypography variant="title" className="line-clamp-2 text-sm font-medium leading-snug">
          {title}
        </AmanahTypography>

        {date && (
          <AmanahTypography variant="metadata" muted className="text-xs">
            | {date} |
          </AmanahTypography>
        )}
      </div>
    </div>
  );
}
