'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { MapPin, X } from 'lucide-react';
import { cn } from '@/lib/cn';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { searchAdLocations, type LocationSuggestion } from '@/lib/ads/locationSearch';
import { AmanahMenu, AmanahMenuItem, AmanahTypography } from '@/components/shared/amanah';
import { useTranslations } from 'next-intl';

const TYPE_LABEL_KEY: Record<LocationSuggestion['type'], string> = {
  country: 'locationTypeCountry',
  state: 'locationTypeRegion',
  city: 'locationTypeCity',
};

export function LocationPicker({
  values,
  onChange,
  placeholder,
  className,
}: {
  values: string[];
  onChange: (values: string[]) => void;
  placeholder?: string;
  className?: string;
}) {
  const t = useTranslations('adsManager');
  const resolvedPlaceholder = placeholder ?? t('searchLocations');
  const [draft, setDraft] = useState('');
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const debouncedQuery = useDebouncedValue(draft, 200);

  const suggestions = useMemo(() => {
    if (!debouncedQuery.trim()) return [] as LocationSuggestion[];
    return searchAdLocations(debouncedQuery).filter((s) => !values.includes(s.label));
  }, [debouncedQuery, values]);

  useEffect(() => {
    setActiveIndex(0);
  }, [suggestions]);

  useEffect(() => {
    const onPointerDown = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, []);

  useEffect(() => {
    const el = listRef.current?.querySelector<HTMLElement>(`[data-index="${activeIndex}"]`);
    el?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex]);

  const addLocation = (label: string) => {
    if (!label || values.includes(label)) return;
    onChange([...values, label]);
    setDraft('');
    setOpen(false);
  };

  const removeLocation = (label: string) => {
    onChange(values.filter((v) => v !== label));
  };

  return (
    <div ref={rootRef} className={cn('relative', className)}>
      <div
        className={cn(
          'flex flex-wrap gap-1.5 rounded-[var(--amanah-radius-sm)] border-[0.5px] border-[var(--amanah-field-border)] bg-[var(--amanah-field-bg)] px-2 py-2 focus-within:border-[var(--amanah-primary)] focus-within:ring-2 focus-within:ring-[var(--amanah-focus-ring)]',
        )}>
        {values.map((value) => (
          <span
            key={value}
            className="flex max-w-full items-center gap-1 rounded-full bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary">
            <MapPin className="h-3 w-3 shrink-0 opacity-70" />
            <span className="truncate">{value}</span>
            <button
              type="button"
              onClick={() => removeLocation(value)}
              aria-label={t('removeItem', { value })}
              className="shrink-0 text-primary/70 hover:text-primary">
              <X className="h-3 w-3" />
            </button>
          </span>
        ))}
        <input
          type="text"
          value={draft}
          onChange={(e) => {
            setDraft(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              setOpen(true);
              setActiveIndex((i) => Math.min(i + 1, Math.max(0, suggestions.length - 1)));
              return;
            }
            if (e.key === 'ArrowUp') {
              e.preventDefault();
              setActiveIndex((i) => Math.max(0, i - 1));
              return;
            }
            if (e.key === 'Enter') {
              e.preventDefault();
              const pick = suggestions[activeIndex];
              if (pick) addLocation(pick.label);
              return;
            }
            if (e.key === 'Escape') {
              setOpen(false);
              return;
            }
            if (e.key === 'Backspace' && !draft && values.length > 0) {
              removeLocation(values[values.length - 1]!);
            }
          }}
          placeholder={values.length === 0 ? resolvedPlaceholder : t('addAnotherLocation')}
          className="min-w-[160px] flex-1 bg-transparent px-1 py-1 text-sm text-[var(--amanah-text)] outline-none placeholder:text-[var(--amanah-field-placeholder)]"
          aria-autocomplete="list"
          aria-expanded={open && suggestions.length > 0}
          role="combobox"
        />
      </div>

      {open && draft.trim().length > 0 && (
        <div ref={listRef} className="absolute top-full z-50 mt-2 w-full">
          <AmanahMenu fullWidth className="max-h-64 overflow-y-auto">
            {suggestions.length === 0 ? (
              <AmanahTypography variant="body" muted className="px-4 py-2.5">
                {t('noLocationsFound')}
              </AmanahTypography>
            ) : (
              suggestions.map((item, index) => (
                <AmanahMenuItem
                  key={item.id}
                  data-index={index}
                  role="option"
                  aria-selected={index === activeIndex}
                  selected={index === activeIndex}
                  onMouseEnter={() => setActiveIndex(index)}
                  onClick={() => addLocation(item.label)}
                  icon={<MapPin className="h-3.5 w-3.5 text-[var(--amanah-text-muted)]" />}
                  className="!px-4 !py-2.5">
                  <span className="block truncate font-medium">{item.label}</span>
                  <span className="text-[11px] text-[var(--amanah-text-muted)]">
                    {t(TYPE_LABEL_KEY[item.type])}
                    {item.type !== 'country' ? ` · ${item.countryName}` : ''}
                  </span>
                </AmanahMenuItem>
              ))
            )}
          </AmanahMenu>
        </div>
      )}
    </div>
  );
}
