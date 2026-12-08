'use client';

import { CircleActionsAlertInfo } from '@/svg_components';
import { RefreshCw } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useCallback } from 'react';

export function SomethingWentWrong({ onRetry }: { onRetry?: () => void | Promise<unknown> }) {
  const t = useTranslations('common');
  const handleRetry = useCallback(() => {
    if (onRetry) {
      Promise.resolve(onRetry()).catch(() => undefined);
      return;
    }
    window.location.reload();
  }, [onRetry]);

  return (
    <div className="mt-6 flex justify-center px-4" role="alert">
      <div className="w-full max-w-xl rounded-2xl border border-[var(--amanah-border)] bg-[var(--amanah-surface)] p-6 text-center shadow-[var(--amanah-shadow-1)]">
        <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-destructive/10">
          <CircleActionsAlertInfo className="stroke-destructive" width={24} height={24} />
        </span>
        <div className="mt-4">
          <p className="text-lg font-semibold text-foreground">{t('couldntLoadContent')}</p>
          <p className="mx-auto mt-1.5 max-w-sm text-sm leading-6 text-muted-foreground">
            {t('checkConnectionRetry')}
          </p>
        </div>
        <button
          type="button"
          onClick={handleRetry}
          className="mt-5 inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[var(--amanah-primary)] px-5 py-2.5 text-sm font-semibold text-white transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--amanah-primary)] focus-visible:ring-offset-2">
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          {t('tryAgain')}
        </button>
      </div>
    </div>
  );
}
