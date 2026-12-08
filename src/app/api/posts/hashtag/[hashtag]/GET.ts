/**
 * GET /api/posts/hashtag/:hashtag
 * - Returns the posts that contains the specified `hashtag`.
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
import { visibleUserWhere } from '@/lib/user-blocks';

export async function GET(request: Request, props: { params: Promise<{ hashtag: string }> }) {
  const params = await props.params;
  /**
   * The [user] will only be used to check whether the
   * user requesting the Posts have like them or not.
   */
  const [user] = await getServerUser();
  const { filters, limitAndOrderBy } = usePostsSorter(request.url);
  const mutualFollowIds = await getMutualFollowIds(user?.id);

  const res = await prisma.post.findMany({
    where: {
      AND: [
        { user: visibleUserWhere(user?.id) },
        { content: { contains: `#${params.hashtag}`, mode: 'insensitive' } },
        postVisibilityWhere({ viewerId: user?.id, mutualFollowIds }),
        ACTIVE_POST_WHERE,
        repostOriginalVisibleWhere({ viewerId: user?.id, mutualFollowIds }),
      ],
      ...filters,
    },
    ...limitAndOrderBy,
    select: selectPost(user?.id),
  });

  const posts = await toGetPosts(res);

  return NextResponse.json<GetPost[] | null>(posts);
}
