'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { MouseEvent } from 'react';
import { Download, Instagram, Send, Share2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { SHARE_METHOD } from '@/lib/analytics-events';
import type { ShareMethod } from '@/lib/analytics-events';

const buttonClass =
  'flex items-center justify-center gap-2 rounded-lg border border-border px-3 py-3 text-sm text-foreground hover:bg-accent disabled:opacity-50';

export function ShareExtras({
  url,
  title,
  onShare,
}: {
  url: string;
  title: string;
  onShare?: (method: ShareMethod) => void;
}) {
  const t = useTranslations('videos');
  const [card, setCard] = useState<{ blob: Blob; url: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const active = useRef(false);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);
  useEffect(
    () => () => {
      if (card) URL.revokeObjectURL(card.url);
    },
    [card],
  );

  const createImage = useCallback(async () => {
    setBusy(true);
    setMessage('');
    try {
      const { createShareCard } = await import('@/lib/share-card');
      const blob = await createShareCard(title, url, t('shareScan'));
      if (active.current) setCard({ blob, url: URL.createObjectURL(blob) });
    } catch {
      if (active.current) setMessage(t('shareImageFailed'));
    } finally {
      if (active.current) setBusy(false);
    }
  }, [title, url, t]);

  const share = useCallback(
    async (event: MouseEvent<HTMLButtonElement>) => {
      const image = event.currentTarget.dataset.image === 'true';
      setMessage('');
      try {
        if (image && card) {
          const file = new File([card.blob], 'amanah-story.png', { type: 'image/png' });
          if (!navigator.canShare?.({ files: [file] })) {
            setMessage(t('shareImageHelp'));
            return;
          }
          await navigator.share({ files: [file] });
        } else {
          await navigator.share({ title, url });
        }
        onShare?.(SHARE_METHOD.NATIVE_SHARE);
      } catch (error) {
        if (error instanceof Error && error.name === 'AbortError') return;
        if (active.current) setMessage(t('shareUnavailable'));
      }
    },
    [card, title, url, onShare, t],
  );
  const trackTelegram = useCallback(() => onShare?.(SHARE_METHOD.OTHER), [onShare]);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        <a
          href={`https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(title)}`}
          target="_blank"
          rel="noopener noreferrer"
          onClick={trackTelegram}
          className={buttonClass}>
          <Send className="h-4 w-4 shrink-0" /> Telegram
        </a>
        {typeof navigator.share === 'function' && (
          <button type="button" onClick={share} className={buttonClass}>
            <Share2 className="h-4 w-4 shrink-0" />
            {t('shareMore')}
          </button>
        )}
      </div>
      <div className="space-y-3 border-t border-border pt-4">
        <button type="button" disabled={busy} onClick={createImage} className={`${buttonClass} w-full`}>
          <Instagram className="h-5 w-5 shrink-0" />
          {busy ? t('shareCreating') : t('shareAsImage')}
        </button>
        {card && (
          <div className="space-y-3">
            <img src={card.url} alt={t('sharePreview')} className="mx-auto w-36 rounded-lg" />
            <p className="text-sm text-muted-foreground">{t('shareImageHelp')}</p>
            <div className="flex flex-wrap gap-2">
              <a href={card.url} download="amanah-story.png" className={buttonClass}>
                <Download className="h-4 w-4" />
                {t('shareDownload')}
              </a>
              {typeof navigator.share === 'function' && (
                <button type="button" data-image="true" onClick={share} className={buttonClass}>
                  {t('shareImage')}
                </button>
              )}
            </div>
          </div>
        )}
      </div>
      <p role="status" className="text-sm text-muted-foreground">
        {message}
      </p>
    </div>
  );
}
