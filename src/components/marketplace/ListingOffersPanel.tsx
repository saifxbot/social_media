'use client';

import { useState } from 'react';
import Link from 'next/link';
import { formatDistanceToNow } from 'date-fns';
import { Check, Loader2, MessageSquare, Tag, X } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { cn } from '@/lib/cn';
import { formatPrice } from '@/lib/formatPrice';
import { GetMarketplaceOffer } from '@/types/definitions';
import { useListingOffersQuery, useRespondToOfferMutation } from '@/features/marketplace/hooks/useOfferQueries';
import { useToast } from '@/hooks/useToast';
import { useTranslations } from 'next-intl';

const STATUS_STYLES: Record<GetMarketplaceOffer['status'], { labelKey: string; className: string }> = {
  PENDING: { labelKey: 'pending', className: 'bg-amber-500/10 text-amber-600 dark:text-amber-400' },
  ACCEPTED: { labelKey: 'statusAccepted', className: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400' },
  DECLINED: { labelKey: 'statusDeclined', className: 'bg-destructive/10 text-destructive' },
  COUNTERED: { labelKey: 'statusCountered', className: 'bg-primary/10 text-primary' },
  WITHDRAWN: { labelKey: 'statusWithdrawn', className: 'bg-muted text-muted-foreground' },
  EXPIRED: { labelKey: 'statusExpired', className: 'bg-muted text-muted-foreground' },
};

function OfferRow({
  offer,
  listingId,
  isSellerView,
}: {
  offer: GetMarketplaceOffer;
  listingId: number;
  isSellerView: boolean;
}) {
  const t = useTranslations('marketplace');
  const tCommon = useTranslations('common');
  const [counterAmount, setCounterAmount] = useState('');
  const [counterOpen, setCounterOpen] = useState(false);
  const respond = useRespondToOfferMutation(listingId);
  const { showToast } = useToast();

  // The other party — a seller sees the buyer, a buyer sees the seller.
  const counterparty = isSellerView ? offer.buyer : offer.seller;
  const status = STATUS_STYLES[offer.status];

  const act = (action: 'accept' | 'decline' | 'withdraw' | 'counter', amount?: number) => {
    respond.mutate(
      { offerId: offer.id, action, counterAmount: amount },
      {
        onSuccess: () => {
          setCounterOpen(false);
          showToast({
            title:
              action === 'accept'
                ? t('offerAcceptedReserved')
                : action === 'counter'
                ? t('counterOfferSent')
                : action === 'decline'
                ? t('offerDeclined')
                : t('offerWithdrawn'),
            type: 'success',
          });
        },
        onError: (err) =>
          showToast({ title: err instanceof Error ? err.message : tCommon('failed'), type: 'error' }),
      },
    );
  };

  return (
    <li className="rounded-xl border border-border/60 bg-card p-3">
      <div className="flex items-start gap-3">
        <Link href={`/${counterparty.username}`}>
          <Avatar className="h-9 w-9 border border-border">
            <AvatarImage src={counterparty.profilePhoto || ''} />
            <AvatarFallback className="bg-blue-100 text-xs font-semibold text-blue-600">
              {counterparty.name[0]?.toUpperCase()}
            </AvatarFallback>
          </Avatar>
        </Link>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <Link href={`/${counterparty.username}`} className="text-sm font-semibold text-foreground hover:underline">
              {counterparty.name}
            </Link>
            <span className={cn('rounded-full px-2 py-0.5 text-[10px] font-bold uppercase', status.className)}>
              {t(status.labelKey)}
            </span>
            {offer.parentOfferId !== null && (
              <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                {t('counterOffer')}
              </span>
            )}
          </div>

          <p className="mt-0.5 text-lg font-bold text-foreground">{formatPrice(offer.amount, offer.currency)}</p>

          {offer.message && (
            <p className="mt-1 flex items-start gap-1.5 text-xs text-muted-foreground">
              <MessageSquare className="mt-0.5 h-3 w-3 shrink-0" />
              {offer.message}
            </p>
          )}

          <p className="mt-1 text-[11px] text-muted-foreground/80">
            {formatDistanceToNow(new Date(offer.createdAt), { addSuffix: true })}
          </p>

          {/* Only the side an offer is waiting on gets the response controls. */}
          {offer.isAwaitingViewer && (
            <div className="mt-2.5 flex flex-wrap gap-2">
              <button
                type="button"
                disabled={respond.isPending}
                onClick={() => act('accept')}
                className="flex items-center gap-1 rounded-full bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-600 transition-colors hover:bg-emerald-500/20 disabled:opacity-60 dark:text-emerald-400">
                {respond.isPending ? <Loader2 className="h-3 w-3 animate-spin" /> : <Check className="h-3 w-3" />}
                {t('acceptOffer')}
              </button>
              <button
                type="button"
                disabled={respond.isPending}
                onClick={() => setCounterOpen((open) => !open)}
                className="flex items-center gap-1 rounded-full bg-primary/10 px-3 py-1.5 text-xs font-semibold text-primary transition-colors hover:bg-primary/20 disabled:opacity-60">
                <Tag className="h-3 w-3" />
                {t('counter')}
              </button>
              <button
                type="button"
                disabled={respond.isPending}
                onClick={() => act('decline')}
                className="flex items-center gap-1 rounded-full bg-destructive/10 px-3 py-1.5 text-xs font-semibold text-destructive transition-colors hover:bg-destructive/20 disabled:opacity-60">
                <X className="h-3 w-3" />
                {t('declineOffer')}
              </button>
            </div>
          )}

          {/* Whoever sent a still-pending offer can pull it back. */}
          {offer.status === 'PENDING' && !offer.isAwaitingViewer && (
            <button
              type="button"
              disabled={respond.isPending}
              onClick={() => act('withdraw')}
              className="mt-2.5 text-xs font-semibold text-muted-foreground transition-colors hover:text-destructive disabled:opacity-60">
              {t('withdrawOffer')}
            </button>
          )}

          {counterOpen && (
            <div className="mt-2 flex gap-2">
              <input
                type="number"
                min={0}
                inputMode="decimal"
                value={counterAmount}
                onChange={(e) => setCounterAmount(e.target.value)}
                placeholder={t('yourPrice')}
                className="w-32 rounded-lg border border-border bg-muted/40 px-2.5 py-1.5 text-sm outline-none focus:border-primary"
              />
              <button
                type="button"
                disabled={respond.isPending || counterAmount === ''}
                onClick={() => act('counter', Number(counterAmount))}
                className="rounded-full bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-60">
                {t('sendCounter')}
              </button>
            </div>
          )}
        </div>
      </div>
    </li>
  );
}

/**
 * The offers on one listing. The seller sees everybody's; a buyer sees only their own
 * negotiation, which is why this renders on both sides of the listing page.
 *
 * A counter-offer is a row like any other, so whichever side it is waiting on gets the
 * accept / counter / decline controls on it.
 */
export function ListingOffersPanel({ listingId, isOwner }: { listingId: number; isOwner: boolean }) {
  const t = useTranslations('marketplace');
  const { data: offers, isPending } = useListingOffersQuery(listingId);

  if (isPending) {
    return (
      <div className="mt-6 flex justify-center py-6">
        <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!offers || offers.length === 0) {
    if (!isOwner) return null;
    return (
      <div className="mt-6 rounded-2xl border border-dashed border-border/60 p-6 text-center">
        <p className="text-sm text-muted-foreground">{t('noOffersYet')}</p>
      </div>
    );
  }

  return (
    <div className="mt-6">
      <h2 className="mb-3 text-sm font-semibold text-foreground">
        {isOwner
          ? t('offersCount', { count: offers.length })
          : offers.length === 1
            ? t('yourOffer')
            : t('yourNegotiation')}
      </h2>
      <ul className="space-y-2">
        {offers.map((offer) => (
          <OfferRow key={offer.id} offer={offer} listingId={listingId} isSellerView={isOwner} />
        ))}
      </ul>
    </div>
  );
}
