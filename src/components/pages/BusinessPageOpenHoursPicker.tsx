'use client';

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import type { ChangeEvent, MouseEvent as ReactMouseEvent } from 'react';
import { ChevronDown, Clock } from 'lucide-react';
import { AmanahChip, AmanahSelect } from '@/components/shared/amanah';
import { useTranslations } from 'next-intl';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;

const DAY_PRESETS: { value: string; labelKey: 'hoursEveryDay' | 'hoursMonFri' | 'hoursSatThu' | 'hoursSatWed' | 'periodCustom'; days: readonly string[] }[] = [
  { value: 'Every day', labelKey: 'hoursEveryDay', days: WEEKDAYS },
  { value: 'Mon – Fri', labelKey: 'hoursMonFri', days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'] },
  { value: 'Sat – Thu', labelKey: 'hoursSatThu', days: ['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu'] },
  { value: 'Sat – Wed', labelKey: 'hoursSatWed', days: ['Sat', 'Sun', 'Mon', 'Tue', 'Wed'] },
  { value: 'Custom', labelKey: 'periodCustom', days: [] },
];

const DAY_LABEL_KEYS: Record<(typeof WEEKDAYS)[number], 'dayMon' | 'dayTue' | 'dayWed' | 'dayThu' | 'dayFri' | 'daySat' | 'daySun'> = {
  Mon: 'dayMon',
  Tue: 'dayTue',
  Wed: 'dayWed',
  Thu: 'dayThu',
  Fri: 'dayFri',
  Sat: 'daySat',
  Sun: 'daySun',
};

const HOURS = Array.from({ length: 12 }, (_, index) => String(index + 1));
const MINUTES = Array.from({ length: 60 }, (_, index) => String(index).padStart(2, '0'));

function formatTime12h(time24: string): string {
  if (!time24) return '';
  const [hStr, mStr] = time24.split(':');
  const h = Number(hStr);
  const m = mStr ?? '00';
  if (Number.isNaN(h)) return time24;
  const period = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 || 12;
  return `${hour12}:${m} ${period}`;
}

function TimePickerField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (time: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const popupId = useId();
  const [rawHour = '0', rawMinute = '00'] = value.split(':');
  const hour24 = Number(rawHour);
  const hour12 = String(hour24 % 12 || 12);
  const period = hour24 >= 12 ? 'PM' : 'AM';

  useEffect(() => {
    if (!open) return undefined;
    const closeOnOutsideClick = (event: Event) => {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', closeOnOutsideClick);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('mousedown', closeOnOutsideClick);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [open]);

  const updateTime = useCallback(
    (nextHour12: string, nextMinute: string, nextPeriod: string) => {
      const normalizedHour = (Number(nextHour12) % 12) + (nextPeriod === 'PM' ? 12 : 0);
      onChange(`${String(normalizedHour).padStart(2, '0')}:${nextMinute}`);
    },
    [onChange],
  );
  const togglePicker = useCallback(() => setOpen((current) => !current), []);
  const handleHourChange = useCallback(
    (event: ChangeEvent<HTMLSelectElement>) => updateTime(event.target.value, rawMinute, period),
    [period, rawMinute, updateTime],
  );
  const handleMinuteChange = useCallback(
    (event: ChangeEvent<HTMLSelectElement>) => updateTime(hour12, event.target.value, period),
    [hour12, period, updateTime],
  );
  const handlePeriodChange = useCallback(
    (event: ChangeEvent<HTMLSelectElement>) => updateTime(hour12, rawMinute, event.target.value),
    [hour12, rawMinute, updateTime],
  );

  return (
    <div ref={containerRef} className="relative min-w-0">
      <label className="mb-1.5 block text-xs font-medium text-muted-foreground">{label}</label>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={popupId}
        onClick={togglePicker}
        className="flex min-h-10 w-full items-center gap-2 rounded-xl border border-border bg-card px-3 py-2 text-left text-sm text-foreground transition-colors hover:border-primary focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/20">
        <Clock className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        <span className="min-w-0 flex-1">{value ? formatTime12h(value) : 'Select time'}</span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${open ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          id={popupId}
          role="dialog"
          aria-label={`${label} time picker`}
          className="absolute left-0 top-full z-50 mt-2 grid w-full min-w-[250px] grid-cols-3 gap-2 rounded-xl border border-border bg-popover p-3 text-popover-foreground shadow-xl">
          <label className="min-w-0 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            Hour
            <select
              aria-label={`${label} hour`}
              value={hour12}
              onChange={handleHourChange}
              className="mt-1.5 h-10 w-full rounded-lg border border-border bg-background px-2 text-sm font-medium text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/20">
              {HOURS.map((hour) => (
                <option key={hour} value={hour}>
                  {hour.padStart(2, '0')}
                </option>
              ))}
            </select>
          </label>

          <label className="min-w-0 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            Minute
            <select
              aria-label={`${label} minute`}
              value={rawMinute}
              onChange={handleMinuteChange}
              className="mt-1.5 h-10 w-full rounded-lg border border-border bg-background px-2 text-sm font-medium text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/20">
              {MINUTES.map((minute) => (
                <option key={minute} value={minute}>
                  {minute}
                </option>
              ))}
            </select>
          </label>

          <label className="min-w-0 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            Period
            <select
              aria-label={`${label} period`}
              value={period}
              onChange={handlePeriodChange}
              className="mt-1.5 h-10 w-full rounded-lg border border-border bg-background px-2 text-sm font-medium text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/20">
              <option value="AM">AM</option>
              <option value="PM">PM</option>
            </select>
          </label>
        </div>
      )}
    </div>
  );
}

function compressDayRange(days: string[]): string {
  if (days.length === 0) return '';
  if (days.length === 7) return 'Every day';

  const indices = days
    .map((d) => WEEKDAYS.indexOf(d as (typeof WEEKDAYS)[number]))
    .filter((i) => i >= 0)
    .sort((a, b) => a - b);

  if (indices.length === 0) return days.join(', ');

  const isContiguous = indices.every((idx, i) => i === 0 || idx === indices[i - 1] + 1);
  if (isContiguous && indices.length > 1) {
    return `${WEEKDAYS[indices[0]]}–${WEEKDAYS[indices[indices.length - 1]]}`;
  }

  return days.join(', ');
}

export function formatOpenHoursValue(
  preset: string,
  selectedDays: string[],
  openTime: string,
  closeTime: string,
): string {
  if (!openTime || !closeTime) return '';

  const days = preset === 'Custom' ? selectedDays : DAY_PRESETS.find((p) => p.value === preset)?.days ?? selectedDays;

  const dayLabel = compressDayRange([...days]);
  if (!dayLabel) return '';

  return `${dayLabel} ${formatTime12h(openTime)} – ${formatTime12h(closeTime)}`;
}

export function BusinessPageOpenHoursPicker({
  preset,
  onPresetChange,
  selectedDays,
  onSelectedDaysChange,
  openTime,
  onOpenTimeChange,
  closeTime,
  onCloseTimeChange,
}: {
  preset: string;
  onPresetChange: (preset: string) => void;
  selectedDays: string[];
  onSelectedDaysChange: (days: string[]) => void;
  openTime: string;
  onOpenTimeChange: (time: string) => void;
  closeTime: string;
  onCloseTimeChange: (time: string) => void;
}) {
  const t = useTranslations('pages');
  const tCommon = useTranslations('common');
  const formatted = formatOpenHoursValue(preset, selectedDays, openTime, closeTime);
  const showCustomDays = preset === 'Custom';

  const handlePresetChange = useCallback(
    (event: ChangeEvent<HTMLSelectElement>) => onPresetChange(event.target.value),
    [onPresetChange],
  );
  const handleDayClick = useCallback(
    (event: ReactMouseEvent<HTMLButtonElement>) => {
      const { day } = event.currentTarget.dataset;
      if (!day) return;
      onSelectedDaysChange(
        selectedDays.includes(day) ? selectedDays.filter((selectedDay) => selectedDay !== day) : [...selectedDays, day],
      );
    },
    [onSelectedDaysChange, selectedDays],
  );

  return (
    <div className="space-y-3 rounded-2xl border border-border/50 bg-background/40 p-4">
      <div className="flex items-center gap-2">
        <Clock className="h-4 w-4 text-muted-foreground" />
        <p className="text-sm font-medium text-foreground">{t('openingHours')}</p>
        <span className="text-xs text-muted-foreground">{tCommon('optional')}</span>
      </div>

      <AmanahSelect label={t('days')} value={preset} onChange={handlePresetChange}>
        {DAY_PRESETS.map(({ value, labelKey }) => (
          <option key={value} value={value}>
            {t(labelKey)}
          </option>
        ))}
      </AmanahSelect>

      {showCustomDays && (
        <div className="flex flex-wrap gap-2">
          {WEEKDAYS.map((day) => (
            <AmanahChip key={day} data-day={day} selected={selectedDays.includes(day)} onClick={handleDayClick}>
              {t(DAY_LABEL_KEYS[day])}
            </AmanahChip>
          ))}
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <TimePickerField label={t('opensAt')} value={openTime} onChange={onOpenTimeChange} />
        <TimePickerField label={t('closesAt')} value={closeTime} onChange={onCloseTimeChange} />
      </div>

      {formatted && (
        <p className="rounded-xl border border-border/40 bg-card/50 px-3 py-2 text-xs text-muted-foreground">
          {t('hoursPreview', { value: formatted })}
        </p>
      )}
    </div>
  );
}
