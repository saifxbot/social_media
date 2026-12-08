'use client';

import { useState } from 'react';
import { Flag } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { AmanahButton, AmanahIcon, AmanahTextarea } from '@/components/shared/amanah';
import { useToast } from '@/hooks/useToast';
import { ReportError, useReportMutation } from '@/hooks/useReportMutation';
import { ReportReason, type ReportTargetType } from '@/types/definitions';

const REASONS = Object.values(ReportReason);

/**
 * Generic "Report" dialog for any ReportTargetType (comments, users, ...), posting to
 * /api/reports (checklist item 5). The marketplace keeps its own wording in
 * ReportListingDialog; everything else should use this.
 */
export function ReportDialog({
  targetType,
  targetId,
  title,
  open,
  onOpenChange,
  onSubmitted,
}: {
  targetType: ReportTargetType;
  targetId: string | number;
  /** Dialog heading, e.g. "Report comment". */
  title: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmitted?: () => void;
}) {
  const t = useTranslations('reports');
  const tCommon = useTranslations('common');
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [description, setDescription] = useState('');
  const [error, setError] = useState<string | null>(null);
  const report = useReportMutation();
  const { showToast } = useToast();

  const close = () => {
    onOpenChange(false);
    setReason(null);
    setDescription('');
    setError(null);
  };

  const handleSubmit = () => {
    setError(null);
    if (!reason) {
      setError(t('pickReason'));
      return;
    }

    report.mutate(
      { targetType, targetId, reason, description: description.trim() || undefined },
      {
        onSuccess: () => {
          onSubmitted?.();
          showToast({ title: t('submitted'), type: 'success' });
          close();
        },
        onError: (err) => {
          if (err instanceof ReportError && err.status === 409) {
            showToast({ title: t('alreadyReported'), type: 'success' });
            close();
            return;
          }
          setError(t('failed'));
        },
      },
    );
  };

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? onOpenChange(true) : close())}>
      <DialogContent className="max-w-md rounded-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <AmanahIcon
              size={24}
              label={tCommon('report')}
              className="h-9 w-9 rounded-full bg-destructive/10 text-destructive">
              <Flag />
            </AmanahIcon>
            {title}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5" role="radiogroup" aria-label={t('reason')}>
            {REASONS.map((value) => (
              <AmanahButton
                key={value}
                type="button"
                variant="ghost"
                role="radio"
                aria-checked={reason === value}
                onClick={() => setReason(value)}
                className={
                  reason === value
                    ? 'min-h-0 w-full justify-start rounded-xl border border-primary bg-primary/5 px-3 py-2.5 text-left text-sm font-medium text-primary'
                    : 'min-h-0 w-full justify-start rounded-xl border border-border bg-card px-3 py-2.5 text-left text-sm hover:bg-muted/50'
                }>
                {t(`reason_${value}`)}
              </AmanahButton>
            ))}
          </div>

          <AmanahTextarea
            label={t('detailsOptional')}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={3}
            maxLength={1000}
            placeholder={t('detailsPlaceholder')}
            className="min-h-0 resize-none"
          />

          {error && <p className="text-sm font-medium text-destructive">{error}</p>}

          <AmanahButton
            type="button"
            variant="danger"
            fullWidth
            loading={report.isPending}
            onClick={handleSubmit}
            className="rounded-full">
            {t('submit')}
          </AmanahButton>
        </div>
      </DialogContent>
    </Dialog>
  );
}
