'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { AmanahButton, AmanahCard, AmanahTypography } from '@/components/shared/amanah';
import { useTranslations } from 'next-intl';

type Pixel = {
  id: string;
  name: string;
  publicKey: string;
  snippet: string;
  convertExample: unknown;
};

export default function AdsPixelPage() {
  const t = useTranslations('adsManager');
  const tCommon = useTranslations('common');
  const [pixel, setPixel] = useState<Pixel | null>(null);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch('/api/ads-manager/pixel');
    const json = await res.json();
    if (!res.ok) {
      setError(json.error || t('failedLoadPixel'));
      return;
    }
    setPixel(json.pixel);
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);

  async function copySnippet() {
    if (!pixel?.snippet) return;
    await navigator.clipboard.writeText(pixel.snippet);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <p className="text-sm text-muted-foreground">
        <Link href="/ads-manager" className="hover:underline">
          {t('title')}
        </Link>{' '}
        /{' '}
        <Link href="/ads-manager/account" className="hover:underline">
          {t('account')}
        </Link>{' '}
        / {t('pixel')}
      </p>
      <AmanahTypography as="h1" variant="heading" className="mt-1 text-2xl font-semibold">
        {t('conversionPixel')}
      </AmanahTypography>
      <AmanahTypography variant="body" muted className="mt-1">
        {t('pixelPageDescription')}
      </AmanahTypography>

      {error && (
        <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {pixel && (
        <div className="mt-6 space-y-4">
          <AmanahCard variant="outlined" className="p-5">
            <AmanahTypography variant="label" className="uppercase tracking-wide text-muted-foreground">
              {t('pixelPublicKey')}
            </AmanahTypography>
            <code className="mt-1 block break-all text-sm">{pixel.publicKey}</code>
          </AmanahCard>
          <AmanahCard variant="outlined" className="p-5">
            <div className="mb-2 flex items-center justify-between gap-2">
              <p className="text-sm font-semibold">{t('installSnippet')}</p>
              <AmanahButton variant="outline" size="small" onClick={() => void copySnippet()}>
                {copied ? tCommon('copied') : t('copy')}
              </AmanahButton>
            </div>
            <pre className="overflow-x-auto rounded-md bg-muted p-3 text-xs">{pixel.snippet}</pre>
          </AmanahCard>
          <AmanahCard variant="outlined" className="p-5 text-sm">
            <p className="font-semibold">{t('trackEvent')}</p>
            <pre className="mt-2 overflow-x-auto rounded-md bg-muted p-3 text-xs">{`amanahAds('track', 'PURCHASE', { value: 19.99, currency: 'USD' });`}</pre>
          </AmanahCard>
        </div>
      )}
    </div>
  );
}
