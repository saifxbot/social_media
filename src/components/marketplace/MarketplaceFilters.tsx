'use client';

import { useState } from 'react';
import {
  ChevronDown,
  Loader2,
  MapPin,
  SlidersHorizontal,
  X,
} from 'lucide-react';

import { cn } from '@/lib/cn';

import {
  CONDITION_FILTER_OPTIONS,
  MarketplaceBrowseFilters,
  POSTED_WITHIN_OPTIONS,
  RADIUS_OPTIONS,
  SORT_OPTIONS,
  activeFilterCount,
  defaultBrowseFilters,
} from '@/features/marketplace/browseFilters';

import { MarketplaceCategory, MarketplaceListingCondition } from '@prisma/client';
import { MARKETPLACE_SUBCATEGORIES } from '@/features/marketplace/categoryTree';
import { filterableFields } from '@/features/marketplace/categoryFields';
import type { ViewerLocationStatus } from '@/features/marketplace/hooks';

import { useTranslations } from 'next-intl';
import {
AmanahButton,
  AmanahChip,
  AmanahIcon,
  AmanahTypography,
} from '@/components/shared/amanah';


const selectClasses =
  'w-full appearance-none rounded-[var(--amanah-radius-sm)] border border-[var(--amanah-border)] bg-[var(--amanah-surface)] px-3 py-2 text-sm text-[var(--amanah-text)] outline-none transition-colors [color-scheme:light] hover:bg-[var(--amanah-hover)] focus:border-[var(--amanah-primary)] focus:ring-2 focus:ring-[var(--amanah-primary)]/20 dark:[color-scheme:dark] [&>option]:bg-[var(--amanah-surface)] [&>option]:text-[var(--amanah-text)]';

const panelInputClasses =
  'w-full rounded-[var(--amanah-radius-sm)] border border-[var(--amanah-border)] bg-[var(--amanah-surface)] px-3 py-2 text-sm text-[var(--amanah-text)] outline-none transition-all [color-scheme:light] placeholder:text-[var(--amanah-text-muted)] focus:border-[var(--amanah-primary)] focus:ring-2 focus:ring-[var(--amanah-primary)]/20 dark:[color-scheme:dark]';


function PanelLabel({ children }: { children: React.ReactNode }) {
  return (
    <AmanahTypography
      as="span"
      variant="label"
      muted
      className="mb-1.5 block uppercase tracking-wide"
    >
      {children}
    </AmanahTypography>
  );
}


function SelectShell({ children }: { children: React.ReactNode }) {
  const t = useTranslations('marketplace');
  const tCommon = useTranslations('common');
  return (
    <div className="relative">
      {children}

      <AmanahIcon
        size={16}
        className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[var(--amanah-text-muted)]"
      >
        <ChevronDown />
      </AmanahIcon>
    </div>
  );
}


type FilterLayout = 'bar' | 'rail';


