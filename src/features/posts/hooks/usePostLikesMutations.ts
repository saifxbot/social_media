'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useSession } from 'next-auth/react';
import { trackConfirmedAction, trackEvent } from '@/lib/event-tracker';
import { EVENTS, type ContentSource } from '@/lib/analytics-events';
import { optimisticallyUpdatePostEngagement, rollbackPostEngagement } from './postEngagementCache';
import { getRecentFeedPostExposure } from '@/lib/analytics/feed-post-exposure';

export type PostLikeAnalyticsContext = {
  pageId: string;
  creatorId: string;
  contentSource: ContentSource;
  userId?: string | null;
};

export function usePostLikesMutations({
  postId,
  trackAnalytics = true,
  analytics,
}: {
  postId: number;
  trackAnalytics?: boolean;
  analytics?: PostLikeAnalyticsContext;
}) {
  const qc = useQueryClient();
  const { data: session } = useSession();

  const likeMutation = useMutation({
    mutationFn: async () => {
      // Add the post to the liked posts of the user doing the action
      const res = await fetch(`/api/users/${session?.user?.id}/liked-posts`, {
        method: 'POST',
        body: JSON.stringify({ postId }),
        headers: {
          'Content-Type': 'application/json',
        },
      });

      if (!res.ok) {
        /**
         * No need to throw an error when there is a 409 conflict.
         * Why? Trying to like an already liked post should not
         * roll back the optimistic LIKE mutation.
         */
        if (res.status === 409) return false;
        throw Error('Error liking post.');
      }

      return true;
    },
    onSuccess: (created) => {
      if (!created) return;
      trackConfirmedAction('like');
      if (trackAnalytics && analytics) {
        const exposureId = getRecentFeedPostExposure(analytics.userId ?? session?.user?.id, postId);
        trackEvent({
          event_name: EVENTS.LIKE_ADDED,
          user_id: analytics.userId ?? session?.user?.id,
          content_id: String(postId),
          creator_id: analytics.creatorId,
          properties: {
            object_type: 'post',
            object_id: String(postId),
            content_source: exposureId ? 'homepage_feed' : analytics.contentSource,
            page_id: analytics.pageId,
            business_page_id: analytics.pageId,
            ...(exposureId ? { exposure_id: exposureId } : {}),
          },
        });
      } else if (trackAnalytics) {
        const viewerId = session?.user?.id;
        const exposureId = getRecentFeedPostExposure(viewerId, postId);
        trackEvent({
          event_name: EVENTS.LIKE_ADDED,
          user_id: viewerId,
          content_id: String(postId),
          properties: {
            object_type: 'post',
            object_id: String(postId),
            content_source: exposureId ? 'homepage_feed' : 'direct_link',
            ...(exposureId ? { exposure_id: exposureId } : {}),
          },
        });
      }
    },
    onMutate: async () => {
      // Optimistically update the post
      const previousPost = await optimisticallyUpdatePostEngagement(qc, postId, (oldPost) => ({
        ...oldPost,
        _count: {
          ...oldPost._count,
          postLikes: oldPost._count.postLikes + 1,
        },
        isLiked: true,
      }));

      // Return a context object with the snapshotted value
      return { previousPost };
    },
    onError: (err, variables, context) => {
      rollbackPostEngagement(qc, postId, context?.previousPost);
    },
  });

  const unLikeMutation = useMutation({
    mutationFn: async () => {
      // Remove the post from the liked posts of the user doing the action
      const res = await fetch(`/api/users/${session?.user?.id}/liked-posts/${postId}`, {
        method: 'DELETE',
      });

      if (!res.ok) {
        /**
         * No need to throw an error when there is a 409 conflict.
         * Why? Trying to unlike a post that is not liked yet should
         * NOT roll back the optimistic UNLIKE mutation.
         */
        if (res.status === 409) return true;
        throw Error('Error unliking post.');
      }

      return true;
    },
    onMutate: async () => {
      if (trackAnalytics && analytics) {
        trackEvent({
          event_name: EVENTS.LIKE_REMOVED,
          user_id: analytics.userId,
          content_id: String(postId),
          creator_id: analytics.creatorId,
          properties: {
            object_type: 'post',
            object_id: String(postId),
            content_source: analytics.contentSource,
            page_id: analytics.pageId,
            business_page_id: analytics.pageId,
          },
        });
      } else if (trackAnalytics) {
        trackEvent({
          event_name: EVENTS.LIKE_REMOVED,
          content_id: String(postId),
          properties: { object_type: 'post', object_id: String(postId), content_source: 'direct_link' },
        });
      }

      // Optimistically update the post
      const previousPost = await optimisticallyUpdatePostEngagement(qc, postId, (oldPost) => ({
        ...oldPost,
        _count: {
          ...oldPost._count,
          postLikes: oldPost._count.postLikes - 1,
        },
        isLiked: false,
      }));

      // Return a context object with the snapshotted value
      return { previousPost };
    },
    onError: (err, variables, context) => {
      rollbackPostEngagement(qc, postId, context?.previousPost);
    },
  });

  return { likeMutation, unLikeMutation };
}
