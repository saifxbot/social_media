'use client';

import Link from 'next/link';
import { formatDistanceToNow } from 'date-fns';
import { Check, HandCoins, ImageOff, Inbox, Tag, X } from 'lucide-react';
import { formatPrice } from '@/lib/formatPrice';
import { GetMarketplaceOffer } from '@/types/definitions';
import { OfferRole, useMyOffersQuery, useRespondToOfferMutation } from '@/features/marketplace/hooks/useOfferQueries';
import { useToast } from '@/hooks/useToast';
import { useTranslations } from 'next-intl';
import {
  AmanahButton,
  AmanahSpinner,
  AmanahCard,
  AmanahCardBody,
  AmanahBadge,
  AmanahEmptyState,
} from '@/components/shared/amanah';

const STATUS_STYLES: Record<GetMarketplaceOffer['status'], { labelKey: string; variant: 'primary' | 'success' | 'danger' | 'neutral' }> = {
  PENDING: { labelKey: 'pending', variant: 'primary' },
  ACCEPTED: { labelKey: 'statusAccepted', variant: 'success' },
  DECLINED: { labelKey: 'statusDeclined', variant: 'danger' },
  COUNTERED: { labelKey: 'statusCountered', variant: 'primary' },
  WITHDRAWN: { labelKey: 'statusWithdrawn', variant: 'neutral' },
  EXPIRED: { labelKey: 'statusExpired', variant: 'neutral' },
};

function OfferCard({ offer, side }: { offer: GetMarketplaceOffer; side: OfferRole }) {
  const t = useTranslations('marketplace');
  const tCommon = useTranslations('common');
  const respond = useRespondToOfferMutation(offer.listingId);
  const { showToast } = useToast();
  const status = STATUS_STYLES[offer.status];
  const counterparty = side === 'selling' ? offer.buyer : offer.seller;

  const act = (action: 'accept' | 'decline' | 'withdraw') => {
    respond.mutate(
      { offerId: offer.id, action },
      {
        onSuccess: () =>
          showToast({
            title: action === 'accept' ? t('offerAcceptedReserved') : t('offerUpdated'),
            type: 'success',
          }),
        onError: (err) =>
          showToast({ title: err instanceof Error ? err.message : tCommon('failed'), type: 'error' }),
      },
    );
  };

  return (
    <li>
      <AmanahCard variant="outlined" className="rounded-xl border-border/60 bg-card">
        <AmanahCardBody className="p-3">
          <div className="flex gap-3">
            <Link
              href={`/marketplace/${offer.listing.id}`}
              className="h-16 w-16 shrink-0 overflow-hidden rounded-lg bg-muted">
              {offer.listing.image ? (
                <img src={offer.listing.image} alt="" className="h-full w-full object-cover" />
              ) : (
                <span className="flex h-full w-full items-center justify-center text-muted-foreground">
                  <ImageOff className="h-5 w-5" />
                </span>
              )}
            </Link>

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  href={`/marketplace/${offer.listing.id}`}
                  className="truncate text-sm font-semibold text-foreground hover:underline">
                  {offer.listing.title}
                </Link>
                <AmanahBadge variant={status.variant} className="uppercase">
                  {t(status.labelKey)}
                </AmanahBadge>
                {offer.parentOfferId !== null && (
                  <AmanahBadge variant="neutral">{t('counterOffer')}</AmanahBadge>
                )}
              </div>

              <p className="mt-0.5 text-sm text-muted-foreground">
                <span className="text-base font-bold text-foreground">
                  {formatPrice(offer.amount, offer.currency)}
                </span>
                <span className="ml-1.5 line-through">{formatPrice(offer.listing.price, offer.currency)}</span>
              </p>

              <p className="mt-0.5 text-xs text-muted-foreground">
                {side === 'selling' ? t('fromLabel') : t('toLabel')}{' '}
                <Link href={`/${counterparty.username}`} className="font-medium text-foreground hover:underline">
                  {counterparty.name}
                </Link>
                {' · '}
                {formatDistanceToNow(new Date(offer.createdAt), { addSuffix: true })}
              </p>

              {offer.isAwaitingViewer && (
                <div className="mt-2 flex flex-wrap gap-2">
                  <AmanahButton
                    type="button"
                    variant="ghost"
                    disabled={respond.isPending}
                    onClick={() => act('accept')}
                    leadingIcon={<Check className="h-3 w-3" />}
                    className="min-h-0 gap-1 rounded-full bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-600 hover:bg-emerald-500/20 disabled:opacity-60 dark:text-emerald-400">
                    {t('acceptOffer')}
                  </AmanahButton>
                  <AmanahButton
                    type="button"
                    variant="ghost"
                    disabled={respond.isPending}
                    onClick={() => act('decline')}
                    leadingIcon={<X className="h-3 w-3" />}
                    className="min-h-0 gap-1 rounded-full bg-destructive/10 px-3 py-1.5 text-xs font-semibold text-destructive hover:bg-destructive/20 disabled:opacity-60">
                    {t('declineOffer')}
                  </AmanahButton>
                  <Link
                    href={`/marketplace/${offer.listing.id}`}
                    className="flex items-center gap-1 rounded-full bg-primary/10 px-3 py-1.5 text-xs font-semibold text-primary transition-colors hover:bg-primary/20">
                    <Tag className="h-3 w-3" />
                    {t('counter')}
                  </Link>
                </div>
              )}

              {offer.status === 'PENDING' && !offer.isAwaitingViewer && (
                <AmanahButton
                  type="button"
                  variant="ghost"
                  disabled={respond.isPending}
                  onClick={() => act('withdraw')}
                  className="mt-2 min-h-0 p-0 text-xs font-semibold text-muted-foreground hover:bg-transparent hover:text-destructive disabled:opacity-60">
                  {t('withdraw')}
                </AmanahButton>
              )}
            </div>
          </div>
        </AmanahCardBody>
      </AmanahCard>
    </li>
  );
}

/**
 * One side of the viewer's negotiations. Which side is picked in the rail rather than
 * here, so each is its own linkable view.
 */
export function MyOffersList({ side, onCreateListing }: { side: OfferRole; onCreateListing?: () => void }) {
  const t = useTranslations('marketplace');
  const { data: offers, isPending } = useMyOffersQuery(side);

  if (isPending) {
    return (
      <div className="flex justify-center py-10">
        <AmanahSpinner size="medium" label={t('loadingOffers')} />
      </div>
    );
  }

  if (!offers || offers.length === 0) {
    return (
      <AmanahEmptyState
        icon={side === 'buying' ? <HandCoins className="h-7 w-7" /> : <Inbox className="h-7 w-7" />}
        title={side === 'buying' ? t('noOffersMadeYet') : t('noOffersReceivedYet')}
        description={
          side === 'buying' ? t('offersBuyingEmptyDescription') : t('offersSellingEmptyDescription')
        }
        actionLabel={side === 'buying' ? t('browseListings') : t('createListing')}
        actionHref={side === 'buying' ? '/marketplace' : undefined}
        onAction={side === 'selling' ? onCreateListing : undefined}
        className="min-h-[220px] w-full max-w-none rounded-2xl border border-dashed border-border/70 bg-card/50 [&>div:first-child]:bg-primary/10 [&>div:first-child]:text-primary"
      />
    );
  }

  return (
    <ul className="space-y-2">
      {offers.map((offer) => (
        <OfferCard key={offer.id} offer={offer} side={side} />
      ))}
    </ul>
  );
}
