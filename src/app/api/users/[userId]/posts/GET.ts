/**
 * GET /api/users/:userId/posts
 * - Returns the posts composed by a single user, specified
 * by the :userId parameter.
 */
import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { selectPost } from '@/lib/prisma/selectPost';
import { GetPost } from '@/types/definitions';
import { toGetPosts } from '@/lib/prisma/toGetPost';
import { getServerUser } from '@/lib/getServerUser';
import { usePostsSorter } from '@/features/posts/hooks/usePostsSorter';
import {
  ACTIVE_POST_WHERE,
  getMutualFollowIds,
  postVisibilityWhere,
  repostOriginalVisibleWhere,
} from '@/lib/postVisibility';
import { areUsersBlocked } from '@/lib/user-blocks';
import { validateGenderInteraction } from '@/lib/genderRestriction';

export async function GET(request: Request, props: { params: Promise<{ userId: string }> }) {
  const params = await props.params;
  /**
   * The [user] will only be used to check whether the
   * user requesting the Posts have like them or not.
   */
  const [user] = await getServerUser();
  if (user && (await areUsersBlocked(user.id, params.userId))) {
    return NextResponse.json(null, { status: 404 });
  }
  if (user && !(await validateGenderInteraction(user.id, params.userId)).isAllowed) {
    return NextResponse.json(null, { status: 404 });
  }
  const { filters, limitAndOrderBy } = usePostsSorter(request.url);
  const mutualFollowIds = await getMutualFollowIds(user?.id);

  const rawPosts = await prisma.post.findMany({
    where: {
      AND: [
        { userId: params.userId },
        postVisibilityWhere({ viewerId: user?.id, mutualFollowIds }),
        ACTIVE_POST_WHERE,
        repostOriginalVisibleWhere({ viewerId: user?.id, mutualFollowIds }),
        // Videos live on the channel, not the personal profile; text and photo posts stay.
        { visualMedia: { none: { type: 'VIDEO' } } },
      ],
      ...filters,
    },
    ...limitAndOrderBy,
    select: selectPost(user?.id),
  });

  const posts: GetPost[] = await toGetPosts(rawPosts);
  return NextResponse.json<GetPost[] | null>(posts);
}
