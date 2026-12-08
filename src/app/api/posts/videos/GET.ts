/**
 * GET /api/posts/videos
 * - Returns PUBLIC-visibility posts with VIDEO media across the platform.
 * - Sorts by following status first (videos from followed users appear first),
 *   then by creation date (newest first).
 * - Excludes posts from suspended/banned users and posts whose own moderation
 *   status is not ACTIVE.
 * - Only returns posts that have at least one VIDEO media item.
 */

import { usePostsSorter } from '@/features/posts/hooks/usePostsSorter';
import { getServerUser } from '@/lib/getServerUser';
import prisma from '@/lib/prisma/prisma';
import { selectPost } from '@/lib/prisma/selectPost';
import { toGetPosts } from '@/lib/prisma/toGetPost';
import { NextResponse } from 'next/server';
import { GetPost } from '@/types/definitions';
import { visibleUserWhere } from '@/lib/user-blocks';
import { VisualMediaType } from '@prisma/client';

export async function GET(request: Request) {
  const [user] = await getServerUser();
  if (!user) return NextResponse.json({}, { status: 401 });

  const { filters } = usePostsSorter(request.url);
  const { searchParams } = new URL(request.url);
  const search = searchParams.get('search')?.trim() || undefined;
  const category = searchParams.get('category')?.trim() || undefined;
  const userIdQuery = searchParams.get('userId')?.trim() || undefined;
  const limit = parseInt(searchParams.get('limit') || '5', 10);
  const cursor = parseInt(searchParams.get('cursor') || '0', 10);
  const sortDirection = (searchParams.get('sort-direction') as 'asc' | 'desc') || 'desc';

  // Get the user's following list
  const followingUsers = await prisma.follow.findMany({
    where: { followerId: user.id },
    select: { followingId: true },
  });

  const followingUserIds = new Set(followingUsers.map((f) => f.followingId));

  // Fetch posts with video media (more posts than needed for pagination)
  const posts = await prisma.post.findMany({
    where: {
      visibility: 'PUBLIC',
      moderationStatus: 'ACTIVE',
      visualMedia: {
        some: {
          type: VisualMediaType.VIDEO,
        },
      },
      user: { moderationStatus: { in: ['ACTIVE', 'WARNED'] }, ...visibleUserWhere(user?.id) },
      ...(userIdQuery && { userId: userIdQuery }),
      ...(category && category !== 'ALL' && { category }),
      ...(search && {
        OR: [
          { content: { contains: search, mode: 'insensitive' as const } },
          { description: { contains: search, mode: 'insensitive' as const } },
        ],
      }),
    },
    select: selectPost(user.id),
  });

  // Sort in-memory:
  // 1. First by following status (followed users first)
  // 2. Then by creation date
  const sortedPosts = posts.sort((a, b) => {
    const aIsFollowed = followingUserIds.has(a.user.id);
    const bIsFollowed = followingUserIds.has(b.user.id);

    // If one is followed and the other isn't, followed comes first
    if (aIsFollowed !== bIsFollowed) {
      return aIsFollowed ? -1 : 1;
    }

    // Both followed or both not followed, sort by date
    const aDate = new Date(a.createdAt).getTime();
    const bDate = new Date(b.createdAt).getTime();
    return sortDirection === 'desc' ? bDate - aDate : aDate - bDate;
  });

  // Apply cursor-based pagination
  // If cursor is 0, start from beginning; otherwise find the cursor position and skip it
  let startIndex = 0;
  if (cursor !== 0) {
    const cursorIndex = sortedPosts.findIndex((p) => p.id === cursor);
    startIndex = cursorIndex === -1 ? 0 : cursorIndex + 1;
  }

  const paginatedPosts = sortedPosts.slice(startIndex, startIndex + limit);

  const result = await toGetPosts(paginatedPosts);
  return NextResponse.json<GetPost[]>(result);
}
