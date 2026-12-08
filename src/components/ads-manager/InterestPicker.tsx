'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Sparkles, X } from 'lucide-react';
import { cn } from '@/lib/cn';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { POPULAR_AD_INTERESTS, searchAdInterests } from '@/lib/ads/interestSearch';
import { AmanahMenu, AmanahMenuItem, AmanahTypography } from '@/components/shared/amanah';
import { useTranslations } from 'next-intl';

const CUSTOM_PREFIX = '__custom__:';

export function InterestPicker({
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
  const resolvedPlaceholder = placeholder ?? t('searchInterestsShort');
  const [draft, setDraft] = useState('');
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const debouncedQuery = useDebouncedValue(draft, 150);

  const suggestions = useMemo(() => {
    const selected = new Set(values.map((v) => v.toLowerCase()));
    const q = debouncedQuery.trim();

    if (!q) {
      return POPULAR_AD_INTERESTS.filter((name) => !selected.has(name.toLowerCase())).slice(0, 8);
    }

    const matched = searchAdInterests(q, 12).filter((name) => !selected.has(name.toLowerCase()));
    const exactExists = matched.some((name) => name.toLowerCase() === q.toLowerCase());
    const alreadySelected = selected.has(q.toLowerCase());

    if (q.length >= 2 && !exactExists && !alreadySelected) {
      return [`${CUSTOM_PREFIX}${q}`, ...matched].slice(0, 12);
    }
    return matched;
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

  const resolveLabel = (item: string) => {
    if (item.startsWith(CUSTOM_PREFIX)) return item.slice(CUSTOM_PREFIX.length).trim();
    return item;
  };

  const addInterest = (raw: string) => {
    const label = resolveLabel(raw).trim();
    if (!label) return;
    if (values.some((v) => v.toLowerCase() === label.toLowerCase())) {
      setDraft('');
      setOpen(false);
      return;
    }
    onChange([...values, label]);
    setDraft('');
    setOpen(false);
  };

  const removeInterest = (label: string) => {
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
            <Sparkles className="h-3 w-3 shrink-0 opacity-70" />
            <span className="truncate">{value}</span>
            <button
              type="button"
              onClick={() => removeInterest(value)}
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
            if (e.key === 'Enter' || e.key === ',') {
              e.preventDefault();
              const pick = suggestions[activeIndex];
              if (pick) addInterest(pick);
              else if (draft.trim()) addInterest(draft.trim());
              return;
            }
            if (e.key === 'Escape') {
              setOpen(false);
              return;
            }
            if (e.key === 'Backspace' && !draft && values.length > 0) {
              removeInterest(values[values.length - 1]!);
            }
          }}
          placeholder={values.length === 0 ? resolvedPlaceholder : t('addAnotherInterest')}
          className="min-w-[160px] flex-1 bg-transparent px-1 py-1 text-sm text-[var(--amanah-text)] outline-none placeholder:text-[var(--amanah-field-placeholder)]"
          aria-autocomplete="list"
          aria-expanded={open && suggestions.length > 0}
          role="combobox"
        />
      </div>

      {open && suggestions.length > 0 && (
        <div ref={listRef} className="absolute top-full z-50 mt-2 w-full">
          <AmanahMenu fullWidth className="max-h-64 overflow-y-auto">
            {!draft.trim() && (
              <AmanahTypography variant="caption" muted className="px-4 py-2 uppercase tracking-wide">
                {t('popularInterests')}
              </AmanahTypography>
            )}
            {suggestions.map((item, index) => {
              const isCustom = item.startsWith(CUSTOM_PREFIX);
              const query = isCustom ? item.slice(CUSTOM_PREFIX.length) : item;
              return (
                <AmanahMenuItem
                  key={item}
                  data-index={index}
                  role="option"
                  aria-selected={index === activeIndex}
                  selected={index === activeIndex}
                  onMouseEnter={() => setActiveIndex(index)}
                  onClick={() => addInterest(item)}
                  icon={<Sparkles className="h-3.5 w-3.5 text-[var(--amanah-text-muted)]" />}
                  className={cn('!px-4 !py-2.5', isCustom && 'italic text-[var(--amanah-text-muted)]')}>
                  {isCustom ? t('addCustomInterest', { query }) : item}
                </AmanahMenuItem>
              );
            })}
          </AmanahMenu>
        </div>
      )}
    </div>
  );
}
