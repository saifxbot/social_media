'use client';

import { useMemo, useState } from 'react';
import { Coins, Calendar, Layers, Clock, Sun, Sunset, Moon, Coffee } from 'lucide-react';
import { cn } from '@/lib/cn';
import { CampaignFormValues } from '@/components/ads-manager/campaignForm';
import { FieldLabel } from '@/components/ads-manager/FieldLabel';
import { AmanahInput, AmanahSelect } from '@/components/shared/amanah';
import { currencySymbol } from '@/lib/formatPrice';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

const HOUR_PRESETS: Array<{
  id: string;
  labelKey: string;
  descriptionKey: string;
  icon: typeof Sun;
  hours: number[];
}> = [
  {
    id: 'all',
    labelKey: 'daypartAllDay',
    descriptionKey: 'daypartHours24',
    icon: Clock,
    hours: [],
  },
  {
    id: 'business',
    labelKey: 'daypartBusiness',
    descriptionKey: 'daypartHoursBusiness',
    icon: Coffee,
    hours: [9, 10, 11, 12, 13, 14, 15, 16],
  },
  {
    id: 'morning',
    labelKey: 'daypartMorning',
    descriptionKey: 'daypartHoursMorning',
    icon: Sun,
    hours: [6, 7, 8, 9, 10, 11],
  },
  {
    id: 'afternoon',
    labelKey: 'daypartAfternoon',
    descriptionKey: 'daypartHoursAfternoon',
    icon: Sun,
    hours: [12, 13, 14, 15, 16],
  },
  {
    id: 'evening',
    labelKey: 'daypartEvening',
    descriptionKey: 'daypartHoursEvening',
    icon: Sunset,
    hours: [17, 18, 19, 20, 21],
  },
  {
    id: 'night',
    labelKey: 'daypartNight',
    descriptionKey: 'daypartHoursNight',
    icon: Moon,
    hours: [22, 23, 0, 1, 2, 3, 4, 5],
  },
];

const DAY_SEGMENTS: Array<{ labelKey: string; hours: number[] }> = [
  { labelKey: 'daypartNight', hours: [0, 1, 2, 3, 4, 5] },
  { labelKey: 'daypartMorning', hours: [6, 7, 8, 9, 10, 11] },
  { labelKey: 'daypartAfternoon', hours: [12, 13, 14, 15, 16, 17] },
  { labelKey: 'daypartEvening', hours: [18, 19, 20, 21, 22, 23] },
];

