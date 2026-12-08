'use client';

import React, { memo, useCallback, useMemo, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { useTranslations } from 'next-intl';
import { Check, Search } from 'lucide-react';
import { AmanahChip } from '@/components/shared/amanah';
import { INTEREST_CATEGORIES, MAX_INTERESTS } from '@/lib/interests/catalog';

const MAX_STAGGER_STEPS = 12;

const InterestChip = memo(function InterestChip({
  interestKey,
  label,
  active,
  index,
  animate,
  onToggle,
}: {
  index: number;
  animate: boolean;
  interestKey: string;
  label: string;
  active: boolean;
  onToggle: (key: string) => void;
}) {
  return (
    <motion.div
      // Own animation (not inherited from the section) so chips added by "Show more" fade in too.
      initial={animate ? { opacity: 0, scale: 0.94 } : false}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.2, delay: Math.min(index, MAX_STAGGER_STEPS) * 0.02 }}>
      <AmanahChip selected={active} onClick={() => onToggle(interestKey)} className="gap-1.5 px-3.5 py-1.5 text-sm">
        {active && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
        {label}
      </AmanahChip>
    </motion.div>
  );
});

type InterestPickerProps = {
  selected: string[];
  onChange: (selected: string[]) => void;
  className?: string;
};

export function InterestPicker({ selected, onChange, className }: InterestPickerProps) {
  const t = useTranslations('interests');
  const [query, setQuery] = useState('');
  const reduceMotion = useReducedMotion();
  const selectedSet = useMemo(() => new Set(selected), [selected]);

  // Keep `toggle` stable so memoized chips don't all re-render on every selection.
  const selectedRef = useRef(selected);
  selectedRef.current = selected;
  const toggle = useCallback(
    (key: string) => {
      const current = selectedRef.current;
      if (current.includes(key)) onChange(current.filter((k) => k !== key));
      else if (current.length < MAX_INTERESTS) onChange([...current, key]);
    },
    [onChange],
  );

  // Labels live in the locale files; the catalog's English label is the fallback for new interests.
  const interestLabel = useCallback(
    (key: string, fallback: string) => (t.has(`items.${key}`) ? t(`items.${key}`) : fallback),
    [t],
  );

  // The catalog is one interest per category, so the picker shows them as a single flat list.
  const interests = useMemo(() => {
    const all = INTEREST_CATEGORIES.flatMap((category) => category.interests);
    const q = query.trim().toLowerCase();
    if (!q) return all;
    // Match what the user sees (their language) as well as the English name.
    return all.filter((i) => interestLabel(i.key, i.label).toLowerCase().includes(q) || i.label.toLowerCase().includes(q));
  }, [query, interestLabel]);

  return (
    <div className={className}>
      <div className="relative mb-6">
        <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('searchPlaceholder')}
          aria-label={t('searchPlaceholder')}
          className="h-12 w-full rounded-lg border border-border bg-muted/40 pl-11 pr-4 text-sm outline-none focus:border-[#5fa0fa] focus:ring-2 focus:ring-[#5fa0fa]/20"
        />
      </div>

      {interests.length === 0 && <p className="py-8 text-center text-sm text-muted-foreground">{t('noMatch')}</p>}

      <div className="flex flex-wrap gap-2">
        {interests.map((interest, index) => (
          <InterestChip
            key={interest.key}
            interestKey={interest.key}
            label={interestLabel(interest.key, interest.label)}
            active={selectedSet.has(interest.key)}
            index={index}
            animate={!reduceMotion}
            onToggle={toggle}
          />
        ))}
      </div>
    </div>
  );
}
