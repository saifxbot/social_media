'use client';

import { useState } from 'react';
import { Flag } from 'lucide-react';
import { ReportReason } from '@prisma/client';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useReportListingMutation } from '@/features/marketplace/hooks/useListingLifecycle';
import { useToast } from '@/hooks/useToast';
import { AmanahButton, AmanahTextarea, AmanahIcon } from '@/components/shared/amanah';
import { useTranslations } from 'next-intl';

/** Wording aimed at what actually goes wrong on a marketplace, not a generic feed. */
const REASON_OPTIONS: { value: ReportReason; labelKey: string }[] = [
  { value: 'SCAM', labelKey: 'reportScam' },
  { value: 'SPAM', labelKey: 'reportSpam' },
  { value: 'OTHER', labelKey: 'reportProhibited' },
  { value: 'SEXUAL', labelKey: 'reportAdult' },
  { value: 'VIOLENCE', labelKey: 'reportWeapons' },
  { value: 'COPYRIGHT', labelKey: 'reportCounterfeit' },
  { value: 'HARASSMENT', labelKey: 'reportHarassment' },
];

export function ReportListingDialog({
  listingId,
  open,
  onOpenChange,
}: {
  listingId: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useTranslations('marketplace');
  const tCommon = useTranslations('common');
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [description, setDescription] = useState('');
  const [error, setError] = useState<string | null>(null);
  const reportListing = useReportListingMutation(listingId);
  const { showToast } = useToast();

  const handleSubmit = () => {
    setError(null);
    if (!reason) {
      setError(t('pickReason'));
      return;
    }

    reportListing.mutate(
      { reason, description: description.trim() || undefined },
      {
        onSuccess: () => {
          showToast({ title: t('reportSubmitted'), type: 'success' });
          onOpenChange(false);
        },
        onError: (err) => setError(err instanceof Error ? err.message : t('failedToSubmitReport')),
      },
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md rounded-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <AmanahIcon size={24} label={tCommon('report')} className="h-9 w-9 rounded-full bg-red-50 text-red-600 dark:bg-red-950/50 dark:text-red-400">
              <Flag />
            </AmanahIcon>
            {t('reportTitle')}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5">
            {REASON_OPTIONS.map((option) => (
              <AmanahButton
                key={option.value}
                type="button"
                variant="ghost"
                onClick={() => setReason(option.value)}
                className={
                  reason === option.value
                    ? 'min-h-0 w-full justify-start rounded-xl border border-primary bg-primary/5 px-3 py-2.5 text-left text-sm font-medium text-primary'
                    : 'min-h-0 w-full justify-start rounded-xl border border-border bg-card px-3 py-2.5 text-left text-sm hover:bg-muted/50'
                }>
                {t(option.labelKey)}
              </AmanahButton>
            ))}
          </div>

          <AmanahTextarea
            label={t('reportDetailsOptional')}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={3}
            placeholder={t('reportDetailsPlaceholder')}
            className="min-h-0 resize-none"
          />

          {error && <p className="text-sm font-medium text-destructive">{error}</p>}

          <AmanahButton
            type="button"
            variant="danger"
            fullWidth
            loading={reportListing.isPending}
            onClick={handleSubmit}
            className="rounded-full">
            {t('submitReport')}
          </AmanahButton>
        </div>
      </DialogContent>
    </Dialog>
  );
}
