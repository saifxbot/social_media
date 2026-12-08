'use client';

import { useRef, useState, type ReactNode } from 'react';
import {
  Camera,
  Coins,
  Crosshair,
  Handshake,
  ImagePlus,
  Layers,
  ListTree,
  Loader2,
  MapPin,
  Sparkles,
  Tag,
  Text,
  X,
} from 'lucide-react';

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';

import {
  AmanahButton,
  AmanahCard,
  AmanahCardBody,
  AmanahCheckbox,
  AmanahInput,
  AmanahSelect,
  AmanahTextarea,
  AmanahTypography,
} from '@/components/shared/amanah';

import { cn } from '@/lib/cn';
import { MARKETPLACE_CURRENCY_OPTIONS, MAX_MARKETPLACE_PRICE, currencySymbol, formatPrice } from '@/lib/formatPrice';
import { reverseGeocodeLocation } from '@/lib/reverseGeocode';
import { GetMarketplaceListing } from '@/types/definitions';

import { useMarketplaceListingMutations } from '@/features/marketplace/hooks/useMarketplaceListingMutations';
import { useViewerLocation } from '@/features/marketplace/hooks/useViewerLocation';

import { MARKETPLACE_SUBCATEGORIES } from '@/features/marketplace/categoryTree';
import { MARKETPLACE_CATEGORY_FIELDS } from '@/features/marketplace/categoryFields';

import {
  MARKETPLACE_CATEGORY_OPTIONS,
  MARKETPLACE_CONDITION_OPTIONS,
  ListingFormValues,
  defaultListingFormValues,
  translateCategoryLabel,
} from './createListingForm';

import { ListingPreview } from './ListingPreview';
import { LocationSuggestInput } from './LocationSuggestInput';
import { useTranslations } from 'next-intl';


function SectionHeading({
  icon: Icon,
  children,
}: {
  icon: React.ElementType;
  children: React.ReactNode;
}) {
  return (
    <div className="mb-3 flex items-center gap-2">
      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--amanah-primary)]/10 text-[var(--amanah-primary)]">
        <Icon className="h-4 w-4" />
      </span>

      <AmanahTypography
        variant="title"
        className="text-sm font-semibold"
      >
        {children}
      </AmanahTypography>
    </div>
  );
}


function FieldHint({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <AmanahTypography
      variant="label"
      muted
      className="mt-1.5 block text-[11px]"
    >
      {children}
    </AmanahTypography>
  );
}


