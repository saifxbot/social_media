/**
 * GET /api/users/:userId/liked-posts
 * - Returns the liked posts of the specified user.
 */
import prisma from '@/lib/prisma/prisma';
import { ACTIVE_POST_WHERE } from '@/lib/postVisibility';
import { NextResponse } from 'next/server';
import { getServerUser } from '@/lib/getServerUser';
import { areUsersBlocked, visibleUserWhere } from '@/lib/user-blocks';

export async function GET(request: Request, props: { params: Promise<{ userId: string }> }) {
  const params = await props.params;
  const [viewer] = await getServerUser();
  if (viewer && (await areUsersBlocked(viewer.id, params.userId))) {
    return NextResponse.json(null, { status: 404 });
  }
  const res = await prisma.postLike.findMany({
    where: {
      userId: params.userId,
      post: { user: visibleUserWhere(viewer?.id), AND: [ACTIVE_POST_WHERE] },
    },
  });

  return NextResponse.json(res);
}
