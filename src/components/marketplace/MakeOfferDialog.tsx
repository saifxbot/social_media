'use client';

import { useState } from 'react';
import { Handshake, Coins } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  formatPrice,
  currencySymbol,
  MAX_MARKETPLACE_PRICE,
  sanitizeAmountInput,
  toCappedAmountString,
} from '@/lib/formatPrice';
import { GetMarketplaceListing } from '@/types/definitions';
import { useCreateOfferMutation } from '@/features/marketplace/hooks/useOfferQueries';
import { useToast } from '@/hooks/useToast';
import { AmanahButton, AmanahInput, AmanahTextarea, AmanahIcon } from '@/components/shared/amanah';
import { useTranslations } from 'next-intl';

/** Quick picks so most buyers never have to type a number. */
const SUGGESTED_DISCOUNTS = [0.95, 0.9, 0.8] as const;

export function MakeOfferDialog({
  listing,
  open,
  onOpenChange,
}: {
  listing: GetMarketplaceListing;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useTranslations('marketplace');
  const [amount, setAmount] = useState<string>(() => toCappedAmountString(Math.round(listing.price * 0.9)));
  const [message, setMessage] = useState('');
  const [error, setError] = useState<string | null>(null);
  const createOffer = useCreateOfferMutation(listing.id);
  const { showToast } = useToast();

  const handleSubmit = () => {
    setError(null);
    const parsed = Number(amount);

    if (!Number.isFinite(parsed) || parsed < 0) {
      setError(t('enterValidAmount'));
      return;
    }
    if (parsed > MAX_MARKETPLACE_PRICE) {
      setError(t('enterAmountUpTo', { max: formatPrice(MAX_MARKETPLACE_PRICE, listing.currency) }));
      return;
    }

    createOffer.mutate(
      { amount: parsed, message: message.trim() || undefined },
      {
        onSuccess: () => {
          showToast({ title: t('offerSent'), type: 'success' });
          onOpenChange(false);
          setMessage('');
        },
        onError: (err) => setError(err instanceof Error ? err.message : t('failedToSendOffer')),
      },
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md rounded-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <AmanahIcon size={24} label={t('offers')} className="h-9 w-9 rounded-full bg-primary/10 text-primary">
              <Handshake />
            </AmanahIcon>
            {t('makeOfferTitle')}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <div className="rounded-xl bg-muted/40 p-3">
            <p className="line-clamp-1 text-sm font-medium text-foreground">{listing.title}</p>
            <p className="text-xs text-muted-foreground">
              {t('askingPrice', { price: formatPrice(listing.price, listing.currency) })}
            </p>
          </div>

          <div>
            <AmanahInput
              label={t('offerAmount')}
              type="text"
              inputMode="decimal"
              autoComplete="off"
              value={amount}
              onChange={(e) => {
                const next = sanitizeAmountInput(e.target.value);
                if (next !== null) setAmount(next);
              }}
              leadingElement={
                <span className="text-sm font-medium text-muted-foreground">
                  {currencySymbol(listing.currency)}
                </span>
              }
            />

            <div className="mt-2 flex flex-wrap gap-2">
              {SUGGESTED_DISCOUNTS.map((factor) => {
                const suggestion = Math.round(listing.price * factor);
                return (
                  <AmanahButton
                    key={factor}
                    type="button"
                    variant="outline"
                    size="small"
                    onClick={() => setAmount(toCappedAmountString(suggestion))}
                    className="min-h-0 rounded-full px-3 py-1.5 text-xs font-medium hover:bg-primary/10">
                    {formatPrice(suggestion, listing.currency)}
                  </AmanahButton>
                );
              })}
            </div>
          </div>

          <AmanahTextarea
            label={t('offerMessageOptional')}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            rows={3}
            placeholder={t('offerMessagePlaceholder')}
            className="min-h-0 resize-none"
          />

          <p className="flex items-start gap-1.5 rounded-xl bg-muted/40 px-3 py-2 text-[11px] text-muted-foreground">
            <Coins className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            {t('offerCashDisclaimer')}
          </p>

          {error && <p className="text-sm font-medium text-destructive">{error}</p>}

          <AmanahButton
            type="button"
            variant="primary"
            fullWidth
            loading={createOffer.isPending}
            onClick={handleSubmit}
            className="rounded-full">
            {t('sendOffer')}
          </AmanahButton>
        </div>
      </DialogContent>
    </Dialog>
  );
}