function formatHour(hour: number) {
  const suffix = hour < 12 ? 'am' : 'pm';
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${h12}${suffix}`;
}

function summarizeHours(
  hours: number[],
  t: (key: string, values?: Record<string, string | number>) => string,
): string {
  if (hours.length === 0 || hours.length === 24) return t('daypartAnyHour');

  const sorted = [...hours].sort((a, b) => a - b);
  const ranges: Array<[number, number]> = [];
  let start = sorted[0];
  let prev = sorted[0];
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i] === prev + 1) {
      prev = sorted[i];
      continue;
    }
    ranges.push([start, prev]);
    start = sorted[i];
    prev = sorted[i];
  }
  ranges.push([start, prev]);

  const parts = ranges.map(([from, to]) =>
    from === to ? formatHour(from) : `${formatHour(from)}–${formatHour(to + 1 === 24 ? 0 : to + 1)}`,
  );
  return t('daypartDelivering', { parts: parts.join(', '), count: sorted.length });
}

function sameHours(a: number[], b: number[]) {
  if (a.length !== b.length) return false;
  const as = [...a].sort((x, y) => x - y);
  const bs = [...b].sort((x, y) => x - y);
  return as.every((h, i) => h === bs[i]);
}

export function BudgetScheduleStep({
  values,
  setValues,
}: {
  values: CampaignFormValues;
  setValues: (updater: (v: CampaignFormValues) => CampaignFormValues) => void;
}) {
  const t = useTranslations('adsManager');
  const [showCustomHours, setShowCustomHours] = useState(values.daypartHours.length > 0);

  const activePresetId = useMemo(() => {
    const match = HOUR_PRESETS.find((p) => sameHours(p.hours, values.daypartHours));
    return match?.id ?? (values.daypartHours.length === 0 ? 'all' : 'custom');
  }, [values.daypartHours]);

  const toggleHour = (hour: number) => {
    setShowCustomHours(true);
    setValues((v) => {
      const active = v.daypartHours.includes(hour);
      return {
        ...v,
        daypartHours: active
          ? v.daypartHours.filter((h) => h !== hour)
          : [...v.daypartHours, hour].sort((a, b) => a - b),
      };
    });
  };

  const applyPreset = (hours: number[]) => {
    setShowCustomHours(hours.length > 0);
    setValues((v) => ({ ...v, daypartHours: [...hours] }));
  };

  const toggleSegment = (hours: number[]) => {
    setShowCustomHours(true);
    setValues((v) => {
      const allOn = hours.every((h) => v.daypartHours.includes(h));
      if (allOn) {
        return { ...v, daypartHours: v.daypartHours.filter((h) => !hours.includes(h)) };
      }
      return {
        ...v,
        daypartHours: [...new Set([...v.daypartHours, ...hours])].sort((a, b) => a - b),
      };
    });
  };

  return (
    <div className="space-y-5">
      <div>
        <FieldLabel icon={Layers}>{t('adSetName')}</FieldLabel>
        <AmanahInput
          type="text"
          value={values.adSetName}
          onChange={(e) => setValues((v) => ({ ...v, adSetName: e.target.value }))}
          placeholder={t('adSetNamePlaceholder')}
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <FieldLabel icon={Coins}>{t('dailyBudget')}</FieldLabel>
          <AmanahInput
            type="number"
            min={1}
            inputMode="decimal"
            value={values.dailyBudget || ''}
            onChange={(e) => setValues((v) => ({ ...v, dailyBudget: Number(e.target.value) }))}
            leadingElement={<span className="text-sm font-medium">{currencySymbol(values.currency)}</span>}
          />
          <p className="mt-1 text-[11px] text-muted-foreground">{t('dailyBudgetHint')}</p>
        </div>
        <div>
          <FieldLabel icon={Coins}>{t('lifetimeBudgetOptional')}</FieldLabel>
          <AmanahInput
            type="number"
            min={0}
            inputMode="decimal"
            value={values.lifetimeBudget || ''}
            onChange={(e) =>
              setValues((v) => ({
                ...v,
                lifetimeBudget: e.target.value === '' ? 0 : Number(e.target.value),
              }))
            }
            placeholder={t('noLimitLifetime')}
            leadingElement={<span className="text-sm font-medium">{currencySymbol(values.currency)}</span>}
          />
          <p className="mt-1 text-[11px] text-muted-foreground">{t('lifetimeBudgetHint')}</p>
        </div>
        <div>
          <FieldLabel icon={Coins}>{t('currency')}</FieldLabel>
          <div className="flex h-10 items-center rounded-md border border-border bg-muted/40 px-3 text-sm font-semibold text-foreground">
            {values.currency} ({currencySymbol(values.currency)})
          </div>
          <p className="mt-1 text-[11px] text-muted-foreground">
            {t('currencyLockedHint')}{' '}
            <Link href="/ads-manager/account" className="font-medium text-indigo-600 hover:underline">
              {t('changeOnAccount')}
            </Link>{' '}
            {t('whenBalanceZero')}
          </p>
        </div>

        <div>
          <FieldLabel icon={Calendar}>{t('startDate')}</FieldLabel>
          <AmanahInput
            type="date"
            value={values.startDate}
            onChange={(e) => setValues((v) => ({ ...v, startDate: e.target.value }))}
          />
        </div>
        <div>
          <FieldLabel icon={Calendar}>{t('endDateOptional')}</FieldLabel>
          <AmanahInput
            type="date"
            value={values.endDate}
            min={values.startDate || undefined}
            onChange={(e) => setValues((v) => ({ ...v, endDate: e.target.value }))}
          />
          <p className="mt-1 text-[11px] text-muted-foreground">{t('endDateHint')}</p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <FieldLabel icon={Coins}>{t('bidAmount')}</FieldLabel>
          <AmanahInput
            type="number"
            min={0.01}
            step={0.01}
            value={values.bidAmount || ''}
            onChange={(e) => setValues((v) => ({ ...v, bidAmount: Number(e.target.value) }))}
          />
          <p className="mt-1 text-[11px] text-muted-foreground">{t('bidAmountHint')}</p>
        </div>
        <div>
          <FieldLabel icon={Layers}>{t('deliveryPacing')}</FieldLabel>
          <AmanahSelect
            value={values.pacingType}
            onChange={(e) =>
              setValues((v) => ({ ...v, pacingType: e.target.value as 'STANDARD' | 'EVEN' }))
            }>
            <option value="STANDARD">{t('pacingStandard')}</option>
            <option value="EVEN">{t('pacingEvenSpread')}</option>
          </AmanahSelect>
        </div>
      </div>

      <div className="space-y-3">
        <div className="flex items-end justify-between gap-3">
          <div>
            <FieldLabel icon={Clock}>{t('deliveryHours')}</FieldLabel>
            <p className="text-[11px] text-muted-foreground">{summarizeHours(values.daypartHours, t)}</p>
          </div>
          {values.daypartHours.length > 0 && (
            <button
              type="button"
              onClick={() => applyPreset([])}
              className="text-xs font-medium text-primary hover:underline">
              {t('clearSchedule')}
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {HOUR_PRESETS.map((preset) => {
            const Icon = preset.icon;
            const active = activePresetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => applyPreset(preset.hours)}
                className={cn(
                  'flex items-start gap-2.5 rounded-xl border px-3 py-2.5 text-left transition',
                  active
                    ? 'border-primary bg-primary/10 shadow-sm'
                    : 'border-border/60 bg-muted/20 hover:border-border hover:bg-muted/40',
                )}>
                <span
                  className={cn(
                    'mt-0.5 flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg',
                    active ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground',
                  )}>
                  <Icon className="h-4 w-4" />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-foreground">{t(preset.labelKey)}</span>
                  <span className="block text-[11px] text-muted-foreground">{t(preset.descriptionKey)}</span>
                </span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => setShowCustomHours((open) => !open)}
          className="text-xs font-medium text-muted-foreground hover:text-foreground">
          {showCustomHours ? t('hideHourGrid') : t('customizeHours')}
        </button>

        {showCustomHours && (
          <div className="overflow-hidden rounded-2xl border border-border/60 bg-gradient-to-b from-muted/30 to-transparent p-3">
            <div className="mb-3 flex flex-wrap gap-1.5">
              {DAY_SEGMENTS.map((segment) => {
                const allOn = segment.hours.every((h) => values.daypartHours.includes(h));
                const someOn = segment.hours.some((h) => values.daypartHours.includes(h));
                return (
                  <button
                    key={segment.labelKey}
                    type="button"
                    onClick={() => toggleSegment(segment.hours)}
                    className={cn(
                      'rounded-full px-2.5 py-1 text-[11px] font-semibold transition',
                      allOn
                        ? 'bg-primary text-primary-foreground'
                        : someOn
                          ? 'bg-primary/20 text-primary'
                          : 'bg-muted/60 text-muted-foreground hover:bg-muted',
                    )}>
                    {t(segment.labelKey)}
                  </button>
                );
              })}
            </div>

            <div className="space-y-3">
              {DAY_SEGMENTS.map((segment) => (
                <div key={segment.labelKey}>
                  <div className="mb-1.5 flex items-center justify-between">
                    <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                      {t(segment.labelKey)}
                    </p>
                    <p className="text-[10px] text-muted-foreground/80">
                      {formatHour(segment.hours[0])} – {formatHour((segment.hours[segment.hours.length - 1] + 1) % 24)}
                    </p>
                  </div>
                  <div className="grid grid-cols-6 gap-1.5">
                    {segment.hours.map((hour) => {
                      const active = values.daypartHours.includes(hour);
                      return (
                        <button
                          key={hour}
                          type="button"
                          onClick={() => toggleHour(hour)}
                          title={`${String(hour).padStart(2, '0')}:00`}
                          className={cn(
                            'relative h-10 rounded-lg text-xs font-semibold transition',
                            active
                              ? 'bg-primary text-primary-foreground shadow-sm'
                              : 'bg-background/80 text-muted-foreground ring-1 ring-border/50 hover:bg-muted hover:text-foreground',
                          )}>
                          {formatHour(hour)}
                          {active && (
                            <span className="absolute inset-x-1 bottom-1 h-0.5 rounded-full bg-primary-foreground/70" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