export function CreateListingDialog({
  trigger,
  listing,
  open,
  onOpenChange,
}: {
  trigger?: ReactNode;
  listing?: GetMarketplaceListing;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const t = useTranslations('marketplace');
  const tCommon = useTranslations('common');
  const [internalOpen, setInternalOpen] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);

  const isControlled = open !== undefined;

  const dialogOpen = isControlled ? open : internalOpen;

  const setDialogOpen = isControlled
    ? onOpenChange!
    : setInternalOpen;

  const [values, setValues] = useState<ListingFormValues>(
    listing
      ? {
          title: listing.title,
          description: listing.description || '',
          price: listing.price,
          category: listing.category,
          subcategory: listing.subcategory || '',
          condition: listing.condition,
          currency: listing.currency,
          quantity: listing.quantity,
          isNegotiable: listing.isNegotiable,
          isDraft: listing.status === 'DRAFT',
          attributes: Object.fromEntries(
            listing.attributes.map(({ key, value }) => [key, value]),
          ),
          location: listing.location || '',
          latitude: listing.latitude,
          longitude: listing.longitude,
          images: listing.images,
        }
      : defaultListingFormValues,
  );

  const initialValuesRef = useRef(values);

  const [error, setError] = useState<string | null>(null);
  const [isFillingLocation, setIsFillingLocation] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const {
    status: locationStatus,
    request: requestLocation,
  } = useViewerLocation();

  const {
    createListingMutation,
    updateListingMutation,
  } = useMarketplaceListingMutations({
    onSuccess: () => {
      setDialogOpen(false);

      if (!listing) {
        setValues(defaultListingFormValues);
        initialValuesRef.current = defaultListingFormValues;
      }
    },
  });

  const isDirty =
    JSON.stringify(values) !== JSON.stringify(initialValuesRef.current);

  const discardAndClose = () => {
    for (const url of values.images) {
      if (url.startsWith('blob:') && !initialValuesRef.current.images.includes(url)) {
        URL.revokeObjectURL(url);
      }
    }
    setValues(initialValuesRef.current);
    setError(null);
    setDiscardOpen(false);
    setDialogOpen(false);
  };

  const handleOpenChange = (nextOpen: boolean) => {
    if (nextOpen) {
      setDialogOpen(true);
      return;
    }

    if (isDirty) {
      setDiscardOpen(true);
      return;
    }

    setDialogOpen(false);
  };

  const blockDismissIfDirty = (event: { preventDefault: () => void }) => {
    if (isDirty || discardOpen) {
      event.preventDefault();
    }
  };

  const isPending =
    createListingMutation.isPending ||
    updateListingMutation.isPending;

  const hasPinnedLocation =
    values.latitude !== null &&
    values.longitude !== null;

  const subcategories =
    MARKETPLACE_SUBCATEGORIES[values.category];

  const categoryFields =
    MARKETPLACE_CATEGORY_FIELDS[values.category];


  const handleCategoryChange = (
    category: ListingFormValues['category'],
  ) => {
    setValues((current) => ({
      ...current,
      category,
      subcategory: '',
      attributes: {},
    }));
  };


  const setAttribute = (
    key: string,
    value: string,
  ) => {
    setValues((current) => ({
      ...current,
      attributes: {
        ...current.attributes,
        [key]: value,
      },
    }));
  };


  const handleAddImages = (
    fileList: FileList | null,
  ) => {
    if (!fileList || fileList.length === 0) {
      return;
    }

    const picked = Array.from(fileList);

    const images = picked.filter((file) =>
      file.type.startsWith('image/'),
    );

    if (images.length < picked.length) {
      setError(t('onlyImageFiles'));
    } else {
      setError(null);
    }

    setValues((current) => ({
      ...current,
      images: [
        ...current.images,
        ...images.map((file) =>
          URL.createObjectURL(file),
        ),
      ],
    }));

    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };


  const handleRemoveImage = (index: number) => {
    setValues((current) => {
      const removed = current.images[index];

      if (removed?.startsWith('blob:')) {
        URL.revokeObjectURL(removed);
      }

      return {
        ...current,
        images: current.images.filter(
          (_, imageIndex) => imageIndex !== index,
        ),
      };
    });
  };


  const handlePinLocation = async () => {
    if (hasPinnedLocation) {
      setValues((current) => ({
        ...current,
        latitude: null,
        longitude: null,
      }));

      return;
    }

    setIsFillingLocation(true);
    try {
      const coords = await requestLocation();

      if (!coords) return;

      const location = await reverseGeocodeLocation(coords.lat, coords.lng);

      setValues((current) => ({
        ...current,
        location,
        latitude: coords.lat,
        longitude: coords.lng,
      }));
    } finally {
      setIsFillingLocation(false);
    }
  };


  const handleSubmit = (asDraft: boolean) => {
    setError(null);

    if (!values.title.trim()) {
      setError(t('titleRequired'));
      return;
    }
    if (values.price < 0) {
      setError(t('priceMustBeZeroOrMore'));
      return;
    }
    if (values.price > MAX_MARKETPLACE_PRICE) {
      setError(t('priceCannotExceed', { max: formatPrice(MAX_MARKETPLACE_PRICE, values.currency) }));
      return;
    }

    const payload = {
      ...values,
      isDraft: asDraft,
    };

    if (listing) {
      updateListingMutation.mutate({
        listingId: listing.id,
        values: payload,
      });
    } else {
      createListingMutation.mutate(payload);
    }
  };


  return (
    <Dialog
      open={dialogOpen}
      onOpenChange={handleOpenChange}
    >
      {trigger && (
        <DialogTrigger asChild>
          {trigger}
        </DialogTrigger>
      )}

      <DialogContent
        className="flex max-h-[90vh] max-w-xl flex-col gap-0 overflow-hidden rounded-[var(--amanah-radius-lg)] border-border bg-background p-0 text-foreground lg:max-w-5xl"
        onPointerDownOutside={(event) => {
          blockDismissIfDirty(event);
          if (isDirty) setDiscardOpen(true);
        }}
        onInteractOutside={blockDismissIfDirty}
        onEscapeKeyDown={(event) => {
          if (discardOpen) {
            event.preventDefault();
            setDiscardOpen(false);
            return;
          }
          if (isDirty) {
            event.preventDefault();
            setDiscardOpen(true);
          }
        }}
      >
        <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
        {/* Header */}
        <DialogHeader className="shrink-0 border-b border-border bg-card px-6 py-5">
          <DialogTitle className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--amanah-primary)]/10 text-[var(--amanah-primary)]">
              <Sparkles className="h-5 w-5" />
            </span>

            <span>
              <AmanahTypography
                as="span"
                variant="heading"
                className="block"
              >
                {listing ? t('editListing') : t('sellSomething')}
              </AmanahTypography>

              <AmanahTypography
                as="span"
                variant="label"
                muted
                className="mt-0.5 block normal-case tracking-normal"
              >
                {listing ? t('editListingSubtitle') : t('createListingSubtitle')}
              </AmanahTypography>
            </span>
          </DialogTitle>
        </DialogHeader>


        {/* Content */}
        <div className="flex min-h-0 flex-1 overflow-hidden">
          {/* Form */}
          <div className="flex-1 space-y-6 overflow-y-auto bg-background px-6 py-5">

            {/* Photos */}
            <section>
              <SectionHeading icon={Camera}>
                {t('photos')}
              </SectionHeading>

              <AmanahCard variant="outlined">
                <AmanahCardBody>
                  <div className="flex flex-wrap gap-2.5">
                    {values.images.map((url, index) => (
                      <div
                        key={`${url}-${index}`}
                        className="relative h-20 w-20 overflow-hidden rounded-[var(--amanah-radius-md)] bg-[var(--amanah-surface-raised)]"
                      >
                        <img
                          src={url}
                          alt=""
                          className="h-full w-full object-cover"
                        />

                        {index === 0 && (
                          <span className="absolute bottom-0 left-0 right-0 bg-[var(--amanah-primary)] px-1 py-0.5 text-center text-[9px] font-bold uppercase tracking-wide text-[var(--amanah-on-primary)]">
                            {t('cover')}
                          </span>
                        )}

                        <button
                          type="button"
                          onClick={() =>
                            handleRemoveImage(index)
                          }
                          aria-label={t('removeImage')}
                          className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-black/60 text-white transition hover:bg-black/80"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}

                    <AmanahButton
                      type="button"
                      variant="outline"
                      onClick={() =>
                        fileInputRef.current?.click()
                      }
                      className="h-20 w-20 flex-col gap-1 rounded-[var(--amanah-radius-md)] px-0"
                    >
                      <ImagePlus className="h-5 w-5" />

                      <span className="text-[11px]">
                        {t('add')}
                      </span>
                    </AmanahButton>

                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      multiple
                      className="hidden"
                      onChange={(event) =>
                        handleAddImages(
                          event.target.files,
                        )
                      }
                    />
                  </div>

                  <FieldHint>
                    {t('firstPhotoCoverHint')}
                  </FieldHint>
                </AmanahCardBody>
              </AmanahCard>
            </section>


            {/* Basic information */}
            <section>
              <SectionHeading icon={Tag}>
                {t('basicInformation')}
              </SectionHeading>

              <div className="space-y-4">
                <AmanahInput
                  label={t('listingTitle')}
                  value={values.title}
                  onChange={(event) =>
                    setValues((current) => ({
                      ...current,
                      title: event.target.value,
                    }))
                  }
                  placeholder={t('titlePlaceholder')}
                />

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <AmanahInput
                    label={t('filterPrice')}
                    type="number"
                    min={0}
                    max={MAX_MARKETPLACE_PRICE}
                    inputMode="decimal"
                    value={values.price}
                    onChange={(event) =>
                      setValues((current) => ({
                        ...current,
                        price: Number(
                          event.target.value,
                        ),
                      }))
                    }
                  />

                  <div>
                    <AmanahSelect
                      label={t('currency')}
                      value={values.currency}
                      onChange={(event) =>
                        setValues((current) => ({
                          ...current,
                          currency:
                            event.target.value,
                        }))
                      }
                    >
                      {MARKETPLACE_CURRENCY_OPTIONS.map(
                        (option) => (
                          <option
                            key={option.value}
                            value={option.value}
                          >
                            {option.label}
                          </option>
                        ),
                      )}
                    </AmanahSelect>

                    <FieldHint>
                      {t('priceSymbolHint', { symbol: currencySymbol(values.currency) })}
                    </FieldHint>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <AmanahSelect
                    label={t('listingCondition')}
                    value={values.condition}
                    onChange={(event) =>
                      setValues((current) => ({
                        ...current,
                        condition:
                          event.target.value as ListingFormValues['condition'],
                      }))
                    }
                  >
                    {MARKETPLACE_CONDITION_OPTIONS.map(
                      (option) => (
                        <option
                          key={option.value}
                          value={option.value}
                        >
                          {t(option.labelKey)}
                        </option>
                      ),
                    )}
                  </AmanahSelect>

                  <AmanahSelect
                    label={t('listingCategory')}
                    value={values.category}
                    onChange={(event) =>
                      handleCategoryChange(
                        event.target.value as ListingFormValues['category'],
                      )
                    }
                  >
                    {MARKETPLACE_CATEGORY_OPTIONS.map(
                      (option) => (
                        <option
                          key={option.value}
                          value={option.value}
                        >
                          {t(option.labelKey)}
                        </option>
                      ),
                    )}
                  </AmanahSelect>
                </div>

                {subcategories.length > 0 && (
                  <AmanahSelect
                    label={t('filterSubcategory')}
                    value={values.subcategory}
                    onChange={(event) =>
                      setValues((current) => ({
                        ...current,
                        subcategory:
                          event.target.value,
                      }))
                    }
                  >
                    <option value="">
                      {t('notSpecified')}
                    </option>

                    {subcategories.map((subcategory) => (
                      <option
                        key={subcategory}
                        value={subcategory}
                      >
                        {subcategory}
                      </option>
                    ))}
                  </AmanahSelect>
                )}

                <AmanahInput
                  label={t('quantity')}
                  type="number"
                  min={1}
                  max={999}
                  inputMode="numeric"
                  value={values.quantity}
                  onChange={(event) =>
                    setValues((current) => ({
                      ...current,
                      quantity: Math.max(
                        1,
                        Number(
                          event.target.value,
                        ) || 1,
                      ),
                    }))
                  }
                />

                <FieldHint>
                  {t('quantityHint')}
                </FieldHint>
              </div>
            </section>


            {/* Location */}
            <section>
              <SectionHeading icon={MapPin}>
                {t('listingLocation')}
              </SectionHeading>

              <div className="space-y-3">
                <LocationSuggestInput
                  label={t('listingLocation')}
                  value={values.location}
                  placeholder={t('cityAreaPlaceholder')}
                  placement="top"
                  onChange={(location) =>
                    setValues((current) => ({
                      ...current,
                      location,
                      latitude: null,
                      longitude: null,
                    }))
                  }
                  onPlaceSelect={(place) =>
                    setValues((current) => ({
                      ...current,
                      location: place.label,
                      latitude: place.latitude,
                      longitude: place.longitude,
                    }))
                  }
                />

                <div className="flex justify-end">
                  <AmanahButton
                    type="button"
                    variant={
                      hasPinnedLocation
                        ? 'secondary'
                        : 'outline'
                    }
                    size="small"
                    leadingIcon={
                      locationStatus === 'locating' || isFillingLocation ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Crosshair className="h-4 w-4" />
                      )
                    }
                    onClick={handlePinLocation}
                    disabled={
                      locationStatus === 'locating' || isFillingLocation
                    }
                  >
                    {hasPinnedLocation
                      ? t('removePinnedLocation')
                      : isFillingLocation
                      ? t('locating')
                      : t('useMyLocation')}
                  </AmanahButton>
                </div>

                <FieldHint>
                  {hasPinnedLocation
                    ? t('locationPinnedHint')
                    : locationStatus === 'denied'
                    ? t('locationDeniedHint')
                    : locationStatus === 'error'
                    ? t('locationDenied')
                    : t('locationPinHint')}
                </FieldHint>
              </div>
            </section>


            {/* Negotiation */}
            <AmanahCard variant="outlined">
              <AmanahCardBody>
                <AmanahCheckbox
                  label={t('negotiable')}
                  description={t('negotiableDescription')}
                  checked={values.isNegotiable}
                  onChange={(event) =>
                    setValues((current) => ({
                      ...current,
                      isNegotiable:
                        event.target.checked,
                    }))
                  }
                />
              </AmanahCardBody>
            </AmanahCard>


            {/* Category-specific fields */}
            {categoryFields.length > 0 && (
              <section>
                <SectionHeading icon={ListTree}>
                  {t('categoryDetails', {
                    category:
                      translateCategoryLabel(t, values.category) ?? '',
                  })}
                </SectionHeading>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {categoryFields.map((field) => (
                    <div key={field.key}>
                      {field.type === 'select' ? (
                        <AmanahSelect
                          label={`${field.label}${
                            field.unit
                              ? ` (${field.unit})`
                              : ''
                          }`}
                          value={
                            values.attributes[
                              field.key
                            ] ?? ''
                          }
                          onChange={(event) =>
                            setAttribute(
                              field.key,
                              event.target.value,
                            )
                          }
                        >
                          <option value="">
                            {tCommon('any')}
                          </option>

                          {field.options?.map(
                            (option) => (
                              <option
                                key={option}
                                value={option}
                              >
                                {option}
                              </option>
                            ),
                          )}
                        </AmanahSelect>
                      ) : (
                        <AmanahInput
                          label={`${field.label}${
                            field.unit
                              ? ` (${field.unit})`
                              : ''
                          }`}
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
                            values.attributes[
                              field.key
                            ] ?? ''
                          }
                          onChange={(event) =>
                            setAttribute(
                              field.key,
                              event.target.value,
                            )
                          }
                          placeholder={
                            field.placeholder
                          }
                        />
                      )}
                    </div>
                  ))}
                </div>

                <FieldHint>
                  {t('categoryFieldsHint')}
                </FieldHint>
              </section>
            )}


            {/* Description */}
            <section>
              <SectionHeading icon={Text}>
                {t('listingDescription')}
              </SectionHeading>

              <AmanahTextarea
                label={t('listingDescription')}
                value={values.description}
                onChange={(event) =>
                  setValues((current) => ({
                    ...current,
                    description:
                      event.target.value,
                  }))
                }
                rows={5}
                placeholder={t('descriptionPlaceholder')}
              />
            </section>


            {error && (
              <AmanahTypography
                variant="label"
                className="font-medium text-[var(--amanah-danger)]"
              >
                {error}
              </AmanahTypography>
            )}
          </div>


          {/* Preview */}
          <aside className="hidden w-[360px] shrink-0 overflow-y-auto border-l border-border bg-card px-5 py-5 lg:block">
            <AmanahTypography
              variant="label"
              muted
              className="mb-3 uppercase tracking-wide"
            >
              {tCommon('preview')}
            </AmanahTypography>

            <ListingPreview values={values} />
          </aside>
        </div>


        {/* Footer */}
        <div className="shrink-0 border-t border-border bg-card px-6 py-4">
          <div className="mb-3 flex items-center justify-center gap-1.5">
            <Coins className="h-3.5 w-3.5 text-[var(--amanah-text-muted)]" />

            <AmanahTypography
              variant="label"
              muted
              className="text-center normal-case tracking-normal"
            >
              {t('cashOnMeetupDisclaimer')}
            </AmanahTypography>
          </div>

          <div className="flex gap-3">
            {(!listing ||
              listing.status === 'DRAFT') && (
              <AmanahButton
                type="button"
                variant="outline"
                className="min-w-0 flex-1"
                onClick={() => handleSubmit(true)}
                disabled={isPending}
              >
                {t('saveDraft')}
              </AmanahButton>
            )}

            <AmanahButton
              type="button"
              className="min-w-0 flex-[1.35]"
              onClick={() => handleSubmit(false)}
              disabled={isPending}
              loading={isPending}
            >
              {isPending
                ? t('updating')
                : listing?.status === 'DRAFT'
                ? t('publishListing')
                : listing
                ? tCommon('saveChanges')
                : t('postListing')}
            </AmanahButton>
          </div>
        </div>

        {discardOpen && (
          <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="discard-listing-title"
              className="w-full max-w-sm rounded-[var(--amanah-radius-lg)] border border-border bg-card p-5 shadow-lg"
            >
              <AmanahTypography
                id="discard-listing-title"
                variant="heading"
                className="text-lg"
              >
                {t('unsavedChangesTitle')}
              </AmanahTypography>
              <AmanahTypography
                variant="label"
                muted
                className="mt-2 block normal-case tracking-normal"
              >
                {t('discardListingChanges')}
              </AmanahTypography>
              <div className="mt-5 flex justify-end gap-2">
                <AmanahButton
                  type="button"
                  variant="outline"
                  size="small"
                  onClick={() => setDiscardOpen(false)}
                >
                  {tCommon('cancel')}
                </AmanahButton>
                <AmanahButton
                  type="button"
                  variant="danger"
                  size="small"
                  onClick={discardAndClose}
                >
                  {t('discardChanges')}
                </AmanahButton>
              </div>
            </div>
          </div>
        )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
