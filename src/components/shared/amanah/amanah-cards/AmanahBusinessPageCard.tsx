import { ChannelBannerFallback } from '@/components/channel/ChannelBannerFallback';
import React from 'react';
import Link from 'next/link';
import { Check, MapPin, UserPlus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { cn } from '@/lib/cn';
import { translateBusinessPageCategory } from '@/lib/businessPage/categories';
import { AmanahAvatar, AmanahTypography } from '../AmanahPrimitives';
import { AmanahButton } from '../amanah-buttons';
import { AmanahCard } from './AmanahCard';
import { AmanahImage } from '../amanah-media/AmanahImage';

export interface AmanahBusinessPageCardProps extends Omit<React.HTMLAttributes<HTMLDivElement>, 'title'> {
  name: string;
  category?: string | null;
  logo?: string | null;
  coverPhoto?: string | null;
  location?: string | null;
  description?: React.ReactNode;
  followerLabel?: React.ReactNode;
  href?: string;
  followed?: boolean;
  followLoading?: boolean;
  onFollow?: () => void;
  coverAction?: React.ReactNode;
  identityAccessory?: React.ReactNode;
  secondaryAction?: React.ReactNode;
}

export function AmanahBusinessPageCard({
  name,
  category,
  logo,
  coverPhoto,
  location,
  description,
  followerLabel,
  href,
  followed = false,
  followLoading = false,
  onFollow,
  coverAction,
  identityAccessory,
  secondaryAction,
  className,
  ...props
}: AmanahBusinessPageCardProps) {
  const t = useTranslations('pages');
  const tCommon = useTranslations('common');
  const categoryLabel = category ? translateBusinessPageCategory(t, category) : null;
  const identity = (
    <div className="flex min-w-0 items-start gap-3">
      <AmanahAvatar
        // Without a logo the avatar shows just the page's first letter.
        name={logo ? name : name.trim().charAt(0) || name}
        src={logo}
        size="large"
        className="relative top-8 ring-4 ring-[var(--amanah-surface)]"
      />
      <div className="min-w-0 flex-1 pt-9">
        <AmanahTypography variant="title" className="truncate">
          {name}
        </AmanahTypography>
        {categoryLabel && (
          <AmanahTypography variant="caption" muted className="truncate">
            {categoryLabel}
          </AmanahTypography>
        )}
      </div>
      {identityAccessory && <div className="shrink-0 pt-10">{identityAccessory}</div>}
    </div>
  );
  const cover = coverPhoto ? (
    <AmanahImage src={coverPhoto} alt={`${name} cover`} variant="cover" className="h-full w-full object-cover" />
  ) : (
    <ChannelBannerFallback name={name} textClassName="text-lg sm:text-lg" />
  );

  return (
    <AmanahCard {...props} variant="outlined" className={cn('h-full overflow-hidden', className)}>
      <div className="relative h-28 bg-[var(--amanah-primary-soft)]">
        {href ? (
          <Link href={href} aria-label={t('viewPageAria', { name })} className="block h-full w-full">
            {cover}
          </Link>
        ) : (
          cover
        )}
        {coverAction}
      </div>
      <div className="-mt-8 space-y-4 p-4 pt-0">
        {href ? (
          <Link href={href} className="block">
            {identity}
          </Link>
        ) : (
          identity
        )}
        {description && (
          <AmanahTypography variant="caption" muted className="line-clamp-2">
            {description}
          </AmanahTypography>
        )}
        <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--amanah-text-muted)]">
          {location && (
            <span className="inline-flex items-center gap-1">
              <MapPin className="h-3.5 w-3.5" />
              {location}
            </span>
          )}
          {followerLabel && <span>{followerLabel}</span>}
        </div>
        <div className="flex gap-2">
          {onFollow && (
            <AmanahButton
              fullWidth
              size="small"
              variant={followed ? 'outline' : 'primary'}
              loading={followLoading}
              onClick={onFollow}
              aria-label={followed ? t('unfollowPageAria', { name }) : t('followPageAria', { name })}
              leadingIcon={followed ? <Check className="h-4 w-4" /> : <UserPlus className="h-4 w-4" />}>
              {followed ? tCommon('following') : tCommon('follow')}
            </AmanahButton>
          )}
          {secondaryAction}
        </div>
      </div>
    </AmanahCard>
  );
}
