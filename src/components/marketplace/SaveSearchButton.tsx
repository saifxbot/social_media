'use client';

/**
 * "Save search" — stores the filters currently applied to the browse feed.
 *
 * Disabled while the feed is unfiltered: saving "everything" would be an alert on every
 * listing posted, which the API rejects anyway. The default name is built on the client
 * because the category display labels live with the category icons.
 */
import { useMemo } from 'react';
import { BookmarkPlus } from 'lucide-react';
import { MarketplaceBrowseFilters } from '@/features/marketplace/browseFilters';
import { describeSavedSearch, isEmptySavedSearch, savedSearchQueryFromFilters } from '@/features/marketplace/savedSearch';
import { useCreateSavedSearchMutation } from '@/features/marketplace/hooks/useSavedSearchQueries';
import { useToast } from '@/hooks/useToast';
import { AmanahButton } from '@/components/shared/amanah';
import { useTranslations } from 'next-intl';
import { translateCategoryLabel } from './createListingForm';

export function SaveSearchButton({ filters, className }: { filters: MarketplaceBrowseFilters; className?: string }) {
  const t = useTranslations('marketplace');
  const tCommon = useTranslations('common');
  const create = useCreateSavedSearchMutation();
  const { showToast } = useToast();

  const queryString = useMemo(() => savedSearchQueryFromFilters(filters), [filters]);
  const isEmpty = isEmptySavedSearch(queryString);

  const handleSave = () => {
    create.mutate(
      {
        queryString,
        name: describeSavedSearch(queryString, translateCategoryLabel(t, filters.category)),
      },
      {
        onSuccess: () => showToast({ title: t('searchSavedToast'), type: 'success' }),
        onError: (err) =>
          showToast({
            title: err instanceof Error ? err.message : tCommon('failed'),
            type: 'error',
          }),
      },
    );
  };

  return (
    <AmanahButton
      type="button"
      variant="outline"
      size="small"
      onClick={handleSave}
      disabled={isEmpty || create.isPending}
      title={isEmpty ? t('applyFilterFirst') : t('saveSearchTitle')}
      leadingIcon={<BookmarkPlus className="h-3.5 w-3.5" />}
      className={
        'min-h-0 shrink-0 gap-1.5 rounded-full border-border bg-card px-3 py-1.5 text-xs font-semibold text-foreground shadow-sm hover:bg-muted' +
        (className ? ` ${className}` : '')
      }>
      {t('saveSearch')}
    </AmanahButton>
  );
}
