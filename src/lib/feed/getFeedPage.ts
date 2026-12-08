import 'server-only';
import { GetPost } from '@/types/definitions';
// Despite its name, `usePostsSorter` is a plain URL parser, not a React hook.
import { usePostsSorter as parsePostsSorter } from '@/features/posts/hooks/usePostsSorter';
import { approvedBusinessPagePostsWhere, BUSINESS_PAGE_STATUS } from '@/lib/businessPageStatus';
import prisma from '@/lib/prisma/prisma';
import { selectPost } from '@/lib/prisma/selectPost';
import { toGetPosts } from '@/lib/prisma/toGetPost';
import { ACTIVE_POST_WHERE, postVisibilityWhere, repostOriginalVisibleWhere } from '@/lib/postVisibility';
import { getBlockedPeerIds } from '@/lib/user-blocks';
import { recordHomeFeedVideoBatch } from '@/lib/analytics/recommendation-novelty-diversity';

export interface FeedPageParams {
  limit: number;
  /** Id of the last post already shown; 0 for the first page. */
  cursor?: number;
  sortDirection?: 'asc' | 'desc';
  category?: string;
}

/** One page of the viewer's home feed, reading `limit`, `cursor`, `sort-direction` and `category` from a request URL. */
export async function getFeedPageFromUrl(viewerId: string, url: string): Promise<GetPost[]> {
  const { filters, limitAndOrderBy } = parsePostsSorter(url);

  // Everything the feed filter needs about the viewer, fetched together. The mutual-follow
  // set is derived from the two follow lists instead of querying them again.
  const [following, followers, blockedPeerIds, followedPages, ownedPages] = await Promise.all([
    prisma.follow.findMany({
      where: { followerId: viewerId },
      select: { followingId: true },
    }),
    prisma.follow.findMany({
      where: { followingId: viewerId },
      select: { followerId: true },
    }),
    getBlockedPeerIds(viewerId),
    prisma.businessPageFollow.findMany({
      where: {
        userId: viewerId,
        page: { status: BUSINESS_PAGE_STATUS.APPROVED },
      },
      select: { pageId: true },
    }),
    prisma.businessPage.findMany({
      where: { ownerId: viewerId, status: BUSINESS_PAGE_STATUS.APPROVED },
      select: { id: true },
    }),
  ]);
  const followingIds = following.map((u) => u.followingId);
  const followerSet = new Set(followers.map((f) => f.followerId));
  const mutualFollowIds = followingIds.filter((id) => followerSet.has(id));
  const visiblePageIds = [...new Set([...followedPages.map((f) => f.pageId), ...ownedPages.map((p) => p.id)])];

  const res = await prisma.post.findMany({
    where: {
      AND: [
        { userId: { notIn: blockedPeerIds } },
        {
          OR: [
            // Show posts from followed users and own posts (user profile posts only)
            {
              userId: { in: [...followingIds, viewerId] },
              businessPageId: null,
            },
            // Also show public posts from all users (for better feed experience)
            { visibility: 'PUBLIC', businessPageId: null },
            // Business page posts from followed or owned pages
            ...(visiblePageIds.length > 0 ? [{ businessPageId: { in: visiblePageIds } }] : []),
          ],
        },
        postVisibilityWhere({ viewerId, mutualFollowIds }),
        ACTIVE_POST_WHERE,
        repostOriginalVisibleWhere({ viewerId, mutualFollowIds }),
        approvedBusinessPagePostsWhere(),
        // Only show live stream posts if they are currently active (LIVE or PENDING)
        {
          OR: [
            { postType: { not: 'LIVE' } },
            {
              postType: 'LIVE',
              liveStream: {
                status: { in: ['LIVE', 'PENDING'] },
              },
            },
          ],
        },
      ],
      ...filters,
    },
    ...limitAndOrderBy,
    select: selectPost(viewerId),
  });

  const posts = await toGetPosts(res, { viewerId });
  await recordHomeFeedVideoBatch(viewerId, posts);
  return posts;
}

/**
 * One page of the viewer's home feed. Shared by GET /api/users/[userId]/feed and the
 * feed page, which renders the first page on the server.
 */
export async function getFeedPage(viewerId: string, page: FeedPageParams): Promise<GetPost[]> {
  const query = new URLSearchParams({
    limit: String(page.limit),
    cursor: String(page.cursor ?? 0),
    'sort-direction': page.sortDirection ?? 'desc',
    ...(page.category ? { category: page.category } : {}),
  });
  return getFeedPageFromUrl(viewerId, `http://feed/?${query}`);
}
