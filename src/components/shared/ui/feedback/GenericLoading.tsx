'use client';

import SvgLoading from '@/svg_components/Loading';
import { useTranslations } from 'next-intl';
import React from 'react';

export function GenericLoading({ children }: { children?: React.ReactNode }) {
  const t = useTranslations('common');
  return (
    <div className="mt-6 flex flex-col items-center gap-5">
      <div>
        <SvgLoading className="h-12 w-12 animate-spin stroke-foreground" />
      </div>
      <p className="text-lg">{children || t('loadingPage')}</p>
    </div>
  );
}
