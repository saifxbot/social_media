/**
 * GET /api/posts/discover
 * - Returns PUBLIC-visibility posts across the platform (not scoped to the
 *   viewer's follow graph). Used by the Discover page.
 * - Excludes posts from suspended/banned users and posts whose own moderation
 *   status is not ACTIVE.
 * - Only returns posts that have at least one visual media item.
 * - `scope=unfollowed` switches to the mixed Discover feed: every post type, but never the
 *   viewer's own posts or anything from people, business pages or channels they follow.
 */

import { usePostsSorter } from '@/features/posts/hooks/usePostsSorter';
import { getServerUser } from '@/lib/getServerUser';
import prisma from '@/lib/prisma/prisma';
import { selectPost } from '@/lib/prisma/selectPost';
import { toGetPosts } from '@/lib/prisma/toGetPost';
import { NextResponse } from 'next/server';
import type { Prisma, PostType } from '@prisma/client';
import { GetPost } from '@/types/definitions';
import { visibleUserWhere } from '@/lib/user-blocks';
import { discoverCategoryWhere } from '@/lib/discover/categoryFilter';
import { approvedBusinessPagePostsWhere } from '@/lib/businessPageStatus';

export async function GET(request: Request) {
  const [user] = await getServerUser();
  if (!user) return NextResponse.json({}, { status: 401 });

  const { filters: sorterFilters, limitAndOrderBy } = usePostsSorter(request.url);
  // `category` is resolved below (interest categories and video tags), not matched verbatim on Post.category.
  const { category: _category, ...filters } = sorterFilters;

  const { searchParams } = new URL(request.url);
  const categoryWhere = await discoverCategoryWhere(searchParams.get('category') || undefined, user.id);
  const search = searchParams.get('search')?.trim() || undefined;
  const requestedType = searchParams.get('type') || searchParams.get('postType');
  const normalizedType = requestedType ? requestedType.toUpperCase() : undefined;

  const unfollowed = searchParams.get('scope') === 'unfollowed';
  const unfollowedWhere: Prisma.PostWhereInput[] = unfollowed ? await buildUnfollowedWhere(user.id) : [];
  // The mixed feed shows every post type, reels included, so it can't insist on media (text posts have none).
  const mixedFeed = unfollowed && !normalizedType;

  const typeWhere: Prisma.PostWhereInput[] = mixedFeed
    ? [
        {
          OR: [
            { postType: { not: 'LIVE' } },
            { postType: 'LIVE', liveStream: { status: { in: ['LIVE', 'PENDING'] } } },
          ],
        },
      ]
    : [
        { postType: normalizedType ? (normalizedType as PostType) : { in: ['VIDEO', 'SHORT', 'LIVE'] } },
        {
          OR: [
            { visualMedia: { some: {} } },
            { postType: 'LIVE', liveStream: { status: { in: ['LIVE', 'PENDING'] } } },
          ],
        },
      ];

  const res = await prisma.post.findMany({
    where: {
      AND: [
        ...unfollowedWhere,
        {
          visibility: 'PUBLIC',
          moderationStatus: 'ACTIVE',
          user: {
            moderationStatus: { in: ['ACTIVE', 'WARNED'] },
            ...visibleUserWhere(user.id),
          },
        },
        ...typeWhere,
        ...(categoryWhere ? [categoryWhere] : []),
        ...(search
          ? [
              {
                OR: [
                  { content: { contains: search, mode: 'insensitive' as const } },
                  { description: { contains: search, mode: 'insensitive' as const } },
                ],
              },
            ]
          : []),
      ],
      ...filters,
    },
    ...limitAndOrderBy,
    select: selectPost(user.id),
  });

  const posts = await toGetPosts(res);
  return NextResponse.json<GetPost[]>(posts);
}

/** Excludes the viewer's own posts and everything from followed people, followed/owned business pages and subscribed channels. */
async function buildUnfollowedWhere(viewerId: string): Promise<Prisma.PostWhereInput[]> {
  const [following, followedPages, ownedPages, subscriptions] = await Promise.all([
    prisma.follow.findMany({ where: { followerId: viewerId }, select: { followingId: true } }),
    prisma.businessPageFollow.findMany({ where: { userId: viewerId }, select: { pageId: true } }),
    prisma.businessPage.findMany({ where: { ownerId: viewerId }, select: { id: true } }),
    prisma.subscription.findMany({ where: { userId: viewerId }, select: { channel: { select: { ownerId: true } } } }),
  ]);
  const excludedUserIds = [
    viewerId,
    ...following.map((f) => f.followingId),
    ...subscriptions.map((sub) => sub.channel.ownerId),
  ];
  const excludedPageIds = [...followedPages.map((f) => f.pageId), ...ownedPages.map((p) => p.id)];

  return [
    { userId: { notIn: excludedUserIds } },
    ...(excludedPageIds.length > 0
      ? [{ OR: [{ businessPageId: null }, { businessPageId: { notIn: excludedPageIds } }] }]
      : []),
    { OR: [...approvedBusinessPagePostsWhere().OR] },
  ];
}
