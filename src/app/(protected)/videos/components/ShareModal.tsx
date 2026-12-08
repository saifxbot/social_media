'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { MouseEvent as ReactMouseEvent } from 'react';
import { createPortal } from 'react-dom';
import { usePreventScroll } from 'react-aria';
import { X, Check, Copy } from 'lucide-react';
import { SHARE_METHOD } from '@/lib/analytics-events';
import type { ShareMethod } from '@/lib/analytics-events';
import { useTranslations } from 'next-intl';
import { WhatsApp, TwitterX, FacebookCircle } from '@/svg_components';
import { ShareExtras } from './ShareExtras';

interface ShareModalProps {
  isOpen: boolean;
  onClose: () => void;
  onShare?: (method: ShareMethod) => void;
  videoUrl?: string;
  videoTitle?: string;
}

export function ShareModal({
  isOpen,
  onClose,
  onShare,
  videoUrl = 'https://example.com/video/123',
  videoTitle,
}: ShareModalProps) {
  const t = useTranslations('videos');
  const resolvedTitle = videoTitle ?? t('videoTitleFallback');
  const [copied, setCopied] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [copyError, setCopyError] = useState(false);
  const modalRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  usePreventScroll({ isDisabled: !isOpen });

  useEffect(() => {
    if (!isOpen) return undefined;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };

    const onPointerDown = (event: PointerEvent | MouseEvent) => {
      if (modalRef.current && !modalRef.current.contains(event.target as Node)) {
        onClose();
      }
    };

    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);

    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [isOpen, onClose]);

  const handleCopy = useCallback(async () => {
    setCopyError(false);
    try {
      await navigator.clipboard.writeText(videoUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
      onShare?.(SHARE_METHOD.COPY_LINK);
    } catch {
      setCopyError(true);
    }
  }, [videoUrl, onShare]);

  const shareToSocial = useCallback(
    (event: ReactMouseEvent<HTMLButtonElement>) => {
      const platform = event.currentTarget.dataset.platform as ShareMethod;
      const encodedUrl = encodeURIComponent(videoUrl);
      const encodedTitle = encodeURIComponent(resolvedTitle);

      const urls: Partial<Record<ShareMethod, string>> = {
        [SHARE_METHOD.WHATSAPP]: `https://wa.me/?text=${encodedTitle}%20${encodedUrl}`,
        [SHARE_METHOD.TWITTER]: `https://twitter.com/intent/tweet?url=${encodedUrl}&text=${encodedTitle}`,
        [SHARE_METHOD.FACEBOOK]: `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`,
      };

      const url = urls[platform];
      if (url) {
        window.open(url, '_blank', 'noopener,noreferrer,width=600,height=400');
        onShare?.(platform);
      }
    },
    [videoUrl, resolvedTitle, onShare],
  );

  if (!isOpen || !mounted) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={t('share')}>
      {/* Backdrop */}
      <button
        type="button"
        aria-label="Dismiss share modal"
        tabIndex={-1}
        className="absolute inset-0 h-full w-full cursor-default bg-black/50 backdrop-blur-sm"
        onClick={onClose}
      />

      {/* Modal — portaled to body so post overflow/transform cannot clip it */}
      <div
        ref={modalRef}
        className="relative z-10 max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-lg border border-border bg-card shadow-lg">
        <div className="flex items-center justify-between border-b border-border p-4">
          <h3 className="text-foreground">{t('share')}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('shareClose')}
            className="flex h-8 w-8 items-center justify-center rounded-full transition-colors hover:bg-accent">
            <X className="h-5 w-5 text-muted-foreground" />
          </button>
        </div>

        <div className="space-y-4 p-4">
          {/* Copy Link */}
          <div>
            <label htmlFor="share-link" className="mb-2 block text-sm text-muted-foreground">
              {t('shareLink')}
            </label>
            <div className="flex gap-2">
              <input
                id="share-link"
                type="text"
                value={videoUrl}
                readOnly
                className="min-w-0 flex-1 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-blue-500 focus:outline-none dark:border-gray-700 dark:bg-gray-800 dark:text-white"
              />
              <button
                type="button"
                onClick={handleCopy}
                aria-label={copied ? t('copied') : t('copy')}
                className="flex items-center gap-2 rounded-lg bg-[#5FA0FA] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-blue-500">
                {copied ? (
                  <>
                    <Check className="h-4 w-4" />
                    <span className="hidden sm:inline">{t('copied')}</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" />
                    <span className="hidden sm:inline">{t('copy')}</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Social Share Options */}
          <div>
            <p className="mb-2 block text-sm text-muted-foreground">{t('shareTo')}</p>
            <div className="grid grid-cols-3 gap-2 sm:gap-3">
              <button
                type="button"
                data-platform={SHARE_METHOD.WHATSAPP}
                onClick={shareToSocial}
                className="flex min-w-0 flex-col items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-gray-200 bg-white px-2 py-3 text-center text-gray-900 transition-colors hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-800 dark:text-white dark:hover:bg-gray-700 sm:flex-row">
                <WhatsApp className="h-5 w-5 shrink-0" />
                <span className="text-xs sm:text-sm">WhatsApp</span>
              </button>

              <button
                type="button"
                data-platform={SHARE_METHOD.TWITTER}
                onClick={shareToSocial}
                className="flex min-w-0 flex-col items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-gray-200 bg-white px-2 py-3 text-center text-gray-900 transition-colors hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-800 dark:text-white dark:hover:bg-gray-700 sm:flex-row">
                <TwitterX className="h-5 w-5 shrink-0" />
                <span className="text-xs sm:text-sm">X</span>
              </button>

              <button
                type="button"
                data-platform={SHARE_METHOD.FACEBOOK}
                onClick={shareToSocial}
                className="flex min-w-0 flex-col items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-gray-200 bg-white px-2 py-3 text-center text-gray-900 transition-colors hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-800 dark:text-white dark:hover:bg-gray-700 sm:flex-row">
                <FacebookCircle className="h-5 w-5 shrink-0" />
                <span className="text-xs sm:text-sm">Facebook</span>
              </button>
            </div>
          </div>
          {copyError && (
            <p role="status" className="text-sm text-muted-foreground">
              {t('shareCopyFailed')}
            </p>
          )}
          <ShareExtras key={`${videoUrl}:${resolvedTitle}`} url={videoUrl} title={resolvedTitle} onShare={onShare} />
        </div>
      </div>
    </div>,
    document.body,
  );
}