export function MarketplaceFilters({
  filters,
  onChange,
  locationStatus,
  onRequestLocation,
  layout = 'bar',
}: {
  filters: MarketplaceBrowseFilters;
  onChange: (patch: Partial<MarketplaceBrowseFilters>) => void;
  locationStatus: ViewerLocationStatus;
  onRequestLocation: () => void;
  layout?: FilterLayout;
}) {
  const t = useTranslations('marketplace');
  const tCommon = useTranslations('common');
  const [panelOpen, setPanelOpen] = useState(false);

  const appliedCount = activeFilterCount(filters);
  const isRail = layout === 'rail';

  const selectedCategory =
    filters.category !== 'ALL'
      ? (filters.category as MarketplaceCategory)
      : null;

  const subcategories = selectedCategory
    ? MARKETPLACE_SUBCATEGORIES[selectedCategory]
    : [];

  const attributeFilters = selectedCategory
    ? filterableFields(selectedCategory)
    : [];


  const setAttribute = (key: string, value: string) => {
    const next = { ...filters.attributes };

    if (value) {
      next[key] = value;
    } else {
      delete next[key];
    }

    onChange({ attributes: next });
  };


  const toggleCondition = (value: MarketplaceListingCondition) => {
    onChange({
      conditions: filters.conditions.includes(value)
        ? filters.conditions.filter((c) => c !== value)
        : [...filters.conditions, value],
    });
  };


  const handleDistanceChange = (radiusKm: number | null) => {
    onChange({ radiusKm });

    if (radiusKm !== null) {
      onRequestLocation();
    }
  };


  const handleSortChange = (
    sort: MarketplaceBrowseFilters['sort'],
  ) => {
    onChange({ sort });

    if (sort === 'distance') {
      onRequestLocation();
    }
  };


  const clearAll = () => {
    onChange({
      minPrice: '',
      maxPrice: '',
      conditions: [],
      postedWithin: '',
      location: '',
      subcategory: '',
      negotiableOnly: false,
      attributes: {},
      radiusKm: null,
      sort:
        filters.sort === 'distance'
          ? defaultBrowseFilters.sort
          : filters.sort,
    });
  };


  const showLocationDenied =
    locationStatus === 'denied' &&
    (filters.radiusKm !== null || filters.sort === 'distance');


  const detailFields = (
    <div
      className={cn(
        isRail
          ? 'space-y-4'
          : 'grid gap-4 sm:grid-cols-2 lg:grid-cols-4',
      )}
    >

      {/* Condition */}
      <div className={cn(!isRail && 'sm:col-span-2')}>
        <PanelLabel>{t('listingCondition')}</PanelLabel>

        <div className="flex flex-wrap gap-2">
          {CONDITION_FILTER_OPTIONS.map((opt) => {
            const selected = filters.conditions.includes(opt.value);

            return (
              <AmanahChip
                key={opt.value}
                selected={selected}
                onClick={() => toggleCondition(opt.value)}
              >
                {t(opt.labelKey)}
              </AmanahChip>
            );
          })}
        </div>
      </div>


      {/* Date listed */}
      <div>
        <PanelLabel>{t('filterDateListed')}</PanelLabel>

        <SelectShell>
          <select
            value={filters.postedWithin}
            onChange={(e) =>
              onChange({
                postedWithin:
                  e.target.value as MarketplaceBrowseFilters['postedWithin'],
              })
            }
            className={cn(
              panelInputClasses,
              'appearance-none pr-8',
            )}
          >
            {POSTED_WITHIN_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {t(opt.labelKey)}
              </option>
            ))}
          </select>
        </SelectShell>
      </div>


      {/* Distance */}
      <div>
        <PanelLabel>{t('filterDistance')}</PanelLabel>

        <SelectShell>
          <select
            value={
              filters.radiusKm === null
                ? ''
                : String(filters.radiusKm)
            }
            onChange={(e) =>
              handleDistanceChange(
                e.target.value === ''
                  ? null
                  : Number(e.target.value),
              )
            }
            className={cn(
              panelInputClasses,
              'appearance-none pr-8',
            )}
          >
            {RADIUS_OPTIONS.map((opt) => (
              <option
                key={opt.value === null ? 'any' : opt.value}
                value={opt.value === null ? '' : opt.value}
              >
                {opt.value === null
                  ? t(opt.labelKey)
                  : t('radiusWithin', { km: opt.value })}
              </option>
            ))}
          </select>
        </SelectShell>
      </div>


      {/* City / Area */}
      <div className={cn(!isRail && 'sm:col-span-2')}>
        <PanelLabel>{t('filterCityOrArea')}</PanelLabel>

        <div className="relative">
          <AmanahIcon
            size={16}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--amanah-text-muted)]"
          >
            <MapPin />
          </AmanahIcon>

          <input
            type="text"
            value={filters.location}
            onChange={(e) =>
              onChange({ location: e.target.value })
            }
            placeholder={t('cityPlaceholder')}
            className={cn(
              panelInputClasses,
              'pl-9',
            )}
          />
        </div>
      </div>


      {/* Subcategory */}
      {subcategories.length > 0 && (
        <div>
          <PanelLabel>{t('filterSubcategory')}</PanelLabel>

          <SelectShell>
            <select
              value={filters.subcategory}
              onChange={(e) =>
                onChange({ subcategory: e.target.value })
              }
              className={cn(
                panelInputClasses,
                'appearance-none pr-8',
              )}
            >
              <option value="">{t('categoryAll')}</option>

              {subcategories.map((sub) => (
                <option key={sub} value={sub}>
                  {sub}
                </option>
              ))}
            </select>
          </SelectShell>
        </div>
      )}


      {/* Negotiable */}
      <div className={cn(!isRail && 'flex items-end')}>
        <label
          className={cn(
            'flex cursor-pointer items-center gap-2 text-sm text-[var(--amanah-text)]',
            !isRail && 'pb-2',
          )}
        >
          <input
            type="checkbox"
            checked={filters.negotiableOnly}
            onChange={(e) =>
              onChange({
                negotiableOnly: e.target.checked,
              })
            }
            className="h-4 w-4 accent-[var(--amanah-primary)]"
          />

          {t('negotiableOnly')}
        </label>
      </div>


      {/* Category-specific fields */}
      {attributeFilters.map((field) => (
        <div key={field.key}>
          <PanelLabel>
            {field.label}
            {field.unit ? ` (${field.unit})` : ''}
          </PanelLabel>

          {field.type === 'select' ? (
            <SelectShell>
              <select
                value={filters.attributes[field.key] ?? ''}
                onChange={(e) =>
                  setAttribute(
                    field.key,
                    e.target.value,
                  )
                }
                className={cn(
                  panelInputClasses,
                  'appearance-none pr-8',
                )}
              >
                <option value="">{tCommon('any')}</option>

                {field.options?.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </SelectShell>
          ) : (
            <input
              type={
                field.type === 'number'
                  ? 'number'
                  : 'text'
              }
              inputMode={
                field.type === 'number'
                  ? 'numeric'
                  : undefined
              }
              value={
                filters.attributes[field.key] ?? ''
              }
              onChange={(e) =>
                setAttribute(
                  field.key,
                  e.target.value,
                )
              }
              placeholder={field.placeholder ?? tCommon('any')}
              className={panelInputClasses}
            />
          )}
        </div>
      ))}
    </div>
  );


  const locationDeniedNotice =
    showLocationDenied && (
      <AmanahTypography
        variant="caption"
        className="mt-3 block rounded-xl bg-[var(--amanah-accent-red-soft)] px-3 py-2 text-[var(--amanah-accent-red)]"
      >
        Location access was blocked, so distance filtering
        can&apos;t run. Allow location for this site, or
        filter by city instead.
      </AmanahTypography>
    );


  const clearButton =
    appliedCount > 0 && (
      <AmanahButton
        variant="ghost"
        size="small"
        leadingIcon={
          <AmanahIcon size={16}>
            <X />
          </AmanahIcon>
        }
        onClick={clearAll}
        className="mt-4 !px-0"
      >
        Clear all filters
      </AmanahButton>
    );


  /* =========================
     RAIL
  ========================= */

  if (isRail) {
    return (
      <div className="space-y-4">

        {/* Sort */}
        <div>
          <PanelLabel>{t('filterSortBy')}</PanelLabel>

          <SelectShell>
            <select
              value={filters.sort}
              onChange={(e) =>
                handleSortChange(
                  e.target.value as MarketplaceBrowseFilters['sort'],
                )
              }
              aria-label={t('sortListingsAria')}
              className={cn(
                panelInputClasses,
                'appearance-none pr-8',
              )}
            >
              {SORT_OPTIONS.map((opt) => (
                <option
                  key={opt.value}
                  value={opt.value}
                >
                  {t(opt.labelKey)}
                </option>
              ))}
            </select>
          </SelectShell>
        </div>


        {/* Price */}
        <div>
          <PanelLabel>{t('filterPriceRange')}</PanelLabel>

          <div className="flex items-center gap-2">
            <input
              type="number"
              min={0}
              inputMode="decimal"
              value={filters.minPrice}
              onChange={(e) =>
                onChange({
                  minPrice: e.target.value,
                })
              }
              placeholder={tCommon('min')}
              aria-label={t('minPriceAria')}
              className={panelInputClasses}
            />

            <span className="text-sm text-[var(--amanah-text-muted)]">
              –
            </span>

            <input
              type="number"
              min={0}
              inputMode="decimal"
              value={filters.maxPrice}
              onChange={(e) =>
                onChange({
                  maxPrice: e.target.value,
                })
              }
              placeholder={tCommon('max')}
              aria-label={t('maxPriceAria')}
              className={panelInputClasses}
            />
          </div>
        </div>


        {detailFields}


        {locationStatus === 'locating' && (
          <AmanahTypography
            variant="caption"
            muted
            className="flex items-center gap-1.5"
          >
            <AmanahIcon size={16}>
              <Loader2 className="animate-spin" />
            </AmanahIcon>

            {t('locating')}
          </AmanahTypography>
        )}


        {locationDeniedNotice}

        {clearButton}
      </div>
    );
  }


  /* =========================
     BAR
  ========================= */

  return (
    <div className="w-full">

      <div className="flex flex-wrap items-center gap-2">

        {/* Sort */}
        <SelectShell>
          <select
            value={filters.sort}
            onChange={(e) =>
              handleSortChange(
                e.target.value as MarketplaceBrowseFilters['sort'],
              )
            }
            aria-label={t('sortListingsAria')}
            className={selectClasses}
          >
            {SORT_OPTIONS.map((opt) => (
              <option
                key={opt.value}
                value={opt.value}
              >
                {t(opt.labelKey)}
              </option>
            ))}
          </select>
        </SelectShell>


        {/* Price */}
        <div className="flex items-center gap-2 rounded-full border border-[var(--amanah-border)] bg-[var(--amanah-surface)] py-1.5 pl-3 pr-2 shadow-[var(--amanah-shadow-1)]">

          <AmanahTypography
            as="span"
            variant="caption"
            muted
          >
            Price
          </AmanahTypography>

          <input
            type="number"
            min={0}
            inputMode="decimal"
            value={filters.minPrice}
            onChange={(e) =>
              onChange({
                minPrice: e.target.value,
              })
            }
            placeholder={tCommon('min')}
            aria-label={t('minPriceAria')}
            className="w-16 bg-transparent text-sm text-[var(--amanah-text)] outline-none placeholder:text-[var(--amanah-text-muted)]"
          />

          <span className="text-sm text-[var(--amanah-text-muted)]">
            –
          </span>

          <input
            type="number"
            min={0}
            inputMode="decimal"
            value={filters.maxPrice}
            onChange={(e) =>
              onChange({
                maxPrice: e.target.value,
              })
            }
            placeholder={tCommon('max')}
            aria-label={t('maxPriceAria')}
            className="w-16 bg-transparent text-sm text-[var(--amanah-text)] outline-none placeholder:text-[var(--amanah-text-muted)]"
          />
        </div>


        {/* Filters button */}
        <AmanahButton
          variant={
            panelOpen || appliedCount > 0
              ? 'primary'
              : 'outline'
          }
          size="small"
          leadingIcon={
            <AmanahIcon size={16}>
              <SlidersHorizontal />
            </AmanahIcon>
          }
          onClick={() =>
            setPanelOpen((open) => !open)
          }
          aria-expanded={panelOpen}
        >
          Filters

          {appliedCount > 0 && (
            <span className="ml-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--amanah-on-primary)] px-1.5 text-[10px] font-bold text-[var(--amanah-primary)]">
              {appliedCount}
            </span>
          )}
        </AmanahButton>


        {locationStatus === 'locating' && (
          <AmanahTypography
            variant="caption"
            muted
            className="flex items-center gap-1.5"
          >
            <AmanahIcon size={16}>
              <Loader2 className="animate-spin" />
            </AmanahIcon>

            {t('locating')}
          </AmanahTypography>
        )}
      </div>


      {/* Expanded filter panel */}
      {panelOpen && (
        <div className="mt-3 rounded-2xl border border-[var(--amanah-border)] bg-[var(--amanah-surface)] p-4 shadow-[var(--amanah-shadow-1)]">
          {detailFields}

          {locationDeniedNotice}

          {clearButton}
        </div>
      )}
    </div>
  );
}