'use client';

import { useState } from 'react';
import { Flag } from 'lucide-react';
import { useToast } from '@/hooks/useToast';
import { REPORT_REASON_LABEL_KEYS } from '@/constants/reportReasonLabels';
import { ReportReason, ReportTargetType } from '@/types/definitions';
import { useTranslations } from 'next-intl';

interface Channel {
  id: number;
  name: string;
  handle: string;
  about: string | null;
  avatar: string | null;
  banner: string | null;
  owner: {
    id: string;
    name: string;
    username: string | null;
    image: string | null;
  };
  subscriberCount: number;
  videoCount: number;
  createdAt: string;
  isSubscribed: boolean;
}

export function ReportChannelButton({ channel }: { channel: Channel }) {
  const t = useTranslations('channels');
  const tCommon = useTranslations('common');
  const tVideos = useTranslations('videos');
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('SPAM');
  const [description, setDescription] = useState('');
  const [loading, setLoading] = useState(false);
  const { showToast } = useToast();

  async function submitReport() {
    setLoading(true);

    const res = await fetch('/api/reports', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        targetType: ReportTargetType.CHANNEL,
        targetId: channel.id,
        reason,
        description,
      }),
    });

    setLoading(false);

    if (res.ok) {
      showToast({ type: 'success', title: t('reportSubmitted') });
      setOpen(false);
    } else {
      const data = await res.json();
      showToast({ type: 'error', title: data.error || tCommon('somethingWentWrong') });
    }
  }

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="flex items-center gap-2 rounded-lg border border-border bg-card px-6 py-2.5 text-sm font-medium text-foreground transition-colors hover:bg-accent hover:text-white">
        <Flag className="h-4 w-4" />
        {t('report')}
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="w-96 rounded bg-background p-4">
            <h3 className="mb-2 font-semibold">{t('reportChannel')}</h3>

            <select
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="mb-2 w-full border bg-background p-2">
              {Object.values(ReportReason).map((r) => (
                <option key={r} value={r} className="bg-background">
                  {tVideos(REPORT_REASON_LABEL_KEYS[r])}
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
              <button onClick={() => setOpen(false)}>{tCommon('cancel')}</button>
              <button onClick={submitReport} disabled={loading} className="bg-red-600 px-4 py-1 text-white">
                {tCommon('submit')}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
