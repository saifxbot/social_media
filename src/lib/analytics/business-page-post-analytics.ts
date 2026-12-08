import { CONTENT_SOURCE, type ContentSource } from '@/lib/analytics-events';
import type { PostLikeAnalyticsContext } from '@/features/posts/hooks/usePostLikesMutations';

export type BusinessPagePostFields = {
  businessPageId?: string | null;
  businessPageOwnerId?: string | null;
  businessPageStatus?: string | null;
  user: { id: string };
};

/** Map route context to analytics content source. */
export function resolveContentSourceFromPath(pathname: string): ContentSource {
  if (pathname.startsWith('/feed')) return CONTENT_SOURCE.HOMEPAGE_FEED;
  if (pathname.startsWith('/pages/')) return CONTENT_SOURCE.BUSINESS_PAGE;
  if (pathname.startsWith('/discover')) return CONTENT_SOURCE.HOMEPAGE_FEED;
  return CONTENT_SOURCE.DIRECT_LINK;
}

export function isBusinessPageOwnerView(
  post: Pick<BusinessPagePostFields, 'businessPageOwnerId'>,
  viewerUserId?: string | null,
): boolean {
  return Boolean(
    post.businessPageOwnerId && viewerUserId && post.businessPageOwnerId === viewerUserId,
  );
}

export function buildBusinessPagePostAnalytics(
  post: BusinessPagePostFields,
  viewerUserId?: string | null,
  contentSource: ContentSource = CONTENT_SOURCE.HOMEPAGE_FEED,
): PostLikeAnalyticsContext | undefined {
  if (!post.businessPageId) return undefined;

  return {
    pageId: post.businessPageId,
    creatorId: post.user.id,
    contentSource,
    userId: viewerUserId,
  };
}

export function canTrackBusinessPagePostView(
  post: BusinessPagePostFields,
  viewerUserId?: string | null,
): boolean {
  return (
    Boolean(post.businessPageId) &&
    post.businessPageStatus === 'APPROVED' &&
    !isBusinessPageOwnerView(post, viewerUserId)
  );
}
