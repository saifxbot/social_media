'use client';

import { useState } from 'react';
import { useSession } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import { Flag } from 'lucide-react';
import { useToast } from '@/hooks/useToast';
import { useTranslations } from 'next-intl';
import { REPORT_REASON_LABEL_KEYS } from '@/constants/reportReasonLabels';
import { ReportReason, ReportTargetType } from '@/types/definitions';

export function ReportVideoDialog({
  videoId,
  isOpen,
  onClose,
}: {
  videoId: number;
  isOpen: boolean;
  onClose: () => void;
}) {
  const [reason, setReason] = useState('SPAM');
  const [description, setDescription] = useState('');
  const [loading, setLoading] = useState(false);
  const { showToast } = useToast();
  const t = useTranslations('videos');

  async function submitReport() {
    setLoading(true);

    const res = await fetch('/api/reports', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        targetType: ReportTargetType.VIDEO,
        targetId: videoId,
        reason,
        description,
      }),
    });

    setLoading(false);

    if (res.ok) {
      showToast({ type: 'success', title: t('reportSubmitted') });
      onClose();
    } else {
      const data = await res.json();
      showToast({ type: 'error', title: data.error || t('somethingWentWrong') });
    }
  }

  if (!isOpen) return null;

  return (
    <div
      className="animate-fade-in fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
      onClick={(e) => e.stopPropagation()}>
      <div className="w-full max-w-md space-y-4 rounded-2xl border border-border bg-card p-6 text-left shadow-2xl">
        <div>
          <h3 className="text-lg font-semibold text-foreground">{t('reportVideo')}</h3>
          <p className="mt-1 text-sm text-muted-foreground">{t('reportVideoDescription')}</p>
        </div>

        <div className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">{t('reason')}</label>
            <select
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20">
              {Object.values(ReportReason).map((r) => (
                <option key={r} value={r} className="bg-background">
                  {t(REPORT_REASON_LABEL_KEYS[r])}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">
              {t('additionalDetails')}
            </label>
            <textarea
              placeholder={t('provideContext')}
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
            />
          </div>
        </div>

        <div className="flex justify-end gap-2.5 border-t border-border pt-2">
          <button
            onClick={onClose}
            className="rounded-full px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-slate-100 dark:hover:bg-slate-800">
            {t('cancel')}
          </button>
          <button
            onClick={submitReport}
            disabled={loading}
            className="rounded-full bg-red-600 px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-red-700 disabled:opacity-50">
            {t('submit')}
          </button>
        </div>
      </div>
    </div>
  );
}

export function ReportVideoButton({ videoId }: { videoId: number }) {
  const t = useTranslations('videos');
  const { data: session } = useSession();
  const router = useRouter();
  const [open, setOpen] = useState(false);

  const handleReportClick = () => {
    if (!session) {
      router.push('/login');
      return;
    }
    setOpen(true);
  };

  return (
    <>
      <button
        onClick={handleReportClick}
        className="flex items-center gap-2 rounded-full bg-slate-100 px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700">
        <Flag className="h-4 w-4" />
        {t('report')}
      </button>

      <ReportVideoDialog videoId={videoId} isOpen={open} onClose={() => setOpen(false)} />
    </>
  );
}
