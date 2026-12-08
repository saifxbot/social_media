'use client';

import { useState } from 'react';
import { ChevronDown, ShieldCheck } from 'lucide-react';
import { cn } from '@/lib/cn';
import { useTranslations } from 'next-intl';

/**
 * Cash-on-meetup safety guidance, shown on every listing a buyer does not own.
 *
 * Since the app never handles money there is no purchase protection to fall back on,
 * so the advice that keeps people safe has to be in front of them at the point of contact.
 */
const TIP_KEYS = ['safetyTip1', 'safetyTip2', 'safetyTip3', 'safetyTip4', 'safetyTip5'] as const;

export function SafetyTips({ className }: { className?: string }) {
  const t = useTranslations('marketplace');
  const [open, setOpen] = useState(false);

  return (
    <div className={cn('rounded-xl border border-border/60 bg-muted/30', className)}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center gap-2 px-3 py-2.5 text-left">
        <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
        <span className="flex-1 text-xs font-semibold text-foreground">{t('safetyTipsTitle')}</span>
        <ChevronDown
          className={cn('h-4 w-4 shrink-0 text-muted-foreground transition-transform', open && 'rotate-180')}
        />
      </button>

      {open && (
        <ul className="space-y-1.5 px-3 pb-3 pl-9">
          {TIP_KEYS.map((key) => (
            <li key={key} className="list-disc text-[11px] leading-relaxed text-muted-foreground">
              {t(key)}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
