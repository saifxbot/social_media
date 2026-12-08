'use client';

import React, { useMemo } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { AmanahSelect } from '@/components/shared/amanah';
import { cn } from '@/lib/cn';
import { getCountryOptions } from '@/lib/location/countries';

type LocationFieldsProps = {
  idPrefix: string;
  country: string;
  onCountryChange: (country: string) => void;
  countryError?: string;
  /** Shown under the fields, e.g. "We guessed this from your connection". */
  hint?: React.ReactNode;
  className?: string;
  /** `amanah` is the stock Amanah look (sign-up); `card` matches the profile/settings cards' theme. */
  variant?: 'amanah' | 'card';
};

export function LocationFields({
  idPrefix,
  country,
  onCountryChange,
  countryError,
  hint,
  className,
  variant = 'amanah',
}: LocationFieldsProps) {
  const t = useTranslations('location');
  const locale = useLocale();
  // Country names come from the browser's region data in the active language.
  const options = useMemo(() => getCountryOptions(locale), [locale]);
  const card = variant === 'card';
  // Same tokens as the Level of education / Field inputs, so it follows the page's light and dark theme.
  const cardControl =
    '!min-h-0 !rounded-xl !border !border-border !bg-background !px-4 !py-3 !text-foreground placeholder:!text-muted-foreground focus:!border-blue-400 focus:!ring-1 focus:!ring-blue-400';
  const cardMenu = '!rounded-xl !border-border !bg-popover [&_[role=option]]:!text-popover-foreground';
  const cardLabel = 'mb-1.5 block text-xs text-muted-foreground';

  return (
    <div className={className}>
      <div className="grid grid-cols-1 gap-6 sm:gap-8">
        <div>
          {card && (
            <label htmlFor={`${idPrefix}-country`} className={cardLabel}>
              {t('countryLabel')}
            </label>
          )}
          <AmanahSelect
            id={`${idPrefix}-country`}
            label={card ? undefined : t('countryLabel')}
            value={country}
            onChange={(e) => onCountryChange(e.target.value)}
            state={countryError ? 'error' : 'default'}
            message={countryError}
            className={card ? cardControl : undefined}
            menuClassName={card ? cardMenu : undefined}>
            <option value="">{t('countryPlaceholder')}</option>
            {options.map(({ code, name }) => (
              <option key={code} value={code}>
                {name}
              </option>
            ))}
          </AmanahSelect>
        </div>
      </div>
      {hint && <p className={cn('mt-2 text-xs text-muted-foreground', !card && 'px-4')}>{hint}</p>}
    </div>
  );
}
