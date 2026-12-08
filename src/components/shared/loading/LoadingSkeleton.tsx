'use client';

import type { ReactNode } from 'react';
import { useTranslations } from 'next-intl';

/** Announce one loading message, rather than every decorative placeholder. */
export function LoadingSkeleton({ children, className }: { children: ReactNode; className?: string }) {
  const t = useTranslations('common');

  return (
    <div role="status" aria-live="polite" aria-busy="true" className={className}>
      <span className="sr-only">{t('loading')}</span>
      <div aria-hidden="true">{children}</div>
    </div>
  );
}
