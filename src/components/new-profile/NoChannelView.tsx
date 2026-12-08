'use client';

import { motion, AnimatePresence } from 'framer-motion';
import Image from 'next/image';
import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useOverlayTriggerState } from 'react-stately';
import { Modal } from '@/components/shared/modals';
import { CreateChannelDialog } from '@/components/channel/CreateChannelDialog';

interface NoChannelViewProps {
  onChannelApproved?: (handle: string) => void;
  onStartChannel?: () => void;
}

export default function NoChannelView({ onChannelApproved, onStartChannel }: NoChannelViewProps) {
  const t = useTranslations('channels');
  const tCommon = useTranslations('common');
  const router = useRouter();
  const modalState = useOverlayTriggerState({});
  const [requestStatus, setRequestStatus] = useState<'loading' | 'pending' | 'approved' | 'rejected' | 'none'>(
    'loading',
  );
  const [rejectionReason, setRejectionReason] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/channels/my-request')
      .then((r) => r.json())
      .then((data) => {
        if (data.request?.status === 'PENDING') {
          setRequestStatus('pending');
        } else if (data.request?.status === 'APPROVED') {
          // The channel was created on approval. The parent only renders this
          // view when /api/channels/me found no channel, which means its data is
          // stale. Reload once (guarded) so the parent re-fetches and shows the
          // channel. The guard prevents an infinite reload loop.
          const handle = data.request?.handle ?? '';
          const reloadKey = `channel-approved-reloaded:${handle}`;
          if (typeof window !== 'undefined' && !sessionStorage.getItem(reloadKey)) {
            sessionStorage.setItem(reloadKey, '1');
            onChannelApproved?.(handle);
            window.location.reload();
            return;
          }
          // Already reloaded once and the channel still isn't visible — show a
          // friendly message instead of spinning forever.
          setRequestStatus('approved');
        } else if (data.request?.status === 'REJECTED') {
          setRequestStatus('rejected');
          setRejectionReason(data.request.rejectionReason ?? null);
        } else {
          setRequestStatus('none');
        }
      })
      .catch(() => setRequestStatus('none'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Loading spinner
  if (requestStatus === 'loading') {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      </div>
    );
  }

  // Approved but channel not yet visible after a reload — let the user retry.
  if (requestStatus === 'approved') {
    return (
      <div className="flex min-h-[60vh] items-center justify-center bg-background p-8">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="flex w-full max-w-sm flex-col items-center justify-center px-8 py-12 text-center">
          <div className="mb-6 flex h-16 w-16 items-center justify-center rounded-full bg-primary/10">
            <svg className="h-8 w-8 text-primary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
            </svg>
          </div>
          <h2 className="mb-2.5 text-xl font-semibold text-foreground">{t('channelIsReadyTitle')}</h2>
          <p className="mb-8 text-sm leading-relaxed text-muted-foreground">{t('channelIsReadyDescription')}</p>
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => window.location.reload()}
            className="inline-flex cursor-pointer items-center justify-center rounded-full border-[1.5px] border-primary/55 bg-transparent px-9 py-3 text-[0.9375rem] font-medium text-primary outline-none transition-all duration-200 hover:border-primary hover:bg-primary/5">
            {tCommon('refresh')}
          </motion.button>
        </motion.div>
      </div>
    );
  }

  // Under review
  if (requestStatus === 'pending') {
    return (
      <div className="flex min-h-[60vh] items-center justify-center bg-background p-8">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="flex w-full max-w-sm flex-col items-center justify-center px-8 py-12 text-center">
          <div className="mb-6 flex h-16 w-16 items-center justify-center rounded-full bg-primary/10">
            <svg className="h-8 w-8 text-primary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
              />
            </svg>
          </div>
          <h2 className="mb-2.5 text-xl font-semibold text-foreground">{t('requestUnderReviewTitle')}</h2>
          <p className="text-sm leading-relaxed text-muted-foreground">{t('requestUnderReviewDescription')}</p>
        </motion.div>
      </div>
    );
  }

  // No request or rejected — show the form launcher
  return (
    <div className="flex min-h-[60vh] items-center justify-center bg-background p-8">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="flex w-full max-w-sm flex-col items-center justify-center px-8 py-12 text-center">
        <div className="mb-6">
          <Image src="/images/Mask Group 5.png" alt="No Channel" width={150} height={150} unoptimized />
        </div>

        <h2 className="mb-2.5 text-xl font-semibold text-foreground">{t('noChannelYetTitle')}</h2>

        {requestStatus === 'rejected' && (
          <div className="mb-4 rounded-lg bg-red-500/10 px-4 py-3 text-sm text-red-500">
            {t('previousRequestRejected')}
            {rejectionReason ? `: ${rejectionReason}` : ''}
            {t('pleaseSubmitNewRequest')}
          </div>
        )}

        <p className="mb-8 max-w-[240px] text-sm leading-relaxed text-muted-foreground">
          {t('startCreatorJourney')}
        </p>

        <motion.button
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          onClick={() => modalState.open()}
          className="inline-flex cursor-pointer items-center justify-center rounded-full border-[1.5px] border-primary/55 bg-transparent px-9 py-3 text-[0.9375rem] font-medium text-primary outline-none transition-all duration-200 hover:border-primary hover:bg-primary/5">
          {requestStatus === 'rejected' ? t('resubmitRequest') : t('startYourChannel')}
        </motion.button>
      </motion.div>

      <AnimatePresence>
        {modalState.isOpen && (
          <Modal state={modalState} isKeyboardDismissDisabled>
            <CreateChannelDialog
              setShown={modalState.setOpen}
              onSuccess={() => {
                modalState.close();
                setRequestStatus('pending');
                onStartChannel?.();
                router.push('/feed');
              }}
            />
          </Modal>
        )}
      </AnimatePresence>
    </div>
  );
}
