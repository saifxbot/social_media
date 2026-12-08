'use client';

import useOnScreen from '@/hooks/useOnScreen';
import { InfiniteData, QueryKey, useInfiniteQuery } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { GetActivity } from '@/types/definitions';
import { Activity } from '@/components/activity';
import { useNotificationsReadStatusMutations } from '@/features/activity';
import { NO_PREV_DATA_LOADED } from '@/constants';
import { useNotificationsCountQuery } from '@/features/activity';
import { GenericLoading } from '@/components/shared/ui/feedback';
import { SomethingWentWrong } from '@/components/shared/ui/feedback';
import { getNotifications } from '@/lib/client_data_fetching/getNotifications';
import { cn } from '@/lib/cn';
import { ProfilePhotoOwn } from '@/components/shared/ui/profile';
import Link from 'next/link';
import { Bell, MessageSquare, UserRound } from 'lucide-react';

import {
  AmanahButton,
  AmanahEmptyState,
  AmanahSkeleton,
  AmanahTypography,
} from '@/components/shared/amanah';
import { useTranslations } from 'next-intl';

export function Notifications({ userId }: { userId: string }) {
  const t = useTranslations('videos');
  const tn = useTranslations('notifications');
  const { data: notificationCount } = useNotificationsCountQuery();
  const { data: archivedCount } = useNotificationsCountQuery({ archived: true });
  const [activeTab, setActiveTab] = useState<'all' | 'mentions' | 'archive'>('all');
  const isArchiveTab = activeTab === 'archive';
  const queryKey = ['users', userId, 'notifications', { archived: isArchiveTab }] as const;

  const { markAllAsReadMutation } = useNotificationsReadStatusMutations(queryKey);

  const bottomElRef = useRef<HTMLDivElement>(null);
  const isBottomOnScreen = useOnScreen(bottomElRef);
  const { data, error, isPending, isError, fetchNextPage, isFetchingNextPage, hasNextPage, fetchPreviousPage } =
    useInfiniteQuery<GetActivity[], Error, InfiniteData<GetActivity[], unknown>, QueryKey, number>({
      queryKey,
      initialPageParam: 0,
      queryFn: async ({ pageParam: cursor, direction }) => {
        const activities = await getNotifications({
          userId,
          cursor,
          direction,
          archived: isArchiveTab,
        });

        const isForwards = direction === 'forward';
        if (!activities.length && !isForwards) {
          // Prevent React Query from 'prepending' the data with an empty array
          throw new Error(NO_PREV_DATA_LOADED);
        }

        // If the direction is backwards, `activities` need to be reversed
        // to make sure that the latest activity is shown at the top
        return isForwards ? activities : activities.reverse();
      },
      getNextPageParam: (lastPage, pages) => {
        if (pages.length === 0) return undefined;
        if (lastPage.length === 0) return undefined;
        return lastPage.slice(-1)[0].id;
      },
      getPreviousPageParam: (firstPage) => {
        if (!firstPage?.length) return 0;
        return firstPage[0].id;
      },
      refetchOnWindowFocus: false,
      staleTime: Infinity,
      retry: false,
      enabled: !!userId,
    });

  useEffect(() => {
    if (isBottomOnScreen && hasNextPage) fetchNextPage();
  }, [isBottomOnScreen, hasNextPage, fetchNextPage]);

  useEffect(() => {
    const interval = setInterval(fetchPreviousPage, 5000);
    return () => clearInterval(interval);
  }, [fetchPreviousPage]);

  const markAllAsRead = useCallback(() => {
    markAllAsReadMutation.mutate();
  }, [markAllAsReadMutation]);

  const disabledMarkAll = !notificationCount || notificationCount === 0;
  const bottomLoaderStyle = useMemo(() => ({ display: data ? 'block' : 'none' }), [data]);

  const allNotifications = data?.pages.flat() ?? [];
  const mentionNotifications = useMemo(
    () =>
      allNotifications.filter(
        (n) => n.type === 'POST_MENTION' || n.type === 'COMMENT_MENTION' || n.type === 'REPLY_MENTION',
      ),
    [allNotifications],
  );
  const displayed = activeTab === 'mentions' ? mentionNotifications : allNotifications;

  return (
    <div className="min-w-0 w-full text-[var(--amanah-text)]">
      {/* Top Header */}
      <div className="mb-6 flex items-center justify-between">
        <AmanahTypography variant="heading" className="text-2xl font-bold text-[var(--amanah-text)]">
          {tn('title')}
        </AmanahTypography>
        <div className="flex items-center gap-3">
          <Link
            href="/discover"
            aria-label="Discover people"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-[var(--amanah-border)] bg-[var(--amanah-surface)] text-[var(--amanah-text-muted)] transition-colors hover:bg-[var(--amanah-hover)] hover:text-[var(--amanah-text)]">
            <UserRound className="h-4 w-4" />
          </Link>
          <Link
            href="/messages/all"
            aria-label="Messages"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-[var(--amanah-border)] bg-[var(--amanah-surface)] text-[var(--amanah-text-muted)] transition-colors hover:bg-[var(--amanah-hover)] hover:text-[var(--amanah-text)]">
            <MessageSquare className="h-4 w-4" />
          </Link>
          <div className="h-9 w-9 overflow-hidden rounded-full border border-[var(--amanah-border)] shadow-sm">
            <ProfilePhotoOwn />
          </div>
        </div>
      </div>

      {/* Tabs Row */}
      <div className="mb-6 flex min-w-0 flex-col gap-2 border-b border-[var(--amanah-border)] sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-x-4">
        <div className="flex min-w-0 max-w-full items-stretch gap-4 overflow-x-auto sm:gap-6">
          <button
            type="button"
            onClick={() => setActiveTab('all')}
            className={cn(
              'relative flex shrink-0 items-center gap-2 whitespace-nowrap py-3 text-sm font-semibold transition-colors focus-visible:outline-none',
              activeTab === 'all'
                ? 'text-[var(--amanah-text)]'
                : 'text-[var(--amanah-text-muted)] hover:text-[var(--amanah-text)]',
            )}>
            <span>{tn('tabAll')}</span>
            <span className="inline-flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-full bg-[var(--amanah-primary-soft)] px-1.5 text-[11px] font-bold text-[var(--amanah-primary)]">
              {notificationCount ?? 0}
            </span>
            {activeTab === 'all' && (
              <span className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-[var(--amanah-primary)]" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('mentions')}
            className={cn(
              'relative flex shrink-0 items-center gap-2 whitespace-nowrap py-3 text-sm font-semibold transition-colors focus-visible:outline-none',
              activeTab === 'mentions'
                ? 'text-[var(--amanah-text)]'
                : 'text-[var(--amanah-text-muted)] hover:text-[var(--amanah-text)]',
            )}>
            <span>{tn('tabMentions')}</span>
            {mentionNotifications.length > 0 && (
              <span className="inline-flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-full bg-[var(--amanah-surface-muted)] px-1.5 text-[11px] font-bold text-[var(--amanah-text-muted)]">
                {mentionNotifications.length}
              </span>
            )}
            {activeTab === 'mentions' && (
              <span className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-[var(--amanah-primary)]" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('archive')}
            className={cn(
              'relative flex shrink-0 items-center gap-2 whitespace-nowrap py-3 text-sm font-semibold transition-colors focus-visible:outline-none',
              activeTab === 'archive'
                ? 'text-[var(--amanah-text)]'
                : 'text-[var(--amanah-text-muted)] hover:text-[var(--amanah-text)]',
            )}>
            <span>{tn('tabArchived')}</span>
            <span className="inline-flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-full bg-[var(--amanah-surface-muted)] px-1.5 text-[11px] font-bold text-[var(--amanah-text-muted)]">
              {archivedCount ?? 0}
            </span>
            {activeTab === 'archive' && (
              <span className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-[var(--amanah-primary)]" />
            )}
          </button>
        </div>

        <AmanahButton
          variant="ghost"
          size="small"
          onClick={markAllAsRead}
          disabled={disabledMarkAll || markAllAsReadMutation.isPending}
          className="shrink-0 self-end whitespace-nowrap text-xs font-semibold text-[var(--amanah-primary)] hover:bg-transparent hover:opacity-80 sm:self-auto">
          {tn('markAllAsRead')}
        </AmanahButton>
      </div>

      {/* List */}
      <div className="space-y-2">
        {isPending ? (
          <div className="space-y-4 py-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="flex gap-4 p-4">
                <AmanahSkeleton className="h-10 w-10 rounded-full" />
                <div className="flex-1 space-y-2">
                  <AmanahSkeleton className="h-4 w-3/4 rounded" />
                  <AmanahSkeleton className="h-3 w-1/2 rounded" />
                </div>
              </div>
            ))}
          </div>
        ) : displayed.length === 0 ? (
          <div className="py-16">
            <AmanahEmptyState
              icon={<Bell className="h-10 w-10 text-[var(--amanah-primary)]" />}
              title={t('allCaughtUp')}
              description={t('followCreatorsEmpty')}
              actionLabel={t('discoverCreators')}
              actionHref="/discover"
            />
          </div>
        ) : (
          displayed.map((activity) => (
            <Activity key={activity.id} customQueryKey={queryKey} isArchived={isArchiveTab} {...activity} />
          ))
        )}
      </div>

      <div className="min-h-[16px]" ref={bottomElRef} style={bottomLoaderStyle}>
        {isFetchingNextPage && <GenericLoading>{tn('loadingMore')}</GenericLoading>}
      </div>
      {isError && error.message !== NO_PREV_DATA_LOADED && <SomethingWentWrong />}

      {process.env.NODE_ENV === 'development' && <SeedNotificationsButton userId={userId} />}
    </div>
  );
}

function SeedNotificationsButton({ userId }: { userId: string }) {
  const [status, setStatus] = useState<'idle' | 'loading' | 'done' | 'error'>('idle');
  const [message, setMessage] = useState('');
  const qc = useQueryClient();

  const handleSeed = async () => {
    setStatus('loading');
    try {
      const res = await fetch('/api/dev/seed-notifications', { method: 'POST' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? 'Error seeding notifications');
      setMessage(`Seeded ${json.seeded} notifications from "${json.sender}".`);
      setStatus('done');
      qc.invalidateQueries({ queryKey: ['users', userId, 'notifications'] });
      qc.invalidateQueries({ queryKey: ['users', userId, 'notifications', 'count'] });
      qc.invalidateQueries({ queryKey: ['users', userId, 'notifications', 'count', 'archived'] });
    } catch (e: any) {
      setMessage(e.message);
      setStatus('error');
    }
  };

  return (
    <div className="mt-8 rounded-xl border border-dashed border-amber-400 bg-amber-50 p-4 dark:bg-amber-950/20">
      <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-amber-600 dark:text-amber-400">
        Dev only — seed test notifications
      </p>
      <button
        onClick={handleSeed}
        disabled={status === 'loading'}
        className="rounded-lg bg-amber-500 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-amber-600 disabled:opacity-60">
        {status === 'loading' ? 'Seeding…' : 'Seed 5 test notifications'}
      </button>
      {message && <p className={`mt-2 text-sm ${status === 'error' ? 'text-red-500' : 'text-green-600'}`}>{message}</p>}
    </div>
  );
}
