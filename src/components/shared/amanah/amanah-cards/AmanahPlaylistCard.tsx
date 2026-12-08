'use client';

import React from 'react';
import Link from 'next/link';
import { ListVideo, Lock, Globe, EyeOff, MoreHorizontal } from 'lucide-react';
import { cn } from '@/lib/cn';
import { AmanahBadge, AmanahTypography } from '../AmanahPrimitives';
import { AmanahImage } from '../amanah-media/AmanahImage';

export interface AmanahPlaylistCardProps extends React.HTMLAttributes<HTMLDivElement> {
  title: string;
  videoCount: number;
  thumbnail?: string | null;
  visibility?: 'PUBLIC' | 'PRIVATE' | 'UNLISTED' | string;
  href?: string;
  onAction?: (e: React.MouseEvent) => void;
  actionMenu?: React.ReactNode;
  className?: string;
}

export function AmanahPlaylistCard({
  title,
  videoCount,
  thumbnail,
  visibility = 'PUBLIC',
  href,
  onAction,
  actionMenu,
  className,
  ...props
}: AmanahPlaylistCardProps) {
  const content = (
    <div
      {...props}
      className={cn(
        'group flex flex-col overflow-hidden rounded-[var(--amanah-radius-media)] border border-[var(--amanah-border)] bg-[var(--amanah-surface)] text-[var(--amanah-text)] shadow-[var(--amanah-shadow-1)] transition-all duration-200 hover:shadow-[var(--amanah-shadow-2)]',
        className,
      )}>
      {/* Thumbnail + Overlay Container */}
      <div className="relative aspect-video w-full overflow-hidden bg-[var(--amanah-media-placeholder)]">
        <AmanahImage
          src={thumbnail}
          alt={title}
          variant="video"
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
        />

        {/* Right side overlay for playlist count */}
        <div className="backdrop-blur-xs absolute inset-y-0 end-0 flex w-24 flex-col items-center justify-center bg-black/60 text-white">
          <ListVideo className="mb-1 h-5 w-5" />
          <span className="text-xs font-semibold">{videoCount}</span>
          <span className="text-[10px] text-white/80">videos</span>
        </div>
      </div>

      {/* Details Footer */}
      <div className="flex items-start justify-between gap-3 p-4">
        <div className="min-w-0 flex-1">
          <AmanahTypography
            variant="title"
            className="line-clamp-1 font-medium transition-colors group-hover:text-[var(--amanah-primary)]">
            {title}
          </AmanahTypography>
          <div className="mt-1.5 flex items-center gap-2">
            <AmanahBadge variant="neutral" className="flex items-center gap-1 px-2 py-0.5 text-[10px] font-normal">
              {visibility === 'PRIVATE' ? (
                <>
                  <Lock className="h-3 w-3" /> Private
                </>
              ) : visibility === 'UNLISTED' ? (
                <>
                  <EyeOff className="h-3 w-3" /> Unlisted
                </>
              ) : (
                <>
                  <Globe className="h-3 w-3" /> Public
                </>
              )}
            </AmanahBadge>
            <span className="text-[11px] text-[var(--amanah-text-muted)]">
              {videoCount} {videoCount === 1 ? 'video' : 'videos'}
            </span>
          </div>
        </div>

        {actionMenu ? (
          <div
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}>
            {actionMenu}
          </div>
        ) : onAction ? (
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onAction(e);
            }}
            className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--amanah-text-muted)] transition-colors hover:bg-[var(--amanah-surface-raised)] hover:text-[var(--amanah-text)]">
            <MoreHorizontal className="h-4 w-4" />
          </button>
        ) : null}
      </div>
    </div>
  );

  if (href) {
    return (
      <Link href={href} className="block w-full">
        {content}
      </Link>
    );
  }

  return content;
}
