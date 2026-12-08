'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useIsMutating } from '@tanstack/react-query';
import { UsersRound } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useFriendsMutations, useFriendSuggestionsQuery } from '@/features/friends';
import { GetUser } from '@/types/definitions';
import {
  AmanahCard,
  AmanahFollowRow,
  AmanahPanelHeader,
  AmanahSkeleton,
  AmanahSponsoredCard,
} from '@/components/shared/amanah';
import { cn } from '@/lib/cn';

interface SponsoredItem {
  id: string;
  name: string;
  image: string;
}

/** Static brand placements for the sidebar (not Ads Manager inventory). */
const SPONSORED: SponsoredItem[] = [
  { id: '1', name: 'Tana', image: '/images/sponsors/bc943eeb8d0c264a26738a30a9793ab4ad1bc9a1.png' },
  { id: '2', name: 'Sponsor 2', image: '/images/sponsors/65b7b811019d78e670c894b969d220b3535dff4a.png' },
  { id: '3', name: 'Lemtha', image: '/images/sponsors/061a261f794dbd3d95980fd30661b8ba683812a7.png' },
  { id: '4', name: 'Muqam', image: '/images/sponsors/fca7ef9630d89f97281dbe0c64a17123abf365f6.png' },
  { id: '5', name: 'Tawazn', image: '/images/sponsors/907e713f2f55bee2b84e60134dba8b5250da43f2.png' },
  { id: '6', name: 'Zain', image: '/images/sponsors/2dec7af6d30020fd0b2158a0f8c225d898480d60.png' },
];

const SUGGESTED_SKELETON_IDS = ['one', 'two', 'three'];

function SuggestedSkeletonRow() {
  return (
    <div className="flex items-center gap-3">
      <AmanahSkeleton className="h-10 w-10 rounded-full" />
      <div className="flex-1 space-y-1.5">
        <AmanahSkeleton className="h-3 w-24 rounded" />
        <AmanahSkeleton className="h-2.5 w-16 rounded" />
      </div>
    </div>
  );
}

function SuggestedUserRow({ user }: { user: GetUser }) {
  const t = useTranslations('feed');
  const { sendRequestMutation } = useFriendsMutations({ targetUserId: user.id });
  const friendStatus = user.friendStatus ?? 'NONE';

  const handleSendRequest = useCallback(() => {
    sendRequestMutation.mutate();
  }, [sendRequestMutation]);

  const actionLabel =
    friendStatus === 'FRIENDS' ? t('friends') : friendStatus === 'NONE' ? t('addFriend') : t('requested');

  return (
    <AmanahFollowRow
      name={user.name || user.username || t('amanahUser')}
      avatar={user.profilePhoto}
      href={user.username ? `/${user.username}` : undefined}
      actionLabel={actionLabel}
      onAction={friendStatus === 'NONE' ? handleSendRequest : undefined}
      disabled={sendRequestMutation.isPending || friendStatus !== 'NONE'}
    />
  );
}

/** How many suggested profiles to show at once — enough to be useful, few enough to stay calm. */
const SUGGESTED_LIMIT = 3;
// Fetch extra so a burst of "Add Friend" clicks (each removes a row from the cache right away)
// still leaves candidates to show while the list refetches, and "See all" knows there are more.
const SUGGESTED_FETCH_LIMIT = 10;
/** Sponsored placements rotate in a single slot instead of stacking. */
const SPONSORED_ROTATE_MS = 7000;

function SponsoredSlot() {
  const t = useTranslations('feed');
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused || SPONSORED.length < 2) return;
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduceMotion) return;
    const id = window.setInterval(() => setIndex((i) => (i + 1) % SPONSORED.length), SPONSORED_ROTATE_MS);
    return () => window.clearInterval(id);
  }, [paused]);

  const item = SPONSORED[index];

  return (
    <div onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
      <div className="mb-2 flex items-center justify-between">
        <span className="text-xs font-medium uppercase tracking-wide text-[var(--amanah-text-muted)]">
          {t('sponsored')}
        </span>
        {SPONSORED.length > 1 && (
          <div className="flex items-center gap-1" role="tablist" aria-label={t('sponsored')}>
            {SPONSORED.map((s, i) => (
              <button
                key={s.id}
                type="button"
                role="tab"
                aria-selected={i === index}
                aria-label={s.name}
                onClick={() => setIndex(i)}
                className={cn(
                  'h-1.5 rounded-full transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--amanah-primary)]',
                  i === index ? 'w-4 bg-[var(--amanah-primary)]' : 'w-1.5 bg-[var(--amanah-border)]',
                )}
              />
            ))}
          </div>
        )}
      </div>
      <AmanahSponsoredCard
        key={item.id}
        name={item.name}
        image={item.image}
        showBadge={false}
        imageClassName="h-28"
        className="duration-300 animate-in fade-in"
      />
      <p className="mt-1.5 truncate text-xs font-medium text-[var(--amanah-text)]">{item.name}</p>
    </div>
  );
}

