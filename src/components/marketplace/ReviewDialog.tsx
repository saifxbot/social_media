'use client';

import { useState } from 'react';
import { Star } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { GetMarketplaceDeal } from '@/types/definitions';
import { useSubmitReviewMutation } from '@/features/marketplace/hooks/useDealQueries';
import { useToast } from '@/hooks/useToast';
import { AmanahButton, AmanahTextarea, AmanahIcon } from '@/components/shared/amanah';
import { StarRatingInput } from './StarRating';
import { useTranslations } from 'next-intl';

/** Rates the other party after a completed deal. One review per person per deal. */
export function ReviewDialog({
  deal,
  open,
  onOpenChange,
  onSubmitted,
}: {
  deal: GetMarketplaceDeal;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Fires once the review is saved, so callers can drop their "rate this" prompt. */
  onSubmitted?: () => void;
}) {
  const [stars, setStars] = useState(5);
  const [comment, setComment] = useState('');
  const [error, setError] = useState<string | null>(null);
  const t = useTranslations('marketplace');
  const submitReview = useSubmitReviewMutation();
  const { showToast } = useToast();

  // A buyer rates the seller, and vice versa.
  const ratee = deal.viewerRole === 'BUYER' ? deal.seller : deal.buyer;
  const rateeRoleKey = deal.viewerRole === 'BUYER' ? 'sellerRole' : 'buyer';

  const starHints = [
    '',
    t('starHintPoor'),
    t('starHintNotGreat'),
    t('starHintOkay'),
    t('starHintGood'),
    t('starHintExcellent'),
  ] as const;

  const handleSubmit = () => {
    setError(null);

    submitReview.mutate(
      { dealId: deal.id, stars, comment: comment.trim() || undefined },
      {
        onSuccess: () => {
          showToast({ title: t('reviewPosted'), type: 'success' });
          onOpenChange(false);
          onSubmitted?.();
        },
        onError: (err) => setError(err instanceof Error ? err.message : t('failedToSaveReview')),
      },
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md rounded-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <AmanahIcon
              size={24}
              label={t('rateName', { name: ratee.name })}
              className="h-9 w-9 rounded-full bg-amber-400/10 text-amber-500"
            >
              <Star />
            </AmanahIcon>
            {t('rateName', { name: ratee.name })}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            {t('rateAsRole', {
              name: ratee.name,
              role: t(rateeRoleKey),
              title: deal.listing.title,
            })}
          </p>

          <div className="flex flex-col items-center gap-2 rounded-xl bg-muted/40 py-4">
            <StarRatingInput value={stars} onChange={setStars} />
            <span className="text-xs font-semibold text-muted-foreground">{starHints[stars]}</span>
          </div>

          <AmanahTextarea
            label={t('commentOptional')}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            rows={3}
            placeholder={t('reviewPlaceholder')}
            className="min-h-0 resize-none"
          />

          {error && <p className="text-sm font-medium text-destructive">{error}</p>}

          <AmanahButton
            type="button"
            variant="primary"
            fullWidth
            loading={submitReview.isPending}
            onClick={handleSubmit}
            className="rounded-full">
            {t('postReview')}
          </AmanahButton>
        </div>
      </DialogContent>
    </Dialog>
  );
}