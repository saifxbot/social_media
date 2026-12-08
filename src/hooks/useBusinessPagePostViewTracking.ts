'use client';

import { useEffect, useRef, type RefObject } from 'react';
import { eventTracker } from '@/lib/event-tracker';
import {
  CONTENT_SOURCE,
  CONTENT_TYPE,
  EVENTS,
  type BusinessPagePostViewedProps,
  type ContentSource,
} from '@/lib/analytics-events';

export type BusinessPagePostTrackingContext = {
  pageId: string;
  pageStatus: string;
  ownerId: string;
  userId?: string | null;
  isFollowing?: boolean;
};

type UseBusinessPagePostViewTrackingInput = BusinessPagePostTrackingContext & {
  postId: number;
  mediaType: 'photo' | 'video' | 'text';
  contentSource?: ContentSource;
  enabled?: boolean;
};

function postViewSessionKey(pageId: string, postId: number): string {
  return `analytics:bp-post-view:${pageId}:${postId}`;
}

function hasTrackedPostViewInSession(pageId: string, postId: number): boolean {
  try {
    return sessionStorage.getItem(postViewSessionKey(pageId, postId)) === '1';
  } catch {
    return false;
  }
}

function markPostViewTrackedInSession(pageId: string, postId: number): void {
  try {
    sessionStorage.setItem(postViewSessionKey(pageId, postId), '1');
  } catch {
    // ignore storage errors
  }
}

/** Fire BusinessPagePostViewed once per page+post per browser session when 50% visible. */
export function useBusinessPagePostViewTracking(
  elementRef: RefObject<HTMLElement | null>,
  {
    postId,
    pageId,
    pageStatus,
    ownerId,
    userId,
    isFollowing = false,
    mediaType,
    contentSource = CONTENT_SOURCE.BUSINESS_PAGE,
    enabled = true,
  }: UseBusinessPagePostViewTrackingInput,
) {
  const trackedRef = useRef(false);

  useEffect(() => {
    trackedRef.current = false;
  }, [postId, pageId]);

  useEffect(() => {
    if (!enabled || !pageId || pageStatus !== 'APPROVED') return;
    // Page owners viewing their own posts should not inflate post view metrics.
    if (userId && ownerId && userId === ownerId) return;
    if (trackedRef.current || hasTrackedPostViewInSession(pageId, postId)) return;

    const element = elementRef.current;
    if (!element) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting || entry.intersectionRatio < 0.5) return;
        if (trackedRef.current || hasTrackedPostViewInSession(pageId, postId)) return;

        trackedRef.current = true;
        markPostViewTrackedInSession(pageId, postId);

        eventTracker.track({
          event_name: EVENTS.BUSINESS_PAGE_POST_VIEWED,
          user_id: userId,
          content_id: String(postId),
          creator_id: ownerId,
          properties: {
            page_id: pageId,
            business_page_id: pageId,
            post_id: String(postId),
            media_type: mediaType,
            is_follower: String(isFollowing),
            content_source: contentSource,
            object_type: CONTENT_TYPE.POST,
          } satisfies BusinessPagePostViewedProps,
        });

        observer.disconnect();
      },
      { threshold: 0.5 },
    );

    observer.observe(element);
    return () => observer.disconnect();
  }, [
    elementRef,
    postId,
    pageId,
    pageStatus,
    ownerId,
    userId,
    isFollowing,
    mediaType,
    contentSource,
    enabled,
  ]);
}

export function resolveBusinessPagePostMediaType(
  visualMedia: { type: string }[],
): 'photo' | 'video' | 'text' {
  if (visualMedia.some((m) => m.type === 'VIDEO')) return 'video';
  if (visualMedia.some((m) => m.type === 'PHOTO')) return 'photo';
  return 'text';
}
