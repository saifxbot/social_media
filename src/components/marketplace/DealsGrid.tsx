'use client';

import { useState } from 'react';
import Link from 'next/link';
import { formatDistanceToNow } from 'date-fns';
import { Coins, ImageOff, MessageCircle, PackageCheck, ShoppingBag, Star, XCircle } from 'lucide-react';
import { formatPrice } from '@/lib/formatPrice';
import { GetMarketplaceDeal } from '@/types/definitions';
import { DealRole, useCancelDealMutation, useDealsQuery } from '@/features/marketplace/hooks/useDealQueries';
import { useOpenDirectMessage } from '@/hooks/useOpenDirectMessage';
import { useToast } from '@/hooks/useToast';
import {
  AmanahButton,
  AmanahSpinner,
  AmanahCard,
  AmanahCardBody,
  AmanahBadge,
  AmanahEmptyState,
} from '@/components/shared/amanah';
import { ReviewDialog } from './ReviewDialog';
import { StarRating } from './StarRating';
import { useTranslations } from 'next-intl';

const STATUS_STYLES: Record<GetMarketplaceDeal['status'], { labelKey: string; variant: 'primary' | 'success' | 'neutral' }> = {
  RESERVED: { labelKey: 'dealReserved', variant: 'primary' },
  COMPLETED: { labelKey: 'dealCompleted', variant: 'success' },
  CANCELLED: { labelKey: 'dealCancelled', variant: 'neutral' },
};

function DealRow({ deal }: { deal: GetMarketplaceDeal }) {
  const t = useTranslations('marketplace');
  const tCommon = useTranslations('common');
  const [reviewOpen, setReviewOpen] = useState(false);
  const [isOpeningChat, setIsOpeningChat] = useState(false);
  const cancelDeal = useCancelDealMutation(deal.listing.id);
  const openDirectMessage = useOpenDirectMessage();
  const { showToast } = useToast();

  const counterparty = deal.viewerRole === 'BUYER' ? deal.seller : deal.buyer;
  const status = STATUS_STYLES[deal.status];

  const handleCancel = () => {
    cancelDeal.mutate(deal.id, {
      onSuccess: () => showToast({ title: t('dealCancelledToast'), type: 'success' }),
      onError: (err) =>
        showToast({ title: err instanceof Error ? err.message : tCommon('failed'), type: 'error' }),
    });
  };

  const handleMessage = async (event: React.MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
    if (isOpeningChat) return;
    setIsOpeningChat(true);
    try {
      await openDirectMessage(counterparty.id);
    } catch (err) {
      showToast({
        title: err instanceof Error ? err.message : tCommon('somethingWentWrong'),
        type: 'error',
      });
    } finally {
      setIsOpeningChat(false);
    }
  };

  return (
    <li>
      <AmanahCard variant="outlined" className="rounded-xl border-border/60 bg-card">
        <AmanahCardBody className="p-3">
          <div className="flex gap-3">
            <Link
              href={`/marketplace/${deal.listing.id}`}
              className="h-16 w-16 shrink-0 overflow-hidden rounded-lg bg-muted">
              {deal.listing.image ? (
                <img src={deal.listing.image} alt="" className="h-full w-full object-cover" />
              ) : (
                <span className="flex h-full w-full items-center justify-center text-muted-foreground">
                  <ImageOff className="h-5 w-5" />
                </span>
              )}
            </Link>

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  href={`/marketplace/${deal.listing.id}`}
                  className="truncate text-sm font-semibold text-foreground hover:underline">
                  {deal.listing.title}
                </Link>
                <AmanahBadge variant={status.variant} className="uppercase">
                  {t(status.labelKey)}
                </AmanahBadge>
              </div>

              <p className="mt-0.5 text-lg font-bold text-foreground">
                {formatPrice(deal.agreedPrice, deal.currency)}
              </p>

              <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                <span>
                  {deal.viewerRole === 'BUYER' ? t('fromLabel') : t('toLabel')}{' '}
                  <Link href={`/${counterparty.username}`} className="font-medium text-foreground hover:underline">
                    {counterparty.name}
                  </Link>
                </span>
                <span className="flex items-center gap-1">
                  <Coins className="h-3 w-3" />
                  {t('cash')}
                </span>
                <span>{formatDistanceToNow(new Date(deal.createdAt), { addSuffix: true })}</span>
              </p>

              {deal.meetupNote && <p className="mt-1 text-xs text-muted-foreground">{deal.meetupNote}</p>}

              <div className="mt-2.5 flex flex-wrap gap-2">
                {deal.canReview && (
                  <AmanahButton
                    type="button"
                    variant="ghost"
                    onClick={() => setReviewOpen(true)}
                    leadingIcon={<Star className="h-3 w-3" />}
                    className="min-h-0 gap-1 rounded-full bg-amber-400/10 px-3 py-1.5 text-xs font-semibold text-amber-600 hover:bg-amber-400/20 dark:text-amber-400">
                    {t('rateName', { name: counterparty.name.split(' ')[0] })}
                  </AmanahButton>
                )}

                {deal.viewerReview && (
                  <AmanahBadge variant="neutral" className="gap-1.5 py-1.5 text-xs">
                    {t('youRated')}
                    <StarRating value={deal.viewerReview.stars} size="sm" showValue={false} />
                  </AmanahBadge>
                )}

                {deal.status === 'RESERVED' && (
                  <>
                    <AmanahButton
                      type="button"
                      variant="ghost"
                      disabled={isOpeningChat}
                      onClick={handleMessage}
                      leadingIcon={<MessageCircle className="h-3 w-3" />}
                      className="min-h-0 gap-1 rounded-full bg-primary/10 px-3 py-1.5 text-xs font-semibold text-primary hover:bg-primary/20 disabled:opacity-60">
                      {tCommon('message')}
                    </AmanahButton>
                    <AmanahButton
                      type="button"
                      variant="ghost"
                      disabled={cancelDeal.isPending}
                      onClick={handleCancel}
                      leadingIcon={<XCircle className="h-3 w-3" />}
                      className="min-h-0 gap-1 rounded-full bg-destructive/10 px-3 py-1.5 text-xs font-semibold text-destructive hover:bg-destructive/20 disabled:opacity-60">
                      {tCommon('cancel')}
                    </AmanahButton>
                  </>
                )}
              </div>
            </div>
          </div>
        </AmanahCardBody>
      </AmanahCard>

      {reviewOpen && <ReviewDialog deal={deal} open={reviewOpen} onOpenChange={setReviewOpen} />}
    </li>
  );
}

/**
 * One side of the viewer's concluded deals. Which side is picked in the rail rather than
 * here, so each is its own linkable view.
 */
export function DealsGrid({ side, onCreateListing }: { side: DealRole; onCreateListing?: () => void }) {
  const t = useTranslations('marketplace');
  const { data: deals, isPending } = useDealsQuery(side);

  if (isPending) {
    return (
      <div className="flex justify-center py-10">
        <AmanahSpinner size="medium" label={t('loadingDeals')} />
      </div>
    );
  }

  if (!deals || deals.length === 0) {
    return (
      <AmanahEmptyState
        icon={side === 'buying' ? <ShoppingBag className="h-7 w-7" /> : <PackageCheck className="h-7 w-7" />}
        title={side === 'buying' ? t('dealsEmptyBuying') : t('dealsEmptySellingTitle')}
        description={
          side === 'buying' ? t('dealsBuyingEmptyDescription') : t('dealsSellingEmptyDescription')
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
      {deals.map((deal) => (
        <DealRow key={deal.id} deal={deal} />
      ))}
    </ul>
  );
}
