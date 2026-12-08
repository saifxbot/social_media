'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { MapPin } from 'lucide-react';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { searchAdLocations, type LocationSuggestion } from '@/lib/ads/locationSearch';
import {
  AmanahInput,
  AmanahMenu,
  AmanahMenuItem,
  AmanahTypography,
  type AmanahInputProps,
} from '@/components/shared/amanah';
import { useTranslations } from 'next-intl';

const LOCATION_TYPE_KEY: Record<
  LocationSuggestion['type'],
  'locationTypeCountry' | 'locationTypeRegion' | 'locationTypeCity'
> = {
  country: 'locationTypeCountry',
  state: 'locationTypeRegion',
  city: 'locationTypeCity',
};

type LocationSuggestInputProps = Omit<
  AmanahInputProps,
  'value' | 'onChange' | 'onSelect' | 'leadingElement' | 'onFocus' | 'onKeyDown' | 'role'
> & {
  value: string;
  onChange: (value: string) => void;
  onPlaceSelect?: (place: LocationSuggestion) => void;
  /** Listing dialog sits in a scroll pane, so the menu opens upward there. */
  placement?: 'top' | 'bottom';
};

export function LocationSuggestInput({
  value,
  onChange,
  onPlaceSelect,
  placement = 'bottom',
  ...inputProps
}: LocationSuggestInputProps) {
  const t = useTranslations('marketplace');
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const debouncedQuery = useDebouncedValue(value, 200);

  const suggestions = useMemo(() => {
    if (!debouncedQuery.trim()) return [] as LocationSuggestion[];
    return searchAdLocations(debouncedQuery).slice(0, 8);
  }, [debouncedQuery]);

  useEffect(() => {
    setActiveIndex(0);
  }, [suggestions]);

  useEffect(() => {
    const el = listRef.current?.querySelector<HTMLElement>(`[data-index="${activeIndex}"]`);
    el?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex]);

  useEffect(() => {
    const onPointerDown = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, []);

  const pick = (place: LocationSuggestion) => {
    onChange(place.label);
    onPlaceSelect?.(place);
    setOpen(false);
  };

  const showMenu = open && value.trim().length > 0;

  return (
    <div ref={rootRef} className="relative">
      <AmanahInput
        {...inputProps}
        value={value}
        onChange={(event) => {
          onChange(event.target.value);
          setOpen(true);
        }}
        onFocus={() => {
          if (value.trim()) setOpen(true);
        }}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown') {
            event.preventDefault();
            setOpen(true);
            setActiveIndex((index) => Math.min(index + 1, Math.max(0, suggestions.length - 1)));
            return;
          }
          if (event.key === 'ArrowUp') {
            event.preventDefault();
            setActiveIndex((index) => Math.max(0, index - 1));
            return;
          }
          if (event.key === 'Enter' && open && suggestions[activeIndex]) {
            event.preventDefault();
            pick(suggestions[activeIndex]);
            return;
          }
          if (event.key === 'Escape') setOpen(false);
        }}
        leadingElement={<MapPin className="h-4 w-4" />}
        autoComplete="off"
        aria-autocomplete="list"
        aria-expanded={showMenu && suggestions.length > 0}
        role="combobox"
      />

      {showMenu && (
        <div
          ref={listRef}
          className={placement === 'top' ? 'absolute bottom-full z-[60] mb-2 w-full' : 'absolute top-full z-[60] mt-2 w-full'}>
          <AmanahMenu fullWidth className="max-h-64 overflow-y-auto">
            {suggestions.length === 0 ? (
              <AmanahTypography variant="body" muted className="px-4 py-2.5">
                {t('locationNoMatches')}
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
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => pick(item)}
                  icon={<MapPin className="h-3.5 w-3.5 text-[var(--amanah-text-muted)]" />}
                  className="!px-4 !py-2.5">
                  <span className="block truncate font-medium">{item.label}</span>
                  <span className="text-[11px] text-[var(--amanah-text-muted)]">
                    {t(LOCATION_TYPE_KEY[item.type])}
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
