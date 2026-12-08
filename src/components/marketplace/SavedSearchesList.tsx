'use client';

/**
 * The Saved searches view — reopen a stored filter set, or stop it alerting.
 *
 * Reopening is a plain navigation to `/marketplace?<queryString>`, because the stored
 * criteria are exactly the query the browse feed already reads. Nothing here has to know
 * what the filters mean.
 */
import { useRouter } from 'next/navigation';
import { formatDistanceToNow } from 'date-fns';
import { Bell, BellOff, Search, Trash2 } from 'lucide-react';
import { GetMarketplaceSavedSearch } from '@/types/definitions';
import {
  useDeleteSavedSearchMutation,
  useMarkSavedSearchOpenedMutation,
  useSavedSearchesQuery,
  useUpdateSavedSearchMutation,
} from '@/features/marketplace/hooks/useSavedSearchQueries';
import { useToast } from '@/hooks/useToast';
import { useTranslations } from 'next-intl';
import {
AmanahButton,
  AmanahCard,
  AmanahCardBody,
  AmanahBadge,
  AmanahIcon,
  AmanahSpinner,
  AmanahEmptyState,
} from '@/components/shared/amanah';

function SavedSearchRow({ search }: { search: GetMarketplaceSavedSearch }) {
  const t = useTranslations('marketplace');
  const tCommon = useTranslations('common');
  const router = useRouter();
  const update = useUpdateSavedSearchMutation();
  const remove = useDeleteSavedSearchMutation();
  const markOpened = useMarkSavedSearchOpenedMutation();
  const { showToast } = useToast();

  const open = () => {
    markOpened.mutate(search.id);
    router.push(`/marketplace?${search.queryString}`);
  };

  const toggleNotify = () => {
    update.mutate(
      { id: search.id, notify: !search.notify },
      {
        onSuccess: () =>
          showToast({
            title: search.notify ? t('alertsOff') : t('alertsOn'),
            type: 'success',
          }),
        onError: (err) =>
          showToast({
            title: err instanceof Error ? err.message : tCommon('failed'),
            type: 'error',
          }),
      },
    );
  };

  const handleDelete = () => {
    remove.mutate(search.id, {
      onSuccess: () => showToast({ title: t('savedSearchDeleted'), type: 'success' }),
      onError: (err) =>
        showToast({
          title: err instanceof Error ? err.message : tCommon('failed'),
          type: 'error',
        }),
    });
  };

  return (
    <li>
      <AmanahCard variant="outlined" className="rounded-xl border-border/60 bg-card">
        <AmanahCardBody className="flex items-center gap-3 p-3">
          <AmanahButton
            type="button"
            variant="ghost"
            onClick={open}
            className="min-h-0 flex-1 justify-start gap-3 p-0 text-left hover:bg-transparent">
            <AmanahIcon size={16} className="h-9 w-9 shrink-0 rounded-full bg-muted text-muted-foreground">
              <Search />
            </AmanahIcon>
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-center gap-2">
                <span className="truncate text-sm font-semibold text-foreground">{search.name}</span>
                {search.newMatchCount > 0 && (
                  <AmanahBadge variant="primary">
                    {search.newMatchCount > 99
                      ? `${t('newMatchCount', { count: 99 })}+`
                      : t('newMatchCount', { count: search.newMatchCount })}
                  </AmanahBadge>
                )}
              </span>
              <span className="mt-0.5 block text-xs text-muted-foreground">
                {t('savedAgo', {
                  timeAgo: formatDistanceToNow(new Date(search.createdAt), {
                    addSuffix: true,
                  }),
                })}
                {!search.notify && t('alertsOffSuffix')}
              </span>
            </span>
          </AmanahButton>

          <AmanahButton
            type="button"
            variant="ghost"
            onClick={toggleNotify}
            disabled={update.isPending}
            aria-label={search.notify ? t('turnAlertsOff') : t('turnAlertsOn')}
            aria-pressed={search.notify}
            className={
              search.notify
                ? 'min-h-0 h-8 w-8 shrink-0 rounded-full p-0 bg-primary/10 text-primary hover:bg-primary/20 disabled:opacity-60'
                : 'min-h-0 h-8 w-8 shrink-0 rounded-full p-0 bg-muted text-muted-foreground hover:bg-muted/70 disabled:opacity-60'
            }>
            {search.notify ? <Bell className="h-4 w-4" /> : <BellOff className="h-4 w-4" />}
          </AmanahButton>

          <AmanahButton
            type="button"
            variant="ghost"
            onClick={handleDelete}
            disabled={remove.isPending}
            aria-label={t('deleteSavedSearch')}
            className="min-h-0 h-8 w-8 shrink-0 rounded-full p-0 text-muted-foreground hover:bg-destructive/10 hover:text-destructive disabled:opacity-60">
            <Trash2 className="h-4 w-4" />
          </AmanahButton>
        </AmanahCardBody>
      </AmanahCard>
    </li>
  );
}

export function SavedSearchesList() {
  const t = useTranslations('marketplace');
  const { data: searches, isPending } = useSavedSearchesQuery();

  if (isPending) {
    return (
      <div className="flex justify-center py-10">
        <AmanahSpinner size="medium" label={t('loadingSavedSearches')} />
      </div>
    );
  }

  if (!searches || searches.length === 0) {
    return (
      <AmanahEmptyState
        icon={<Search className="h-6 w-6" />}
        title={t('noSavedSearchesTitle')}
        description={t('noSavedSearchesDescription')}
        className="rounded-2xl border border-dashed border-border/60"
      />
    );
  }

  return (
    <ul className="space-y-2">
      {searches.map((search) => (
        <SavedSearchRow key={search.id} search={search} />
      ))}
    </ul>
  );
}