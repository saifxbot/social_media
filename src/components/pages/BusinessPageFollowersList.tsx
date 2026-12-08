'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSession } from 'next-auth/react';
import { ProfilePhoto } from '@/components/shared/ui/profile';
import { ProfileActionButtons } from '@/components/profile';
import type { BusinessPageFollower } from '@/lib/businessPage/followers';
import { AmanahEmptyState, AmanahSpinner } from '@/components/shared/amanah';
import InfiniteScrollTrigger from '@/components/shared/misc/InfiniteScrollTrigger';
import { useTranslations } from 'next-intl';

type BusinessPageFollowersListProps = {
  pageId: string;
  limit?: number;
  compact?: boolean;
  emptyMessage?: string;
};

export function BusinessPageFollowersList({
  pageId,
  limit = 20,
  compact = false,
  emptyMessage,
}: BusinessPageFollowersListProps) {
  const t = useTranslations('pages');
  const { data: session } = useSession();
  const [followers, setFollowers] = useState<BusinessPageFollower[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [page, setPage] = useState(1);
  const resolvedEmptyMessage = emptyMessage ?? t('noFollowersYet');

  const fetchFollowers = useCallback(
    async (pageNum: number, append: boolean) => {
      if (pageNum === 1) setLoading(true);
      else setLoadingMore(true);

      try {
        const res = await fetch(`/api/business-pages/${pageId}/followers?page=${pageNum}&limit=${limit}`);
        if (!res.ok) return;
        const data = await res.json();
        setTotal(data.total ?? 0);
        setFollowers((prev) => (append ? [...prev, ...data.followers] : data.followers));
        setPage(pageNum);
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [limit, pageId],
  );

  useEffect(() => {
    fetchFollowers(1, false);
  }, [fetchFollowers]);

  const hasMore = followers.length < total;
  const loadNextPage = useCallback(() => fetchFollowers(page + 1, true), [fetchFollowers, page]);

  if (loading) {
    return (
      <div className={`flex items-center justify-center text-muted-foreground ${compact ? 'py-6' : 'py-16'}`}>
        <AmanahSpinner size="large" />
      </div>
    );
  }

  if (followers.length === 0) {
    return <AmanahEmptyState title={resolvedEmptyMessage} className={compact ? 'py-6' : 'py-16'} />;
  }

  return (
    <div className={compact ? '' : 'mt-4 space-y-4'}>
      {!compact && (
        <div className="rounded-lg border border-border/50 bg-card/60 px-4 py-3">
          <h2 className="text-lg font-bold text-foreground">{t('tabFollowers')}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{t('followersPeopleFollow', { count: total })}</p>
        </div>
      )}

      <div className={compact ? '' : 'overflow-hidden rounded-lg border border-border/50 bg-card/60'}>
        <ul className={compact ? 'divide-y divide-border/40' : 'divide-y divide-border/40'}>
          {followers.map((follower) => {
            const isSelf = session?.user?.id === follower.userId;
            const followedLabel = new Date(follower.followedAt).toLocaleDateString('en-US', {
              month: 'short',
              day: 'numeric',
              year: 'numeric',
            });

            return (
              <li key={follower.userId} className={`flex items-center gap-3 ${compact ? 'px-3 py-2.5' : 'px-4 py-3'}`}>
                <div className={compact ? 'h-10 w-10 shrink-0' : 'h-12 w-12 shrink-0'}>
                  <ProfilePhoto
                    name={follower.name}
                    username={follower.username}
                    photoUrl={follower.profilePhoto}
                    fallbackAvatarClassName={compact ? 'text-sm' : 'text-lg'}
                  />
                </div>

                <div className="min-w-0 flex-1">
                  <Link
                    href={`/${follower.username}`}
                    className={`block truncate font-semibold text-foreground hover:underline ${
                      compact ? 'text-sm' : 'text-base'
                    }`}>
                    {follower.name}
                  </Link>
                  <p className="truncate text-xs text-muted-foreground">
                    @{follower.username}
                    {!compact && ` · ${t('followedOn', { date: followedLabel })}`}
                  </p>
                </div>

                {!compact && !isSelf && (
                  <div className="shrink-0">
                    <ProfileActionButtons targetUserId={follower.userId} />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </div>

      {!compact && <InfiniteScrollTrigger hasMore={hasMore} isLoading={loadingMore} onLoadMore={loadNextPage} />}
    </div>
  );
}
