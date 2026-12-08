import React from 'react';
import { Megaphone } from 'lucide-react';
import { cn } from '@/lib/cn';
import { AmanahAvatar, AmanahBadge, AmanahTypography } from '../AmanahPrimitives';
import { AmanahButton } from '../amanah-buttons';
import { AmanahCard } from './AmanahCard';
import { AmanahImage } from '../amanah-media/AmanahImage';

export interface AmanahAdCardProps extends Omit<React.HTMLAttributes<HTMLDivElement>, 'title'> {
  advertiserName: string;
  advertiserAvatar?: string | null;
  image?: string | null;
  headline: React.ReactNode;
  description?: React.ReactNode;
  callToAction?: React.ReactNode;
  onAction?: () => void;
  label?: React.ReactNode;
}

export function AmanahAdCard({
  advertiserName,
  advertiserAvatar,
  image,
  headline,
  description,
  callToAction = 'Learn more',
  onAction,
  label = 'Sponsored',
  className,
  ...props
}: AmanahAdCardProps) {
  return (
    <AmanahCard {...props} variant="outlined" className={cn('overflow-hidden', className)}>
      <div className="flex items-center gap-3 p-4">
        <AmanahAvatar name={advertiserName} src={advertiserAvatar} size="small" />
        <div className="min-w-0 flex-1">
          <AmanahTypography variant="label" className="truncate">
            {advertiserName}
          </AmanahTypography>
          <AmanahTypography variant="metadata" muted>
            {label}
          </AmanahTypography>
        </div>
        <AmanahBadge variant="neutral" className="gap-1">
          <Megaphone className="h-3 w-3" /> Ad
        </AmanahBadge>
      </div>
      <AmanahImage src={image} alt={`${advertiserName} sponsored media`} className="aspect-video w-full object-cover" />
      <div className="flex items-end gap-4 p-4">
        <div className="min-w-0 flex-1">
          <AmanahTypography variant="title">{headline}</AmanahTypography>
          {description && (
            <AmanahTypography variant="caption" muted className="mt-1 line-clamp-2">
              {description}
            </AmanahTypography>
          )}
        </div>
        <AmanahButton variant="outline" size="small" onClick={onAction}>
          {callToAction}
        </AmanahButton>
      </div>
    </AmanahCard>
  );
}
