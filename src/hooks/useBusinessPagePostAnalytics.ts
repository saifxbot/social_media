'use client';

import { useMemo, type RefObject } from 'react';
import { usePostLikesMutations } from '@/features/posts';
import { useEngagementTracking } from '@/hooks/useEngagementTracking';
import {
  resolveBusinessPagePostMediaType,
  useBusinessPagePostViewTracking,
} from '@/hooks/useBusinessPagePostViewTracking';
import {
  buildBusinessPagePostAnalytics,
  canTrackBusinessPagePostView,
  type BusinessPagePostFields,
} from '@/lib/analytics/business-page-post-analytics';
import { CONTENT_TYPE, type ContentSource } from '@/lib/analytics-events';
import type { ShareMethod } from '@/lib/analytics-events';
import type { GetPost } from '@/types/definitions';

type UseBusinessPagePostAnalyticsOptions = {
  post: GetPost | null | undefined;
  postId: number;
  elementRef: RefObject<HTMLElement | null>;
  viewerUserId?: string | null;
  contentSource: ContentSource;
};

/** Wire likes, comments, shares, and post views for a business page post in feed/modal surfaces. */
export function useBusinessPagePostAnalytics({
  post,
  postId,
  elementRef,
  viewerUserId,
  contentSource,
}: UseBusinessPagePostAnalyticsOptions) {
  const analytics = useMemo(
    () => (post ? buildBusinessPagePostAnalytics(post, viewerUserId, contentSource) : undefined),
    [post, viewerUserId, contentSource],
  );

  const engagement = useEngagementTracking({ userId: viewerUserId });
  const likes = usePostLikesMutations({ postId, analytics });

  const mediaType = useMemo(() => (post ? resolveBusinessPagePostMediaType(post.visualMedia) : 'text'), [post]);

  useBusinessPagePostViewTracking(elementRef, {
    postId,
    pageId: post?.businessPageId ?? '',
    pageStatus: post?.businessPageStatus ?? 'PENDING',
    ownerId: post?.businessPageOwnerId ?? '',
    userId: viewerUserId,
    mediaType,
    contentSource,
    enabled: Boolean(post && canTrackBusinessPagePostView(post as BusinessPagePostFields, viewerUserId)),
  });

  const commentProps = analytics
    ? {
        creatorId: analytics.creatorId,
        contentSource: analytics.contentSource,
        pageId: analytics.pageId,
      }
    : undefined;

  const trackShare = (method: ShareMethod) => {
    if (!post) return;
    engagement.trackShare({
      objectId: String(postId),
      objectType: CONTENT_TYPE.POST,
      creatorId: analytics?.creatorId ?? post.user.id,
      contentSource: analytics?.contentSource ?? contentSource,
      pageId: analytics?.pageId,
      method,
    });
  };

  return {
    analytics,
    likes,
    commentProps,
    trackShare,
    isBusinessPagePost: Boolean(post?.businessPageId),
  };
}
