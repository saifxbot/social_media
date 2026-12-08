'use client';

import { useState } from 'react';
import { useSession } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import { useToast } from '@/hooks/useToast';
import { useTranslations } from 'next-intl';
import { REPORT_REASON_LABEL_KEYS } from '@/constants/reportReasonLabels';
import { ReportReason } from '@/types/definitions';
import { useReportVideoCommentMutation } from '../mutations/useReportVideoCommentMutation';

export function ReportVideoCommentButton({ commentId, onMenuClose }: { commentId: number; onMenuClose?: () => void }) {
  const { data: session } = useSession();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('SPAM');
  const [description, setDescription] = useState('');
  const [loading, setLoading] = useState(false);
  const { showToast } = useToast();
  const reportComment = useReportVideoCommentMutation();
  const t = useTranslations('videos');

  const handleReportClick = () => {
    if (!session) {
      router.push('/login');
      return;
    }
    setOpen(true);
  };

  async function submitReport() {
    setLoading(true);

    reportComment.mutate(
      {
        commentId,
        reason,
        description,
      },
      {
        onSuccess: () => {
          setLoading(false);
          showToast({ type: 'success', title: t('reportSubmitted') });
          setOpen(false);
          onMenuClose?.();
        },
        onError: (error) => {
          setLoading(false);
          showToast({ type: 'error', title: error?.message ?? t('somethingWentWrong') });
          setOpen(false);
          onMenuClose?.();
        },
      },
    );
  }

  return (
    <>
      <button
        onClick={handleReportClick}
        className="w-full px-4 py-2 text-left text-sm text-foreground transition-colors hover:bg-accent">
        {t('report')}
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="w-96 rounded bg-background p-4">
            <h3 className="mb-2 font-semibold">{t('report')}</h3>

            <select
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="mb-2 w-full border bg-background p-2">
              {Object.values(ReportReason).map((r) => (
                <option key={r} value={r} className="bg-background">
                  {t(REPORT_REASON_LABEL_KEYS[r])}
                </option>
              ))}
            </select>

            <textarea
              placeholder={t('additionalDetails')}
              className="mb-2 w-full border bg-background p-2"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />

            <div className="flex justify-end gap-2">
              <button onClick={() => setOpen(false)}>{t('cancel')}</button>
              <button onClick={submitReport} disabled={loading} className="bg-red-600 px-4 py-1 text-white">
                {t('submit')}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
