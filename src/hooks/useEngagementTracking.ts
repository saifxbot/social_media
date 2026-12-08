'use client';

/**
 * hooks/useEngagementTracking.ts
 *
 * Tracks all user engagement actions: like, comment, follow, share, subscribe.
 * Each action fires a specific typed event (no generic "click" events).
 *
 * Usage in ActionButtons:
 *   const engagement = useEngagementTracking({ userId, contentSource: 'homepage_feed' });
 *   engagement.trackLike({ videoId, creatorId, likedByMe });
 *   engagement.trackCommentSubmit({ videoId, creatorId, charCount, hasReplyTo });
 *   engagement.trackShare({ videoId, creatorId, method: 'copy_link' });
 *
 * Usage in FollowButton:
 *   engagement.trackFollow({ followedUserId, source: 'channel_page' });
 *
 * Usage in SubscribeButton:
 *   engagement.trackSubscription({ channelId, source: 'channel_page', isSubscribed });
 */

import { useCallback } from 'react';
import { trackEvent } from '@/lib/event-tracker';
import { getRecentFeedPostExposure } from '@/lib/analytics/feed-post-exposure';
import {
  CONTENT_SOURCE,
  EVENTS,
  type ContentSource,
  type ContentType,
  type LikeAddedProps,
  type LikeRemovedProps,
  type CommentSubmittedProps,
  type FollowAddedProps,
  type FollowRemovedProps,
  type ShareInitiatedProps,
  type SubscriptionAddedProps,
  type SubscriptionRemovedProps,
} from '@/lib/analytics-events';

interface UseEngagementTrackingOptions {
  userId?: string | null;
}

export function useEngagementTracking({ userId }: UseEngagementTrackingOptions) {
  // ── Like / Unlike ─────────────────────────────────────────────────────────
  // Tracks both add and remove separately — net likes = LikeAdded - LikeRemoved
  const trackLike = useCallback(
    ({
      objectId,
      objectType = 'video',
      creatorId,
      contentSource,
      pageId,
      likedByMe, // current state BEFORE this click
    }: {
      objectId: string;
      objectType?: ContentType;
      creatorId?: string | null;
      contentSource: ContentSource;
      pageId?: string;
      likedByMe: boolean;
    }) => {
      const isRemoving = likedByMe;
      const pageProps = pageId ? { page_id: pageId, business_page_id: pageId } : {};

      trackEvent({
        event_name: isRemoving ? EVENTS.LIKE_REMOVED : EVENTS.LIKE_ADDED,
        user_id: userId,
        content_id: objectId,
        creator_id: creatorId,
        properties: {
          object_type: objectType,
          object_id: objectId,
          content_source: contentSource,
          ...pageProps,
        } satisfies LikeAddedProps | LikeRemovedProps,
      });
    },
    [userId],
  );

  // ── Comment submitted ──────────────────────────────────────────────────────
  // Fire this when the comment is SUBMITTED (API call made), not when box opens.
  // char_count is a spam signal. has_reply_to differentiates replies from top-level.
  const trackCommentSubmit = useCallback(
    ({
      objectId,
      objectType = 'video',
      creatorId,
      contentSource,
      pageId,
      charCount,
      hasReplyTo,
    }: {
      objectId: string;
      objectType?: ContentType;
      creatorId?: string | null;
      contentSource: ContentSource;
      pageId?: string;
      charCount: number;
      hasReplyTo: boolean;
    }) => {
      const pageProps = pageId ? { page_id: pageId, business_page_id: pageId } : {};
      const exposureId = objectType === 'post' ? getRecentFeedPostExposure(userId, objectId) : null;

      trackEvent({
        event_name: EVENTS.COMMENT_SUBMITTED,
        user_id: userId,
        content_id: objectId,
        creator_id: creatorId,
        properties: {
          object_type: objectType,
          object_id: objectId,
          content_source: exposureId ? CONTENT_SOURCE.HOMEPAGE_FEED : contentSource,
          char_count: charCount,
          has_reply_to: hasReplyTo,
          ...pageProps,
          ...(exposureId ? { exposure_id: exposureId } : {}),
        } satisfies CommentSubmittedProps,
      });
    },
    [userId],
  );

  // ── Follow / Unfollow ─────────────────────────────────────────────────────
  // Needed for: creator loyalty score, community style label, discovery rate
  const trackFollow = useCallback(
    ({
      followedUserId,
      contentSource,
      isFollowing, // current state BEFORE this click
    }: {
      followedUserId: string;
      contentSource: ContentSource;
      isFollowing: boolean;
    }) => {
      if (isFollowing) {
        trackEvent({
          event_name: EVENTS.FOLLOW_REMOVED,
          user_id: userId,
          properties: { unfollowed_user_id: followedUserId } satisfies FollowRemovedProps,
        });
      } else {
        trackEvent({
          event_name: EVENTS.FOLLOW_ADDED,
          user_id: userId,
          properties: {
            followed_user_id: followedUserId,
            followed_from: contentSource,
          } satisfies FollowAddedProps,
        });
      }
    },
    [userId],
  );

  // ── Share ──────────────────────────────────────────────────────────────────
  const trackShare = useCallback(
    ({
      objectId,
      objectType = 'video',
      creatorId,
      contentSource,
      pageId,
      method,
    }: {
      objectId: string;
      objectType?: ContentType;
      creatorId?: string | null;
      contentSource: ContentSource;
      pageId?: string;
      method: ShareInitiatedProps['share_method'];
    }) => {
      const pageProps = pageId ? { page_id: pageId, business_page_id: pageId } : {};
      const exposureId = objectType === 'post' ? getRecentFeedPostExposure(userId, objectId) : null;

      trackEvent({
        event_name: EVENTS.SHARE_INITIATED,
        user_id: userId,
        content_id: objectId,
        creator_id: creatorId,
        properties: {
          object_type: objectType,
          object_id: objectId,
          content_source: exposureId ? CONTENT_SOURCE.HOMEPAGE_FEED : contentSource,
          share_method: method,
          ...pageProps,
          ...(exposureId ? { exposure_id: exposureId } : {}),
        } satisfies ShareInitiatedProps,
      });
    },
    [userId],
  );

  // ── Subscribe / Unsubscribe ────────────────────────────────────────────────
  const trackSubscription = useCallback(
    ({
      channelHandle,
      contentSource,
      isSubscribed,
      subscriberCount,
    }: {
      channelHandle: string;
      contentSource: ContentSource;
      isSubscribed: boolean;
      subscriberCount?: number;
    }) => {
      const eventName = isSubscribed ? EVENTS.SUBSCRIPTION_REMOVED : EVENTS.SUBSCRIPTION_ADDED;

      trackEvent({
        event_name: eventName,
        user_id: userId,
        properties: {
          channel_handle: channelHandle,
          source: contentSource,
          subscriber_count_at_time: subscriberCount,
        },
      });
    },
    [userId],
  );

  return { trackLike, trackCommentSubmit, trackFollow, trackShare, trackSubscription };
}
