'use client';

import { useEffect, useRef } from 'react';
import { eventTracker } from '@/lib/event-tracker';
import { CONTENT_SOURCE, CONTENT_TYPE, EVENTS } from '@/lib/analytics-events';

type TrackBusinessPageViewInput = {
  pageId: string;
  pageName: string;
  pageStatus: string;
  ownerId: string;
  userId?: string | null;
  isFollowing?: boolean;
};

/** Track business page profile views to ClickHouse via the event pipeline. */
export function useBusinessPageTracking({
  pageId,
  pageName,
  pageStatus,
  ownerId,
  userId,
  isFollowing = false,
}: TrackBusinessPageViewInput) {
  const trackedPageRef = useRef(false);

  useEffect(() => {
    if (trackedPageRef.current || pageStatus !== 'APPROVED') return;
    trackedPageRef.current = true;

    eventTracker.track({
      event_name: EVENTS.BUSINESS_PAGE_VIEWED,
      user_id: userId,
      content_id: pageId,
      creator_id: ownerId,
      properties: {
        page_id: pageId,
        page_name: pageName,
        page_path: `/pages/${pageId}`,
        page_status: pageStatus,
        is_follower: String(isFollowing),
        content_source: CONTENT_SOURCE.BUSINESS_PAGE,
        object_type: CONTENT_TYPE.BUSINESS_PAGE,
      },
    });

    fetch(`/api/business-pages/${pageId}/view`, { method: 'POST' }).catch(() => undefined);
  }, [pageId, pageName, pageStatus, ownerId, userId, isFollowing]);
}
