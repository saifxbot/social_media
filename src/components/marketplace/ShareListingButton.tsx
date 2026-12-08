'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Share2 } from 'lucide-react';
import { cn } from '@/lib/cn';
import { useToast } from '@/hooks/useToast';
import { useTranslations } from 'next-intl';

async function copyToClipboard(value: string) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(value);
    return;
  }

  const textArea = document.createElement('textarea');
  textArea.value = value;
  textArea.setAttribute('readonly', '');
  textArea.style.position = 'fixed';
  textArea.style.opacity = '0';
  document.body.appendChild(textArea);
  textArea.select();

  const copied = document.execCommand('copy');
  textArea.remove();
  if (!copied) throw new Error('COPY_FAILED');
}

/**
 * Shares a listing. Uses the native share sheet where the browser has one (which is
 * what puts WhatsApp in reach on mobile) and falls back to copying the link.
 */
export function ShareListingButton({
  listingId,
  title,
  className,
}: {
  listingId: number;
  title: string;
  className?: string;
}) {
  const t = useTranslations('marketplace');
  const [copied, setCopied] = useState(false);
  const shareInProgressRef = useRef(false);
  const copiedToastVisibleRef = useRef(false);
  const copiedTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toastTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const { showToast } = useToast();

  useEffect(
    () => () => {
      if (copiedTimeoutRef.current) clearTimeout(copiedTimeoutRef.current);
      if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
    },
    [],
  );

  const showCopiedFeedback = useCallback(() => {
    setCopied(true);
    if (copiedTimeoutRef.current) clearTimeout(copiedTimeoutRef.current);
    copiedTimeoutRef.current = setTimeout(() => {
      setCopied(false);
      copiedTimeoutRef.current = null;
    }, 2000);

    if (copiedToastVisibleRef.current) return;
    copiedToastVisibleRef.current = true;
    showToast({ title: t('linkCopied'), type: 'success' });
    toastTimeoutRef.current = setTimeout(() => {
      copiedToastVisibleRef.current = false;
    }, 6000);
  }, [showToast, t]);

  const handleShare = useCallback(async () => {
    if (shareInProgressRef.current) return;
    shareInProgressRef.current = true;

    const url = `${window.location.origin}/marketplace/${listingId}`;

    if (navigator.share) {
      try {
        await navigator.share({ title, url });
        shareInProgressRef.current = false;
        return;
      } catch {
        // The user dismissed the sheet, or the browser refused — fall through to copying.
      }
    }

    try {
      await copyToClipboard(url);
      showCopiedFeedback();
    } catch {
      showToast({ title: t('couldNotCopyLink'), type: 'error' });
    } finally {
      shareInProgressRef.current = false;
    }
  }, [listingId, showCopiedFeedback, showToast, title, t]);

  return (
    <button
      type="button"
      title={t('shareListing')}
      onClick={handleShare}
      className={cn(
        'flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-border bg-card shadow-sm transition hover:bg-muted/60',
        className,
      )}>
      {copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Share2 className="h-4 w-4 text-foreground" />}
    </button>
  );
}
