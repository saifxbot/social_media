'use client';

import { useEffect, useState } from 'react';
import { AlertCircle, Check, CheckCircle2, Coins } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  currencySymbol,
  formatPrice,
  MAX_MARKETPLACE_PRICE,
  sanitizeAmountInput,
  toCappedAmountString,
} from '@/lib/formatPrice';
import { GetMarketplaceDeal, GetMarketplaceListing } from '@/types/definitions';
import { useCompleteSaleMutation, useInterestedBuyersQuery } from '@/features/marketplace/hooks/useDealQueries';
import { useToast } from '@/hooks/useToast';
import { useTranslations } from 'next-intl';
import {
AmanahButton,
  AmanahInput,
  AmanahTextarea,
  AmanahIcon,
  AmanahAvatar,
  AmanahBadge,
  AmanahSpinner,
} from '@/components/shared/amanah';

/**
 * Closes a sale. The seller names who they handed the item to, which is what creates
 * the deal record — without it neither side can review the other afterwards.
 */
export function MarkSoldDialog({
  listing,
  open,
  onOpenChange,
  onSold,
}: {
  listing: GetMarketplaceListing;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Hands the completed deal back so the caller can offer the review straight away. */
  onSold?: (deal: GetMarketplaceDeal) => void;
}) {
  const t = useTranslations('marketplace');
  const tCommon = useTranslations('common');
  const [buyerId, setBuyerId] = useState<string | null>(null);
  const [price, setPrice] = useState(() => toCappedAmountString(listing.price));
  const [priceEdited, setPriceEdited] = useState(false);
  const [meetupNote, setMeetupNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  const { data: buyers, isPending: loadingBuyers } = useInterestedBuyersQuery(listing.id, open);
  const completeSale = useCompleteSaleMutation(listing.id);
  const { showToast } = useToast();

  useEffect(() => {
    if (!open) return;
    setBuyerId(null);
    setPrice(toCappedAmountString(listing.price));
    setPriceEdited(false);
    setMeetupNote('');
    setError(null);
  }, [open, listing.id, listing.price]);

  // Preselect the obvious buyer — the one the item is already reserved for, or the only
  // candidate there is. Without this the seller has to notice they must tap a row first.
  useEffect(() => {
    if (!open || buyerId || !buyers?.length) return;
    const preferred = buyers.find((candidate) => candidate.isReserved) ?? (buyers.length === 1 ? buyers[0] : null);
    if (!preferred) return;

    setBuyerId(preferred.user.id);
    // Don't clobber an amount the seller already typed while the list was loading.
    if (preferred.offerAmount !== null && !priceEdited) setPrice(toCappedAmountString(preferred.offerAmount));
  }, [open, buyers, buyerId, priceEdited]);

  const handleSelectBuyer = (id: string, offerAmount: number | null) => {
    setBuyerId(id);
    setError(null);
    // Default the cash amount to what that buyer actually offered.
    if (offerAmount !== null) setPrice(toCappedAmountString(offerAmount));
  };

  const handleSubmit = () => {
    setError(null);
    if (!buyerId) return setError(t('pickBuyer'));

    const agreedPrice = Number(price);
    if (!Number.isFinite(agreedPrice) || agreedPrice < 0) return setError(t('enterCashAmount'));
    if (agreedPrice > MAX_MARKETPLACE_PRICE) {
      return setError(
        t('enterAmountUpTo', { max: formatPrice(MAX_MARKETPLACE_PRICE, listing.currency) }),
      );
    }

    completeSale.mutate(
      { buyerId, agreedPrice, meetupNote: meetupNote.trim() || undefined },
      {
        onSuccess: (deal) => {
          showToast({ title: t('saleRecordedToast'), type: 'success' });
          onOpenChange(false);
          onSold?.(deal);
        },
        onError: (err) => setError(err instanceof Error ? err.message : t('failedToCloseSale')),
      },
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[85vh] max-w-md flex-col rounded-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <AmanahIcon
              size={24}
              label={t('soldTab')}
              className="h-9 w-9 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 />
            </AmanahIcon>
            {t('markSoldTitle')}
          </DialogTitle>
        </DialogHeader>

        <div className="flex-1 space-y-4 overflow-y-auto">
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t('whoBoughtIt')}</p>

            {loadingBuyers ? (
              <div className="flex justify-center py-6">
                <AmanahSpinner size="medium" label={t('loadingBuyers')} />
              </div>
            ) : !buyers || buyers.length === 0 ? (
              <p className="rounded-xl bg-muted/40 px-3 py-4 text-center text-sm text-muted-foreground">
                {t('noBuyersYet')}
              </p>
            ) : (
              <ul className="space-y-1.5">
                {buyers.map((candidate) => (
                  <li key={candidate.user.id}>
                    <AmanahButton
                      type="button"
                      variant="ghost"
                      onClick={() => handleSelectBuyer(candidate.user.id, candidate.offerAmount)}
                      aria-pressed={buyerId === candidate.user.id}
                      className={
                        buyerId === candidate.user.id
                          ? 'min-h-0 w-full justify-start gap-3 rounded-xl border border-primary bg-primary/10 p-2.5 text-left ring-1 ring-primary'
                          : 'min-h-0 w-full justify-start gap-3 rounded-xl border border-border bg-card p-2.5 text-left hover:bg-muted/50'
                      }>
                      <AmanahAvatar
                        src={candidate.user.profilePhoto || undefined}
                        name={candidate.user.name}
                        size="small"
                        className="border border-border"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-foreground">
                          {candidate.user.name}
                        </span>
                        <span className="block text-xs text-muted-foreground">
                          {candidate.offerAmount !== null
                            ? t('offeredAmount', {
                                price: formatPrice(candidate.offerAmount, listing.currency),
                              })
                            : t('savedThisListing')}
                        </span>
                      </span>
                      {candidate.isReserved && (
                        <AmanahBadge variant="success" className="shrink-0 uppercase">
                          {t('statusReserved')}
                        </AmanahBadge>
                      )}
                      {buyerId === candidate.user.id && (
                        <AmanahIcon size={20} label={tCommon('selected')} className="h-5 w-5 shrink-0 rounded-full bg-primary text-primary-foreground">
                          <Check />
                        </AmanahIcon>
                      )}
                    </AmanahButton>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <AmanahInput
            label={t('cashReceived')}
            type="text"
            inputMode="decimal"
            autoComplete="off"
            value={price}
            onChange={(e) => {
              const next = sanitizeAmountInput(e.target.value);
              if (next === null) return;
              setPrice(next);
              setPriceEdited(true);
            }}
            leadingElement={
              <span className="text-sm font-medium text-muted-foreground">{currencySymbol(listing.currency)}</span>
            }
          />

          <AmanahTextarea
            label={t('noteOptional')}
            value={meetupNote}
            onChange={(e) => setMeetupNote(e.target.value)}
            rows={2}
            placeholder={t('notePlaceholder')}
            className="min-h-0 resize-none"
          />

          <p className="flex items-start gap-1.5 rounded-xl bg-muted/40 px-3 py-2 text-[11px] text-muted-foreground">
            <Coins className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            {t('cashInHandNote')}
          </p>

          {error && (
            <p
              role="alert"
              className="flex items-center gap-2 rounded-lg border border-destructive-foreground/25 bg-destructive px-3 py-2 text-sm font-semibold text-destructive-foreground">
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              {error}
            </p>
          )}
        </div>

        <AmanahButton
          type="button"
          variant="primary"
          fullWidth
          loading={completeSale.isPending}
          onClick={handleSubmit}
          className="rounded-full">
          {t('confirmSold')}
        </AmanahButton>
      </DialogContent>
    </Dialog>
  );
}
