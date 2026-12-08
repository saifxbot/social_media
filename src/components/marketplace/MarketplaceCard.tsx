'use client';

import type { MouseEvent } from 'react';
import { useRouter } from 'next/navigation';
import { CheckCircle2, Heart, MapPin, RotateCcw } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';

import {
  AmanahBadge,
  AmanahButton,
  AmanahCard,
  AmanahCardBody,
  AmanahImage,
  AmanahTypography,
} from '@/components/shared/amanah';

import { GetMarketplaceListing } from '@/types/definitions';
import { cn } from '@/lib/cn';
import { formatPrice } from '@/lib/formatPrice';
import { useSaveListingMutation } from '@/features/marketplace/hooks/useSaveListingMutation';
import { useRenewListingMutation } from '@/features/marketplace/hooks/useListingLifecycle';
import { useTranslations } from 'next-intl';
import { translateCategoryLabel, translateConditionLabel } from './createListingForm';

const OVERLAY_STATUS_KEY: Partial<Record<GetMarketplaceListing['status'], string>> = {
  SOLD: 'statusSold',
  RESERVED: 'statusReserved',
  EXPIRED: 'statusExpired',
  DRAFT: 'statusDraft',
};

export function MarketplaceCard({
  listing,
  showOwnerActions = false,
  showMissingDistance = false,
}: {
  listing: GetMarketplaceListing;
  showOwnerActions?: boolean;
  /** When sorting by distance, label listings that have no coordinates. */
  showMissingDistance?: boolean;
}) {
  const router = useRouter();
  const t = useTranslations('marketplace');

  const saveMutation = useSaveListingMutation(listing.id);
  const renewMutation = useRenewListingMutation();

  const timeAgo = formatDistanceToNow(new Date(listing.createdAt), {
    addSuffix: true,
  });

  const overlayStatusKey = OVERLAY_STATUS_KEY[listing.status];
  const overlayLabel = overlayStatusKey ? t(overlayStatusKey) : undefined;

  const categoryLabel = translateCategoryLabel(t, listing.category);
  const conditionLabel = translateConditionLabel(t, listing.condition);

  const formatDistanceKm = (km: number) =>
    km < 1 ? t('metersAway', { meters: Math.round(km * 1000) }) : t('kmAway', { km: km.toFixed(km < 10 ? 1 : 0) });

  // SOLD and EXPIRED listings can be relisted directly.
  // Marking an active listing as sold still requires selecting a buyer
  // on the listing details page.
  const canRelist = listing.status === 'SOLD' || listing.status === 'EXPIRED';

  const onOpen = () => {
    router.push(`/marketplace/${listing.id}`);
  };

  const handleSave = (event: MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    saveMutation.mutate();
  };

  const handleOwnerAction = (event: MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();

    if (canRelist) {
      renewMutation.mutate(listing.id);
    } else {
      onOpen();
    }
  };

  return (
    <div
      className="group/card w-full cursor-pointer"
      onClick={onOpen}
      role="button"
      tabIndex={0}
      aria-label={listing.title}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onOpen();
        }
      }}>
      <AmanahCard
        variant="outlined"
        className={cn(
          'flex h-full w-full flex-col overflow-hidden',
          'transition-all duration-200',
          'hover:-translate-y-0.5 hover:shadow-lg',
          'focus-within:ring-[var(--amanah-primary)]/40 focus-within:ring-2',
        )}>
        {/* Image */}
        <div className="relative aspect-[4/3] w-full overflow-hidden bg-muted">
          <AmanahImage
            src={listing.images[0]}
            alt={listing.title}
            variant="media"
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-500 group-hover/card:scale-[1.03]"
          />

          {/* Subtle top gradient for badges/actions */}
          {!overlayLabel && (
            <div className="pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-black/25 to-transparent opacity-0 transition-opacity group-hover/card:opacity-100" />
          )}

          {/* Listing status */}
          {overlayLabel && (
            <div className="absolute inset-0 flex items-center justify-center bg-black/60 backdrop-blur-[1px]">
              <AmanahBadge
                variant={listing.status === 'SOLD' ? 'success' : listing.status === 'DRAFT' ? 'primary' : 'danger'}
                className="px-4 py-1.5 text-xs font-bold uppercase tracking-wide">
                {overlayLabel}
              </AmanahBadge>
            </div>
          )}

          {/* Condition */}
          {!overlayLabel && (
            <div className="absolute start-2 top-2 z-10 flex flex-col items-start gap-1.5">
              <AmanahBadge variant="neutral" className="bg-black/65 text-white backdrop-blur-sm">
                {categoryLabel}
              </AmanahBadge>
            </div>
          )}

          {!overlayLabel && conditionLabel && (
            <span className="absolute bottom-2 start-2 z-10 max-w-[calc(100%-1rem)] rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-start text-xs font-semibold leading-snug text-slate-900 shadow-sm">
              {t('listingCondition')}: {conditionLabel}
            </span>
          )}

          {/* Save */}
          {!listing.isOwner && (
            <button
              type="button"
              title={listing.isSaved ? t('unsaveListing') : t('saveListing')}
              aria-label={listing.isSaved ? t('unsaveListingAria') : t('saveListingAria')}
              aria-pressed={listing.isSaved}
              onClick={handleSave}
              disabled={saveMutation.isPending}
              className={cn(
                'absolute end-2 top-2 z-10',
                'flex h-9 w-9 items-center justify-center',
                'rounded-full bg-white/95 shadow-md backdrop-blur-sm',
                'transition-all hover:scale-110 hover:bg-white',
                'disabled:pointer-events-none disabled:opacity-60',
              )}>
              <Heart className={cn('h-4 w-4', listing.isSaved ? 'fill-red-500 text-red-500' : 'text-neutral-800')} />
            </button>
          )}
        </div>

        {/* Content */}
        <AmanahCardBody className="flex flex-1 flex-col gap-1 p-3">
          {/* Price */}
          <div className="flex min-w-0 items-baseline justify-between gap-2">
            <AmanahTypography
              variant="title"
              className="min-w-0 max-w-full break-all text-lg font-bold leading-tight tracking-tight [line-break:anywhere] [overflow-wrap:anywhere]">
              {listing.price <= 0 ? t('priceFree') : formatPrice(listing.price, listing.currency)}
            </AmanahTypography>

            {listing.isNegotiable && listing.status === 'ACTIVE' && (
              <AmanahTypography
                variant="label"
                className="shrink-0 uppercase tracking-wide text-[var(--amanah-primary)]">
                {t('orOffer')}
              </AmanahTypography>
            )}
          </div>

          {/* Title */}
          <AmanahTypography
            variant="body"
            className="line-clamp-2 min-h-10 min-w-0 break-words font-medium leading-snug [overflow-wrap:anywhere]">
            {listing.title}
          </AmanahTypography>

          {/* Location */}
          {listing.location && (
            <AmanahTypography variant="label" muted className="mt-0.5 flex items-center gap-1 truncate">
              <MapPin className="h-3 w-3 shrink-0" />
              {listing.location}
            </AmanahTypography>
          )}

          {/* Distance / time */}
          <AmanahTypography variant="label" muted className="mt-auto truncate pt-1 opacity-80">
            {listing.distanceKm !== null
              ? `${formatDistanceKm(listing.distanceKm)} · ${timeAgo}`
              : showMissingDistance
              ? `${t('locationUnavailable')} · ${timeAgo}`
              : timeAgo}
          </AmanahTypography>

          {/* Owner action */}
          {showOwnerActions && listing.isOwner && (
            <AmanahButton
              type="button"
              variant={canRelist ? 'ghost' : 'primary'}
              size="small"
              fullWidth
              disabled={renewMutation.isPending}
              onClick={handleOwnerAction}
              leadingIcon={canRelist ? <RotateCcw className="h-3.5 w-3.5" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
              className={cn(
                'mt-2',
                !canRelist && 'bg-emerald-500/10 text-emerald-600 hover:bg-emerald-500/20 dark:text-emerald-400',
              )}>
              {renewMutation.isPending ? t('updating') : canRelist ? t('relist') : t('markSold')}
            </AmanahButton>
          )}
        </AmanahCardBody>
      </AmanahCard>
    </div>
  );
}
