import React from 'react';
import { Play } from 'lucide-react';
import { cn } from '@/lib/cn';
import { AmanahIcon, AmanahSkeleton } from '../AmanahPrimitives';
import { AmanahCard } from './AmanahCard';
import { AmanahImage } from '../amanah-media/AmanahImage';

export interface AmanahGalleryItem {
  id: string | number;
  src: string;
  alt: string;
  type?: 'image' | 'video';
}
export interface AmanahGalleryCardProps extends React.HTMLAttributes<HTMLDivElement> {
  items: AmanahGalleryItem[];
  media?: React.ReactNode;
  loading?: boolean;
  onItemClick?: (item: AmanahGalleryItem, index: number) => void;
}
function layoutClass(count: number, index: number) {
  if (count === 1) return 'col-span-2 row-span-2';
  if (count === 2) return 'row-span-2';
  if (count === 3 && index === 0) return 'row-span-2';
  return '';
}
export function AmanahGalleryCard({
  items,
  media,
  loading = false,
  onItemClick,
  className,
  ...props
}: AmanahGalleryCardProps) {
  const visible = items.slice(0, 4);
  const overflow = Math.max(0, items.length - visible.length);
  return (
    <AmanahCard
      {...props}
      variant="outlined"
      className={cn(
        'grid aspect-[743/354] grid-cols-2 grid-rows-2 gap-1 bg-[var(--amanah-media-placeholder)] p-1',
        className,
      )}>
      {media ? (
        <div className="col-span-2 row-span-2 min-h-0 overflow-hidden rounded-xl">{media}</div>
      ) : loading ? (
        ['top-start', 'top-end', 'bottom-start', 'bottom-end'].map((skeletonId) => (
          <AmanahSkeleton key={skeletonId} className="h-full w-full rounded-xl" />
        ))
      ) : (
        visible.map((item, index) => (
          <button
            key={item.id}
            type="button"
            onClick={() => onItemClick?.(item, index)}
            className={cn(
              'group relative min-h-0 overflow-hidden rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--amanah-primary)]',
              layoutClass(visible.length, index),
            )}>
            <AmanahImage
              src={item.src}
              alt={item.alt}
              variant={item.type === 'video' ? 'video' : 'media'}
              className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
            />
            {item.type === 'video' && (
              <span className="absolute inset-0 flex items-center justify-center text-[var(--amanah-on-media)]">
                <span className="rounded-full bg-[var(--amanah-scrim-strong)] p-2">
                  <AmanahIcon size={20}>
                    <Play className="fill-current" />
                  </AmanahIcon>
                </span>
              </span>
            )}
            {index === visible.length - 1 && overflow > 0 && (
              <span className="absolute inset-0 flex items-center justify-center bg-[var(--amanah-scrim-strong)] text-xl font-medium text-[var(--amanah-on-media)]">
                +{overflow}
              </span>
            )}
          </button>
        ))
      )}
    </AmanahCard>
  );
}
