import React from 'react';
import { cn } from '@/lib/cn';
import { AmanahSkeleton, AmanahTypography } from '../AmanahPrimitives';
import { AmanahCard } from './AmanahCard';
import { AmanahImage } from '../amanah-media/AmanahImage';

export interface AmanahPhotoCardProps extends React.HTMLAttributes<HTMLDivElement> {
  src?: string;
  alt?: string;
  media?: React.ReactNode;
  title?: string;
  caption?: string;
  aspectRatio?: 'square' | 'portrait' | 'wide';
  action?: React.ReactNode;
  loading?: boolean;
}
const ratios = { square: 'aspect-square', portrait: 'aspect-[3/4]', wide: 'aspect-[695/200]' };
export function AmanahPhotoCard({
  src,
  alt = '',
  media,
  title,
  caption,
  aspectRatio = 'wide',
  action,
  loading = false,
  className,
  ...props
}: AmanahPhotoCardProps) {
  let renderedMedia: React.ReactNode = null;
  if (loading) {
    renderedMedia = <AmanahSkeleton className={cn('w-full rounded-none', ratios[aspectRatio])} />;
  } else if (media) {
    renderedMedia = media;
  } else {
    renderedMedia = <AmanahImage src={src} alt={alt} className={cn('w-full object-cover', ratios[aspectRatio])} />;
  }

  return (
    <AmanahCard {...props} variant="outlined" className={cn('relative', className)}>
      {renderedMedia}
      {(title || caption || action) && (
        <div className="flex items-start gap-4 p-4">
          <div className="min-w-0 flex-1">
            {title && <AmanahTypography variant="title">{title}</AmanahTypography>}
            {caption && (
              <AmanahTypography variant="caption" muted className="mt-1">
                {caption}
              </AmanahTypography>
            )}
          </div>
          {action}
        </div>
      )}
    </AmanahCard>
  );
}
