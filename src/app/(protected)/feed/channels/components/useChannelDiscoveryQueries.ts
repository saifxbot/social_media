import { keepPreviousData, useQuery } from '@tanstack/react-query';

export interface DiscoveryChannel {
  id: number;
  name: string;
  handle: string;
  avatar: string | null;
  banner: string | null;
  category: string;
  subscriberCount: number;
  isSubscribedByMe: boolean;
}

export type SuggestionReason = { type: 'similar'; channelName: string } | { type: 'popular' };

export interface SuggestedChannel extends DiscoveryChannel {
  reason: SuggestionReason;
}

export interface SubscribedChannelOverview {
  id: number;
  name: string;
  handle: string;
  avatar: string | null;
  category: string;
  newVideoCount: number;
  latestUploadAt: string | null;
}

export interface TrendingChannel extends DiscoveryChannel {
  rank: number;
  trendingVideoCount: number;
  isOwnChannel: boolean;
}

export const SUGGESTED_CHANNELS_QUERY_KEY = ['suggested-channels'] as const;
export const TRENDING_CHANNELS_QUERY_KEY = ['trending-channels'] as const;
// Nested under 'subscribed-channels' so subscribe/unsubscribe invalidations refresh it.
export const SUBSCRIBED_OVERVIEW_QUERY_KEY = ['subscribed-channels', 'overview'] as const;

export function useSuggestedChannelsQuery(limit = 20) {
  return useQuery<SuggestedChannel[]>({
    queryKey: [...SUGGESTED_CHANNELS_QUERY_KEY, limit],
    queryFn: async () => {
      const res = await fetch(`/api/channels/suggested?limit=${limit}`);
      if (!res.ok) throw new Error('Failed to load suggested channels');
      const data = await res.json();
      return data.channels ?? [];
    },
    placeholderData: keepPreviousData,
    staleTime: 60_000,
  });
}

export function useTrendingChannelsQuery(limit = 10) {
  return useQuery<TrendingChannel[]>({
    queryKey: [...TRENDING_CHANNELS_QUERY_KEY, limit],
    queryFn: async () => {
      const res = await fetch(`/api/channels/trending?limit=${limit}`);
      if (!res.ok) throw new Error('Failed to load trending channels');
      const data = await res.json();
      return data.channels ?? [];
    },
    staleTime: 60_000,
  });
}

export function useSubscribedChannelsOverviewQuery() {
  return useQuery<SubscribedChannelOverview[]>({
    queryKey: SUBSCRIBED_OVERVIEW_QUERY_KEY,
    queryFn: async () => {
      const res = await fetch('/api/channels/subscribed');
      if (!res.ok) throw new Error('Failed to load subscribed channels');
      const data = await res.json();
      return data.channels ?? [];
    },
    staleTime: 60_000,
  });
}
