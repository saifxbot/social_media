'use client';

import { type MouseEvent, useCallback } from 'react';
import { Ban } from 'lucide-react';
import { useTranslations } from 'next-intl';
import {
  AmanahAvatar,
  AmanahBadge,
  AmanahButton,
  AmanahEmptyState,
  AmanahFriendCard,
} from '@/components/shared/amanah';
import { useBlockedUsersQuery, useUserBlockMutations } from '../hooks';

interface BlockedAccountsListProps {
  /** `cards` matches the Friends grid. `list` is a vertical settings row. */
  variant?: 'cards' | 'list';
}

export function BlockedAccountsList({ variant = 'list' }: BlockedAccountsListProps) {
  const t = useTranslations('settings');
  const tCommon = useTranslations('common');
  const { data: blockedAccounts = [], isPending, isError } = useBlockedUsersQuery();
  const { unblockMutation } = useUserBlockMutations();

  const handleUnblock = useCallback(
    (event: MouseEvent<HTMLButtonElement>) => {
      const id = event.currentTarget.dataset.userId;
      if (id) unblockMutation.mutate(id);
    },
    [unblockMutation],
  );

  if (isPending) {
    if (variant === 'cards') {
      return (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {['blocked-one', 'blocked-two', 'blocked-three', 'blocked-four'].map((skeletonId) => (
            <AmanahFriendCard
              key={skeletonId}
              name={t('loadingBlockedUser')}
              className="min-h-64 animate-pulse opacity-50"
            />
          ))}
        </div>
      );
    }
    return <p className="py-4 text-center text-sm text-muted-foreground">{t('loadingBlockedAccounts')}</p>;
  }

  if (isError) {
    return <p className="py-4 text-center text-sm text-destructive-foreground">{t('loadBlockedError')}</p>;
  }

  if (blockedAccounts.length === 0) {
    if (variant === 'cards') {
      return (
        <AmanahEmptyState
          icon={<Ban className="h-7 w-7" />}
          title={t('noBlockedAccountsTitle')}
          description={t('noBlockedAccountsDescription')}
        />
      );
    }
    return <p className="py-4 text-center text-sm text-muted-foreground">{t('noBlockedAccounts')}</p>;
  }

  if (variant === 'cards') {
    return (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {blockedAccounts.map((account) => {
          const displayName = account.name || account.username || t('blockedUserFallback');
          return (
            <AmanahFriendCard
              key={account.id}
              name={displayName}
              username={account.username}
              avatar={account.profilePhoto}
              coverPhoto={account.coverPhoto}
              bio={account.bio}
              meta={
                account.followerCount !== undefined
                  ? tCommon('followersCount', { count: account.followerCount })
                  : undefined
              }
              badge={account.gender ? <AmanahBadge variant="neutral">{account.gender.toLowerCase()}</AmanahBadge> : undefined}
              actions={
                <AmanahButton
                  fullWidth
                  variant="outline"
                  size="small"
                  data-user-id={account.id}
                  onClick={handleUnblock}
                  disabled={unblockMutation.isPending}
                  loading={unblockMutation.isPending && unblockMutation.variables === account.id}>
                  {t('unblock')}
                </AmanahButton>
              }
            />
          );
        })}
      </div>
    );
  }

  return (
    <ul className="divide-y divide-border/30">
      {blockedAccounts.map((account) => {
        const displayName = account.name || account.username || t('blockedUserFallback');
        return (
          <li key={account.id} className="flex items-center justify-between gap-3 py-3">
            <div className="flex min-w-0 items-center gap-3">
              <AmanahAvatar name={displayName} src={account.profilePhoto} size="medium" />
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-[var(--amanah-text)]">{displayName}</p>
                {account.username && (
                  <p className="truncate text-xs text-[var(--amanah-text-muted)]">@{account.username}</p>
                )}
              </div>
            </div>
            <AmanahButton
              variant="ghost"
              size="small"
              data-user-id={account.id}
              onClick={handleUnblock}
              disabled={unblockMutation.isPending}
              loading={unblockMutation.isPending && unblockMutation.variables === account.id}>
              {t('unblock')}
            </AmanahButton>
          </li>
        );
      })}
    </ul>
  );
}
