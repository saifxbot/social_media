'use client';

import { ProfileActionButtons } from '@/components/profile';
import { AmanahAvatar } from '@/components/shared/amanah';
import { memo } from 'react';
import { useTranslations } from 'next-intl';
import { useUserQuery } from '@/features/profile';
import { useSession } from 'next-auth/react';
import { cn } from '@/lib/cn';
import Link from 'next/link';

export const DiscoverProfile = memo(
  ({ userId }: { userId: string }) => {
    /**
     * Since the query function of <DiscoverProfiles> already created a query
     * cache for the user data, we can just access it here using the `useUserQuery()`
     */
    const t = useTranslations('discover');
    const tCommon = useTranslations('common');
    const { data: user, isPending, isError } = useUserQuery(userId);
    const { data: session } = useSession();

    if (isPending) return <div className="h-64 animate-pulse rounded-[var(--amanah-radius-media)] bg-[var(--amanah-surface-raised)]" />;
    if (isError) return null;
    if (!user) return null;

    return (
      <div className="overflow-hidden rounded-[var(--amanah-radius-media)] border border-[var(--amanah-border)] bg-[var(--amanah-surface)] shadow-[var(--amanah-shadow-1)] transition-transform hover:scale-[1.01]">
        <div
          className={cn(
            'flex flex-col items-center gap-4 py-8 px-4',
            user.gender === 'MALE' && 'bg-gradient-to-r from-blue-200/40 to-blue-300/40 dark:from-blue-900/20 dark:to-blue-800/20',
            user.gender === 'FEMALE' && 'bg-gradient-to-r from-pink-200/40 to-pink-300/40 dark:from-pink-900/20 dark:to-pink-800/20',
            !user.gender && 'bg-[var(--amanah-surface-raised)]',
          )}>
          <AmanahAvatar
            src={user.profilePhoto}
            name={user.name}
            size="large"
            className="!h-24 !w-24 border-4 border-[var(--amanah-surface)] shadow-md"
          />
          {/* Only show the action buttons when the profile is not the user's. */}
          {session?.user.id !== user.id && <ProfileActionButtons targetUserId={user.id} />}
        </div>
        <div className="flex flex-col items-center py-6 px-4 text-center">
          <h2 className="mb-1 cursor-pointer text-xl font-bold text-[var(--amanah-text)]">
            <Link href={user.username ? `/${user.username}` : '#'} className="hover:text-[var(--amanah-primary)] transition-colors">
              {user.name}
            </Link>
          </h2>
          <p className="mb-4 text-xs text-[var(--amanah-text-muted)] line-clamp-2">{user.bio || t('noBioYet')}</p>
          <div className="flex gap-6 text-sm font-semibold text-[var(--amanah-text)]">
            <p className="flex justify-center gap-1">
              <span>{user.followerCount ?? 0}</span>{' '}
              <span className="font-normal text-[var(--amanah-text-muted)]">{tCommon('followers')}</span>
            </p>
            <p className="flex justify-center gap-1">
              <span>{user.followingCount ?? 0}</span>{' '}
              <span className="font-normal text-[var(--amanah-text-muted)]">{tCommon('following')}</span>
            </p>
          </div>
        </div>
      </div>
    );
  },
  (prevProps, nextProps) => prevProps.userId === nextProps.userId,
);

DiscoverProfile.displayName = 'DiscoverProfile';
