'use client';

import { Handshake, ImageOff, Layers, MapPin, Tag } from 'lucide-react';

import {
  AmanahAvatar,
  AmanahChip,
  AmanahTypography,
} from '@/components/shared/amanah';

import { cn } from '@/lib/cn';
import { formatPrice } from '@/lib/formatPrice';
import { useSessionUserData } from '@/hooks/useSessionUserData';

import { MARKETPLACE_CATEGORY_FIELDS } from '@/features/marketplace/categoryFields';
import { useTranslations } from 'next-intl';
import {
  ListingFormValues,
  translateCategoryLabel,
  translateConditionLabel,
} from './createListingForm';

export function ListingPreview({
  values,
}: {
  values: ListingFormValues;
}) {
  const t = useTranslations('marketplace');
  const [user] = useSessionUserData();

  const cover = values.images[0];

  const categoryLabel = translateCategoryLabel(t, values.category);
  const conditionLabel = translateConditionLabel(t, values.condition);

  const filledAttributes = MARKETPLACE_CATEGORY_FIELDS[
    values.category
  ].filter(
    (field) =>
      (values.attributes[field.key] ?? '').trim() !== '',
  );

  const sellerName = user?.name ?? t('you');

  return (
    <div className="overflow-hidden rounded-[var(--amanah-radius-card)] border border-border bg-card">
      {/* Cover image */}
      <div className="aspect-square w-full bg-background">
        {cover ? (
          <img
            src={cover}
            alt=""
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-2 px-6 text-center text-[var(--amanah-text-muted)]">
            <ImageOff className="h-8 w-8" />

            <AmanahTypography
              variant="body"
              className="font-medium"
            >
              {t('listingPreviewEmpty')}
            </AmanahTypography>

            <AmanahTypography
              variant="caption"
              muted
              className="text-center"
            >
              {t('listingPreviewHint')}
            </AmanahTypography>
          </div>
        )}
      </div>

      {/* Additional images */}
      {values.images.length > 1 && (
        <div className="flex gap-1.5 overflow-x-auto border-b border-[var(--amanah-border)] p-2">
          {values.images.slice(1).map((url) => (
            <img
              key={url}
              src={url}
              alt=""
              className="h-12 w-12 shrink-0 rounded-lg object-cover"
            />
          ))}
        </div>
      )}

      <div className="space-y-3 p-4">
        {/* Title + price */}
        <div className="min-w-0">
          <AmanahTypography
            variant="title"
            className={cn(
              'leading-snug min-w-0 break-words [overflow-wrap:anywhere]',
              values.title.trim()
                ? 'text-[var(--amanah-text)]'
                : 'text-[var(--amanah-text-muted)]',
            )}
          >
            {values.title.trim() || t('listingTitle')}
          </AmanahTypography>

          <AmanahTypography
            variant="heading"
            className="mt-0.5 min-w-0 max-w-full break-all text-lg font-bold leading-tight [overflow-wrap:anywhere] [line-break:anywhere] sm:text-xl"
          >
            {values.price <= 0
              ? t('priceFree')
              : formatPrice(values.price, values.currency)}
          </AmanahTypography>
        </div>

        {/* Category / subcategory / condition */}
        <div className="flex flex-wrap gap-1.5">
          {categoryLabel && (
            <AmanahChip
              type="button"
              disabled
            >
              {categoryLabel}
            </AmanahChip>
          )}

          {values.subcategory && (
            <AmanahChip
              type="button"
              disabled
            >
              {values.subcategory}
            </AmanahChip>
          )}

          {conditionLabel && (
            <AmanahChip
              type="button"
              disabled
            >
              {conditionLabel}
            </AmanahChip>
          )}
        </div>

        {/* Meta */}
        <AmanahTypography
          variant="caption"
          muted
          className="flex flex-wrap items-center gap-x-3 gap-y-1"
        >
          <span>{t('listedJustNow')}</span>

          {values.location.trim() && (
            <span className="flex items-center gap-1">
              <MapPin className="h-3 w-3" />
              {values.location.trim()}
            </span>
          )}

          {values.quantity > 1 && (
            <span className="flex items-center gap-1">
              <Layers className="h-3 w-3" />
              {t('quantityAvailable', { count: values.quantity })}
            </span>
          )}
        </AmanahTypography>

        {/* Negotiable */}
        {values.isNegotiable && (
          <AmanahTypography
            variant="caption"
            className="flex items-center gap-1.5 font-medium text-[var(--amanah-primary)]"
          >
            <Handshake className="h-3.5 w-3.5" />
            {t('negotiable')}
          </AmanahTypography>
        )}

        {/* Description */}
        <div className="border-t border-[var(--amanah-border)] pt-3">
          <AmanahTypography
            variant="label"
            muted
            className="mb-1 uppercase tracking-wide"
          >
            {t('details')}
          </AmanahTypography>

          <AmanahTypography
            variant="body"
            className={cn(
              'whitespace-pre-wrap min-w-0 break-words break-all [overflow-wrap:anywhere]',
              values.description.trim()
                ? 'text-[var(--amanah-text)]'
                : 'text-[var(--amanah-text-muted)]',
            )}
          >
            {values.description.trim() ||
              t('descriptionWillAppear')}
          </AmanahTypography>
        </div>

        {/* Category-specific attributes */}
        {filledAttributes.length > 0 && (
          <div className="grid grid-cols-2 gap-x-3 gap-y-2 border-t border-[var(--amanah-border)] pt-3">
            {filledAttributes.map((field) => (
              <div key={field.key}>
                <AmanahTypography
                  variant="label"
                  muted
                  className="flex items-center gap-1 text-[10px] uppercase tracking-wide"
                >
                  <Tag className="h-2.5 w-2.5" />
                  {field.label}
                </AmanahTypography>

                <AmanahTypography
                  variant="body"
                  className="truncate"
                >
                  {values.attributes[field.key]}
                  {field.unit ? ` ${field.unit}` : ''}
                </AmanahTypography>
              </div>
            ))}
          </div>
        )}

        {/* Seller */}
        <div className="border-t border-[var(--amanah-border)] pt-3">
          <AmanahTypography
            variant="label"
            muted
            className="mb-2 uppercase tracking-wide"
          >
            {t('sellerInformation')}
          </AmanahTypography>

          <div className="flex items-center gap-2.5">
            <AmanahAvatar
              src={user?.profilePhoto}
              name={sellerName}
              alt={sellerName}
              size="small"
            />

            <AmanahTypography
              variant="body"
              className="truncate font-medium"
            >
              {sellerName}
            </AmanahTypography>
          </div>
        </div>
      </div>
    </div>
  );
}
