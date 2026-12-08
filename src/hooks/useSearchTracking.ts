// hooks/useSearchTracking.ts
'use client';

import { useCallback } from 'react';
import { trackEvent } from '@/lib/event-tracker';
import { rememberSearchResultClick } from '@/lib/analytics/search-result-consumption';
import {
  EVENTS,
  type SearchPerformedProps,
  type SearchResultClickedProps,
  type SearchResultImpressionProps,
} from '@/lib/analytics-events';

interface UseSearchTrackingOptions {
  userId?: string | null;
  context: SearchPerformedProps['context'];
}

export function useSearchTracking({ userId, context }: UseSearchTrackingOptions) {
  const trackSearchPerformed = useCallback(
    ({
      query,
      resultCount,
      searchType,
      categoryFilter,
    }: {
      query: string;
      resultCount: number;
      searchType: 'all' | 'name' | 'description' | 'handle';
      categoryFilter: string;
    }) => {
      const searchId = crypto.randomUUID();
      trackEvent({
        event_name: EVENTS.SEARCH_PERFORMED,
        user_id: userId,
        properties: {
          search_id: searchId,
          query,
          result_count: resultCount,
          search_type: searchType,
          category_filter: categoryFilter,
          context,
        } satisfies SearchPerformedProps,
      });
      return searchId;
    },
    [userId, context],
  );

  const trackSearchResultImpression = useCallback(
    ({
      searchId,
      resultPosition,
      resultContentId,
      resultType,
    }: {
      searchId: string;
      resultPosition: number;
      resultContentId: string;
      resultType: SearchResultImpressionProps['result_type'];
    }) => {
      trackEvent({
        event_name: EVENTS.SEARCH_RESULT_IMPRESSION,
        user_id: userId,
        content_id: resultContentId,
        properties: {
          search_id: searchId,
          result_position: resultPosition,
          result_content_id: resultContentId,
          result_type: resultType,
          context,
          metric_version: 1,
        } satisfies SearchResultImpressionProps,
      });
    },
    [userId, context],
  );

  const trackSearchResultClicked = useCallback(
    ({
      query,
      searchId,
      resultPosition,
      resultContentId,
      resultType,
      channelHandle,
      channelCategory,
    }: {
      query: string;
      searchId: string;
      resultPosition: number;
      resultContentId: string;
      resultType: SearchResultImpressionProps['result_type'];
      channelHandle?: string;
      channelCategory?: string;
    }) => {
      trackEvent({
        event_name: EVENTS.SEARCH_RESULT_CLICKED,
        user_id: userId,
        content_id: resultContentId,
        properties: {
          search_id: searchId,
          metric_version: 1,
          query,
          result_position: resultPosition,
          result_content_id: resultContentId,
          result_type: resultType,
          context,
          channel_handle: channelHandle,
          channel_category: channelCategory,
        } satisfies SearchResultClickedProps,
      });
      if (resultType === 'channel' || resultType === 'video') {
        rememberSearchResultClick({
          searchId,
          resultType,
          resultContentId,
          context,
          userId: userId ?? '',
          clickedAtMs: Date.now(),
        });
      }
    },
    [userId, context],
  );

  return { trackSearchPerformed, trackSearchResultImpression, trackSearchResultClicked };
}
