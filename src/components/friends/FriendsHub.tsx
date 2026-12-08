'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { Users, UserPlus, Sparkles, Inbox, Ban } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useSessionUserData } from '@/hooks/useSessionUserData';
import { GetUser } from '@/types/definitions';
import { AmanahEmptyState, AmanahFriendCard, AmanahTab, AmanahTabList, AmanahTabs } from '@/components/shared/amanah';
import { BlockedAccountsList, useBlockedUsersQuery } from '@/features/blocks';
import { useFriendSuggestionsQuery } from '@/features/friends';
import { FriendCard } from './FriendCard';

// Each friends list (friends, suggestions) loads up to this many profiles in one request.
const FRIENDS_PAGE_LIMIT = 100;

const FRIEND_SKELETON_IDS = ['friend-one', 'friend-two', 'friend-three', 'friend-four'];

interface FriendRequestEntry {
  requestId: number;
  user: GetUser;
}

export function FriendsHub() {
  const t = useTranslations('friends');
  const common = useTranslations('common');
  const [user] = useSessionUserData();
  const searchParams = useSearchParams();
  const [activeTab, setActiveTab] = useState<'all' | 'suggestions' | 'requests' | 'blocked'>(
    searchParams?.get('tab') === 'suggestions'
      ? 'suggestions'
      : searchParams?.get('tab') === 'requests'
      ? 'requests'
      : searchParams?.get('tab') === 'blocked'
      ? 'blocked'
      : 'all',
  );

  const searchQuery = searchParams?.get('search') ?? '';
  const userId = user?.id;

  useEffect(() => {
    const tab = searchParams?.get('tab');
    if (tab === 'suggestions' || tab === 'requests' || tab === 'blocked') {
      setActiveTab(tab);
    }
  }, [searchParams]);

  // 1. Fetch Friends (mutual friendships)
  const { data: friendsList, isLoading: isFriendsLoading } = useQuery<GetUser[]>({
    queryKey: ['friends', 'all', userId],
    queryFn: async () => {
      if (!userId) return [];
      const res = await fetch(`/api/users?following-of=${userId}&limit=${FRIENDS_PAGE_LIMIT}`);
      if (!res.ok) return [];
      const data = await res.json();
      return data || [];
    },
    enabled: !!userId,
  });

  // 2. Fetch Suggestions (category & gender filtered recommendations + discover users)
  const {
    data: suggestionsList,
    isLoading: isSuggestionsLoading,
    isError: suggestionsError,
    refetch: refetchSuggestions,
    isFetching: fetchingSuggestions,
  } = useFriendSuggestionsQuery({ limit: FRIENDS_PAGE_LIMIT });
  const retrySuggestions = useCallback(() => {
    refetchSuggestions();
  }, [refetchSuggestions]);

  // 3. Fetch pending friend requests (incoming and outgoing)
  const { data: incomingRequests, isLoading: isIncomingLoading } = useQuery<FriendRequestEntry[]>({
    queryKey: ['friends', 'requests', 'incoming', userId],
    queryFn: async () => {
      if (!userId) return [];
      const res = await fetch(`/api/users/${userId}/friend-requests?direction=incoming`);
      if (!res.ok) return [];
      return (await res.json()) || [];
    },
    enabled: !!userId,
  });

  const { data: outgoingRequests, isLoading: isOutgoingLoading } = useQuery<FriendRequestEntry[]>({
    queryKey: ['friends', 'requests', 'outgoing', userId],
    queryFn: async () => {
      if (!userId) return [];
      const res = await fetch(`/api/users/${userId}/friend-requests?direction=outgoing`);
      if (!res.ok) return [];
      return (await res.json()) || [];
    },
    enabled: !!userId,
  });

  // 4. Fetch blocked accounts (for the tab count)
  const { data: blockedAccounts } = useBlockedUsersQuery();

  // Filter lists based on search query
  const filteredFriends = (friendsList || []).filter((item) => {
    if (!searchQuery.trim()) return true;
    const query = searchQuery.toLowerCase();
    return (
      item.name?.toLowerCase().includes(query) ||
      item.username?.toLowerCase().includes(query) ||
      item.bio?.toLowerCase().includes(query)
    );
  });

  const filteredSuggestions = (suggestionsList || []).filter((item) => {
    // Strict gender filtering for suggestions: Male only sees Male, Female only sees Female.
    // Exclude users whose gender is unset/null or opposite gender.
    if (user?.gender) {
      if (!item.gender || item.gender !== user.gender) {
        return false;
      }
    }
    if (!searchQuery.trim()) return true;
    const query = searchQuery.toLowerCase();
    return (
      item.name?.toLowerCase().includes(query) ||
      item.username?.toLowerCase().includes(query) ||
      item.bio?.toLowerCase().includes(query)
    );
  });

  const friendsCount = friendsList?.length ?? 0;
  const suggestionsCount = filteredSuggestions.length;
  const requestsCount = (incomingRequests?.length ?? 0) + (outgoingRequests?.length ?? 0);
  const blockedCount = blockedAccounts?.length ?? 0;
  const isRequestsLoading = isIncomingLoading || isOutgoingLoading;
  const changeTab = useCallback((value: string) => setActiveTab(value as 'all' | 'suggestions' | 'requests' | 'blocked'), []);
  const showSuggestions = useCallback(() => setActiveTab('suggestions'), []);

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-4 md:p-6">
      {/* Tabs Navigation */}
      <AmanahTabs
        value={activeTab}
        onValueChange={changeTab}>
        <AmanahTabList className="border-b border-[var(--amanah-border)]">
          <AmanahTab value="all">
            <span className="inline-flex items-center gap-2">
              <Users className="h-4 w-4" />
              {t('tabAllFriends')} <span>{friendsCount}</span>
            </span>
          </AmanahTab>
          <AmanahTab value="requests">
            <span className="inline-flex items-center gap-2">
              <Inbox className="h-4 w-4" />
              {t('tabRequests')} {requestsCount > 0 && <span>{requestsCount}</span>}
            </span>
          </AmanahTab>
          <AmanahTab value="suggestions">
            <span className="inline-flex items-center gap-2">
              <UserPlus className="h-4 w-4" />
              {t('tabSuggestions')} {suggestionsCount > 0 && <span>{suggestionsCount}</span>}
            </span>
          </AmanahTab>
          <AmanahTab value="blocked">
            <span className="inline-flex items-center gap-2">
              <Ban className="h-4 w-4" />
              {t('tabBlocked')} {blockedCount > 0 && <span>{blockedCount}</span>}
            </span>
          </AmanahTab>
        </AmanahTabList>
      </AmanahTabs>

      {/* Tab Content: All Friends */}
      {activeTab === 'all' && (
        <div>
          {isFriendsLoading ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {FRIEND_SKELETON_IDS.map((skeletonId) => (
                <AmanahFriendCard
                  key={skeletonId}
                  name={t('loadingFriend')}
                  className="min-h-64 animate-pulse opacity-50"
                />
              ))}
            </div>
          ) : filteredFriends.length > 0 ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {filteredFriends.map((friend) => (
                <FriendCard key={friend.id} user={friend} isSuggestion={false} />
              ))}
            </div>
          ) : (
            <AmanahEmptyState
              icon={<Users className="h-7 w-7" />}
              title={t('noFriendsTitle')}
              description={searchQuery ? t('noFriendsMatching', { query: searchQuery }) : t('noFriendsDescription')}
              actionLabel={!searchQuery ? t('viewSuggestions') : undefined}
              onAction={showSuggestions}
            />
          )}
        </div>
      )}

      {/* Tab Content: Requests */}
      {activeTab === 'requests' && (
        <div className="space-y-8">
          <div>
            <h3 className="mb-3 text-sm font-semibold text-[var(--amanah-text-muted)]">
              {t('requestsHeading')}{' '}
              {incomingRequests && incomingRequests.length > 0 ? `(${incomingRequests.length})` : ''}
            </h3>
            {isRequestsLoading ? (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {FRIEND_SKELETON_IDS.map((skeletonId) => (
                  <AmanahFriendCard
                    key={`incoming-${skeletonId}`}
                    name={t('loadingRequest')}
                    className="min-h-64 animate-pulse opacity-50"
                  />
                ))}
              </div>
            ) : incomingRequests && incomingRequests.length > 0 ? (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {incomingRequests.map(({ user: requester }) => (
                  <FriendCard key={requester.id} user={requester} isSuggestion />
                ))}
              </div>
            ) : (
              <AmanahEmptyState
                icon={<Inbox className="h-7 w-7" />}
                title={t('noPendingRequestsTitle')}
                description={t('noPendingRequestsDescription')}
              />
            )}
          </div>

          <div>
            <h3 className="mb-3 text-sm font-semibold text-[var(--amanah-text-muted)]">
              {t('sentHeading')} {outgoingRequests && outgoingRequests.length > 0 ? `(${outgoingRequests.length})` : ''}
            </h3>
            {!isRequestsLoading && outgoingRequests && outgoingRequests.length > 0 && (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {outgoingRequests.map(({ user: recipient }) => (
                  <FriendCard key={recipient.id} user={recipient} isSuggestion />
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab Content: Suggestions */}
      {activeTab === 'suggestions' && (
        <div>
          {isSuggestionsLoading ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {FRIEND_SKELETON_IDS.map((skeletonId) => (
                <AmanahFriendCard
                  key={`suggestion-${skeletonId}`}
                  name={t('loadingSuggestion')}
                  className="min-h-64 animate-pulse opacity-50"
                />
              ))}
            </div>
          ) : suggestionsError ? (
            <div role="status" className="rounded-lg border border-border p-6 text-center">
              <p className="text-muted-foreground">{common('couldntLoadContent')}</p>
              <button
                type="button"
                disabled={fetchingSuggestions}
                onClick={retrySuggestions}
                className="mt-3 text-primary disabled:opacity-50">
                {common('tryAgain')}
              </button>
            </div>
          ) : filteredSuggestions.length > 0 ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {filteredSuggestions.map((suggestion) => (
                <FriendCard key={suggestion.id} user={suggestion} isSuggestion canDismiss />
              ))}
            </div>
          ) : (
            <AmanahEmptyState
              icon={<Sparkles className="h-7 w-7" />}
              title={t('noSuggestionsTitle')}
              description={
                searchQuery ? t('noSuggestionsMatching', { query: searchQuery }) : t('noSuggestionsDescription')
              }
            />
          )}
        </div>
      )}

      {/* Tab Content: Blocked */}
      {activeTab === 'blocked' && <BlockedAccountsList variant="cards" />}
    </div>
  );
}
