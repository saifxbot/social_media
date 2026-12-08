/**
 * DELETE /api/users/:userId/following/:targetUserId
 * - Unfriends `targetUserId`: removes the mutual `Follow` pair between the
 *   authenticated user and the target.
 */
import { getServerUser } from '@/lib/getServerUser';
import prisma from '@/lib/prisma/prisma';
import { NextResponse } from 'next/server';

export async function DELETE(request: Request, props: { params: Promise<{ userId: string; targetUserId: string }> }) {
  const params = await props.params;
  const [user] = await getServerUser();
  if (!user || user.id !== params.userId) return NextResponse.json({}, { status: 403 });

  const areFriends = await prisma.follow.count({
    where: {
      followerId: user.id,
      followingId: params.targetUserId,
    },
  });

  if (!areFriends) {
    return NextResponse.json({ error: 'You are not friends with this user.' }, { status: 409 });
  }

  await prisma.follow.deleteMany({
    where: {
      OR: [
        { followerId: user.id, followingId: params.targetUserId },
        { followerId: params.targetUserId, followingId: user.id },
      ],
    },
  });

  return NextResponse.json({ unfriended: true });
}