export function FeedSidebar() {
  const t = useTranslations('feed');
  const common = useTranslations('common');
  const router = useRouter();
  const {
    data: suggestionCandidates = [],
    isLoading: suggestionsLoading,
    isError,
    refetch,
    isFetching,
  } = useFriendSuggestionsQuery({ limit: SUGGESTED_FETCH_LIMIT });
  const suggestedUsers = suggestionCandidates.slice(0, SUGGESTED_LIMIT);
  // Friend requests in flight, or a refetch topping the list back up, both mean more
  // candidates may be on the way. Hold the three slots with skeletons instead of collapsing.
  const friendMutationsInFlight = useIsMutating({ mutationKey: ['friends', 'mutation'] });
  const refilling = isFetching || friendMutationsInFlight > 0;
  const missingSlots = refilling ? SUGGESTED_LIMIT - suggestedUsers.length : 0;
  const retrySuggestions = useCallback(() => {
    refetch();
  }, [refetch]);
  const showSuggestions = useCallback(() => router.push('/friends?tab=suggestions'), [router]);

  return (
    // Fixed-height, non-scrolling rail: the page already has the left menu and the feed
    // as scroll areas. top clears the sticky navbar; the height stops above the floating
    // messaging dock (bottom-right) so nothing sits behind it.
    <aside className="order-last block w-full min-w-0 shrink-0 lg:sticky lg:top-20 lg:z-10 lg:w-full lg:self-start">
      <div className="lg:max-h-[calc(100vh-10rem)] lg:overflow-hidden">
        {/* Single card: Suggested + Sponsored */}
        <AmanahCard variant="glass" className="border-border/40 p-4">
          {/* Suggested */}
          <div>
            <AmanahPanelHeader
              title={t('suggested')}
              onAction={showSuggestions}
              actionLabel={suggestionCandidates.length > SUGGESTED_LIMIT ? t('seeAll') : undefined}
              className="mb-3"
            />

            <div className="space-y-3">
              {suggestionsLoading ? (
                SUGGESTED_SKELETON_IDS.map((skeletonId) => <SuggestedSkeletonRow key={skeletonId} />)
              ) : isError ? (
                <div role="status" className="rounded-lg border border-dashed border-border p-4 text-center">
                  <p className="text-sm text-muted-foreground">{common('couldntLoadContent')}</p>
                  <button
                    type="button"
                    disabled={isFetching}
                    onClick={retrySuggestions}
                    className="mt-2 text-sm font-medium text-primary disabled:opacity-50">
                    {common('tryAgain')}
                  </button>
                </div>
              ) : suggestedUsers.length > 0 || refilling ? (
                <>
                  {suggestedUsers.map((user) => (
                    <SuggestedUserRow key={user.id} user={user} />
                  ))}
                  {SUGGESTED_SKELETON_IDS.slice(0, missingSlots).map((skeletonId) => (
                    <SuggestedSkeletonRow key={skeletonId} />
                  ))}
                </>
              ) : (
                <div className="bg-[var(--amanah-surface-raised)]/50 rounded-lg border border-dashed border-[var(--amanah-border)] px-4 py-4 text-center">
                  <span className="bg-[var(--amanah-primary)]/10 mx-auto grid h-9 w-9 place-items-center rounded-full text-[var(--amanah-primary)]">
                    <UsersRound className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <p className="mt-2 text-sm font-semibold text-[var(--amanah-text)]">{t('noSuggestionsTitle')}</p>
                  <p className="mt-1 text-xs leading-5 text-[var(--amanah-text-muted)]">
                    {t('noSuggestionsDescription')}
                  </p>
                </div>
              )}
            </div>
          </div>

          <div aria-hidden className="my-4 h-px w-full bg-border/30" />

          {/* Sponsored — one placement at a time */}
          <SponsoredSlot />
        </AmanahCard>
      </div>
    </aside>
  );
}
