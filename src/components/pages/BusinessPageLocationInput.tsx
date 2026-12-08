'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { MapPin } from 'lucide-react';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { searchAdLocations, type LocationSuggestion } from '@/lib/ads/locationSearch';
import { AmanahInput, AmanahMenu, AmanahMenuItem, AmanahTypography, type AmanahInputProps } from '@/components/shared/amanah';
import { useTranslations } from 'next-intl';

const TYPE_LABEL_KEYS: Record<LocationSuggestion['type'], 'locationCountry' | 'locationRegion' | 'locationCity'> = {
  country: 'locationCountry',
  state: 'locationRegion',
  city: 'locationCity',
};

type BusinessPageLocationInputProps = Omit<
  AmanahInputProps,
  'value' | 'onChange' | 'leadingElement' | 'onFocus' | 'onKeyDown' | 'role'
> & {
  value: string;
  onChange: (value: string) => void;
};

export function BusinessPageLocationInput({ value, onChange, ...inputProps }: BusinessPageLocationInputProps) {
  const t = useTranslations('pages');
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const debouncedQuery = useDebouncedValue(value, 200);

  const suggestions = useMemo(() => {
    if (!debouncedQuery.trim()) return [] as LocationSuggestion[];
    return searchAdLocations(debouncedQuery);
  }, [debouncedQuery]);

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

  const pick = (label: string) => {
    onChange(label);
    setOpen(false);
  };

  return (
    <div ref={rootRef} className="relative">
      <AmanahInput
        {...inputProps}
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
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
          if (e.key === 'Enter' && open && suggestions[activeIndex]) {
            e.preventDefault();
            pick(suggestions[activeIndex].label);
            return;
          }
          if (e.key === 'Escape') setOpen(false);
        }}
        leadingElement={<MapPin className="h-4 w-4" />}
        autoComplete="off"
        aria-autocomplete="list"
        aria-expanded={open && suggestions.length > 0}
        role="combobox"
      />

      {open && value.trim().length > 0 && (
        <div className="absolute top-full z-50 mt-2 w-full">
          <AmanahMenu fullWidth className="max-h-64 overflow-y-auto">
            {suggestions.length === 0 ? (
              <AmanahTypography variant="body" muted className="px-4 py-2.5">
                {t('locationNoMatches')}
              </AmanahTypography>
            ) : (
              suggestions.map((item, index) => (
                <AmanahMenuItem
                  key={item.id}
                  role="option"
                  aria-selected={index === activeIndex}
                  selected={index === activeIndex}
                  onMouseEnter={() => setActiveIndex(index)}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => pick(item.label)}
                  icon={<MapPin className="h-3.5 w-3.5 text-[var(--amanah-text-muted)]" />}
                  className="!px-4 !py-2.5">
                  <span className="block truncate font-medium">{item.label}</span>
                  <span className="text-[11px] text-[var(--amanah-text-muted)]">
                    {t(TYPE_LABEL_KEYS[item.type])}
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
