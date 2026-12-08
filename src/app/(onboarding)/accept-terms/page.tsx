'use client';

import React, { Suspense, useCallback, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { AuthCheckbox, AuthPrimaryButton } from '@/components/shared/auth';
import { useToast } from '@/hooks/useToast';

/** Only same-site relative paths, so `?from=` can't be used as an open redirect. */
function safeDestination(from: string | null): string {
  return from && from.startsWith('/') && !from.startsWith('//') ? from : '/feed';
}

function AcceptTerms() {
  const t = useTranslations('auth');
  const router = useRouter();
  const destination = safeDestination(useSearchParams()?.get('from') ?? null);
  const { showToast } = useToast();
  const [accepted, setAccepted] = useState(false);
  const [saving, setSaving] = useState(false);

  const handleContinue = useCallback(async () => {
    if (!accepted) {
      showToast({ type: 'error', title: t('mustAgreeTerms') });
      return;
    }
    setSaving(true);
    try {
      const res = await fetch('/api/users/me/terms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accepted: true }),
      });
      if (!res.ok) throw new Error('save failed');
      router.replace(destination);
      router.refresh();
    } catch {
      showToast({ type: 'error', title: t('termsGateError') });
      setSaving(false);
    }
  }, [accepted, destination, router, showToast, t]);

  return (
    <div className="mx-auto max-w-xl">
      <h1 className="mb-2 text-2xl font-bold">{t('termsGateTitle')}</h1>
      <p className="mb-6 text-sm text-muted-foreground">{t('termsGateDescription')}</p>
      <div className="mb-6">
        <AuthCheckbox
          checked={accepted}
          onChange={() => setAccepted((prev) => !prev)}
          ariaLabel={t('agreeTermsAria')}
          label={
            <span>
              {t('agreeTermsPrefix')}{' '}
              <Link href="/terms" target="_blank" rel="noopener noreferrer" className="text-[#5fa0fa] hover:underline">
                {t('terms')}
              </Link>{' '}
              {t('and')}{' '}
              <Link
                href="/privacy-policy"
                target="_blank"
                rel="noopener noreferrer"
                className="text-[#5fa0fa] hover:underline">
                {t('privacyPolicy')}
              </Link>
            </span>
          }
        />
      </div>
      <AuthPrimaryButton onClick={handleContinue} isDisabled={saving} className="h-11">
        {t('termsGateContinue')}
      </AuthPrimaryButton>
    </div>
  );
}

export default function Page() {
  return (
    <Suspense>
      <AcceptTerms />
    </Suspense>
  );
}
