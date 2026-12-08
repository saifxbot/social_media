'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { AuthPrimaryButton } from '@/components/shared/auth';
import { InterestPicker } from '@/components/interests/InterestPicker';
import { useToast } from '@/hooks/useToast';
import { MAX_INTERESTS, MIN_ONBOARDING_INTERESTS } from '@/lib/interests/catalog';

/** Only same-site relative paths, so `?from=` can't be used as an open redirect. */
function safeDestination(from: string | null): string {
  return from && from.startsWith('/') && !from.startsWith('//') ? from : '/feed';
}

function InterestsOnboarding() {
  const t = useTranslations('interests');
  const tCommon = useTranslations('common');
  const router = useRouter();
  const destination = safeDestination(useSearchParams()?.get('from') ?? null);
  const { showToast } = useToast();

  const [selected, setSelected] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/users/me/interests')
      .then((r) => (r.ok ? r.json() : null))
      .then((interestData) => {
        if (cancelled) return;
        if (interestData?.onboarded) {
          router.replace(destination);
          return;
        }
        setSelected(interestData?.interests ?? []);
        setReady(true);
      })
      .catch(() => !cancelled && setReady(true));
    return () => {
      cancelled = true;
    };
  }, [router, destination]);

  const finish = useCallback(
    async (interests: string[]) => {
      setSaving(true);
      try {
        const res = await fetch('/api/users/me/interests', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ interests }),
        });
        if (!res.ok) throw new Error('interests');
        router.replace(destination);
      } catch {
        showToast({ type: 'error', title: t('saveFailed') });
        setSaving(false);
      }
    },
    [destination, router, showToast, t],
  );

  const remaining = Math.max(0, MIN_ONBOARDING_INTERESTS - selected.length);
  const canContinue = remaining === 0 && !saving;

  if (!ready) {
    return (
      <div className="flex justify-center py-24">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-[#5FA0FA] border-t-transparent" />
      </div>
    );
  }

  return (
    <>
      <h1 className="text-2xl font-bold">{t('title')}</h1>
      <p className="mb-8 mt-2 text-sm text-[#8e8e93]">
        {t('subtitle', { min: MIN_ONBOARDING_INTERESTS })}
      </p>

      <InterestPicker selected={selected} onChange={setSelected} />

      <div className="fixed inset-x-0 bottom-0 border-t border-border bg-white/95 px-6 py-4 backdrop-blur dark:bg-[#132032]/95">
        <div className="mx-auto flex w-full max-w-4xl items-center justify-between gap-4">
          <span className="text-sm text-[#8e8e93]">
            {remaining > 0 ? t('pickMore', { count: remaining }) : t('selectedCount', { count: selected.length })}
            {selected.length >= MAX_INTERESTS && ` · ${t('maxReached', { max: MAX_INTERESTS })}`}
          </span>
          <div className="flex items-center gap-4">
            <button
              type="button"
              disabled={saving}
              onClick={() => finish([])}
              className="text-sm font-medium text-[#5fa0fa] hover:underline disabled:opacity-50">
              {t('skip')}
            </button>
            <div className="w-40">
              <AuthPrimaryButton onClick={() => finish(selected)} isDisabled={!canContinue} className="h-11">
                {saving ? tCommon('saving') : tCommon('continue')}
              </AuthPrimaryButton>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

export default function InterestsOnboardingPage() {
  return (
    <Suspense fallback={null}>
      <InterestsOnboarding />
    </Suspense>
  );
}
