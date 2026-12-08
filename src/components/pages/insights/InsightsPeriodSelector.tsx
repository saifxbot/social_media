'use client';

import { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { AmanahButton, AmanahMenu, AmanahMenuItem, AmanahMenuSeparator } from '@/components/shared/amanah';
import { useTranslations } from 'next-intl';
import {
formatInsightsPeriodLabel,
  formatInsightsPeriodRange,
  INSIGHTS_PERIOD_OPTIONS,
  type InsightsPeriodParam,
} from '@/lib/analytics/insights-period';

type InsightsPeriodSelectorProps = {
  value: InsightsPeriodParam;
  onChange: (period: InsightsPeriodParam) => void;
};

export function InsightsPeriodSelector({ value, onChange }: InsightsPeriodSelectorProps) {
  const t = useTranslations('pages');
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [open]);

  const handleSelect = (period: InsightsPeriodParam) => {
    onChange(period);
    setOpen(false);
  };

  return (
    <div ref={containerRef} className="relative">
      <AmanahButton
        variant="outline"
        size="small"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="listbox"
        trailingIcon={<ChevronDown className={`h-3.5 w-3.5 transition ${open ? 'rotate-180' : ''}`} />}
        className="!min-h-0 !py-2">
        {formatInsightsPeriodLabel(value)}
      </AmanahButton>

      {open && (
        <AmanahMenu
          fullWidth
          role="listbox"
          aria-label={t('selectTimePeriod')}
          className="absolute right-0 z-50 mt-2 w-72">
          <ul className="max-h-80 overflow-y-auto py-1">
            {INSIGHTS_PERIOD_OPTIONS.map((option) => {
              const selected = value === option.value;
              return (
                <li key={option.value}>
                  <AmanahMenuItem
                    role="option"
                    aria-selected={selected}
                    selected={selected}
                    onClick={() => handleSelect(option.value)}
                    trailing={
                      <span
                        className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                          selected ? 'border-primary bg-primary' : 'border-muted-foreground/40'
                        }`}>
                        {selected && <span className="h-1.5 w-1.5 rounded-full bg-primary-foreground" />}
                      </span>
                    }
                    className="!px-4 !py-2.5">
                    <p className="text-sm font-medium text-foreground">{option.title}</p>
                    <p className="text-xs text-muted-foreground">{formatInsightsPeriodRange(option.value)}</p>
                  </AmanahMenuItem>
                </li>
              );
            })}
          </ul>

          <AmanahMenuSeparator className="!my-0" />
          <div className="py-1">
            {[
              { label: t('periodMonthly'), disabled: true },
              { label: t('periodCustom'), disabled: true },
            ].map(({ label }) => (
              <AmanahMenuItem
                key={label}
                disabled
                trailing={<ChevronRight className="h-4 w-4 text-muted-foreground" />}
                className="!px-4 !py-2.5">
                {label}
              </AmanahMenuItem>
            ))}
          </div>
        </AmanahMenu>
      )}
    </div>
  );
}
