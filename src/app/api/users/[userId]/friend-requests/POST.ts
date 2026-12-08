/**
 * POST /api/users/:userId/friend-requests
 * - Sends a friend request from the authenticated user to `receiverId`.
 * - If `receiverId` already sent the authenticated user a pending request, this
 *   auto-accepts that request instead of creating a second, opposite-direction one.
 *
 * JSON body: { receiverId: string }
 */
import { getServerUser } from '@/lib/getServerUser';
import prisma from '@/lib/prisma/prisma';
import { sendFriendRequestSchema } from '@/lib/validations/friendRequest';
import { Prisma } from '@prisma/client';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { areUsersBlocked } from '@/lib/user-blocks';
import { createFriendRequestActivity } from '@/lib/friendRequestActivity';
import { acceptFriendRequest } from '@/lib/friendRequests';
import { recordUserActivation } from '@/lib/analytics/record-user-activation';

export async function POST(request: Request, props: { params: Promise<{ userId: string }> }) {
  const params = await props.params;
  const [user] = await getServerUser();
  if (!user || user.id !== params.userId) return NextResponse.json({}, { status: 403 });

  try {
    const { receiverId } = sendFriendRequestSchema.parse(await request.json());
    const senderId = user.id;

    if (senderId === receiverId) {
      return NextResponse.json({ error: 'You cannot send yourself a friend request.' }, { status: 422 });
    }

    // Validate gender interaction rules
    const { validateGenderInteraction } = await import('@/lib/genderRestriction');
    const genderCheck = await validateGenderInteraction(senderId, receiverId);
    if (!genderCheck.isAllowed) {
      return NextResponse.json({ error: genderCheck.reason }, { status: 403 });
    }

    if (await areUsersBlocked(senderId, receiverId)) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    const alreadyFriends = await prisma.follow.count({
      where: { followerId: senderId, followingId: receiverId },
    });
    if (alreadyFriends) {
      return NextResponse.json({ error: 'You are already friends with this user.' }, { status: 409 });
    }

    const [existingOutgoing, reverseRequest] = await Promise.all([
      prisma.friendRequest.findUnique({ where: { senderId_receiverId: { senderId, receiverId } } }),
      prisma.friendRequest.findUnique({ where: { senderId_receiverId: { senderId: receiverId, receiverId: senderId } } }),
    ]);

    if (existingOutgoing?.status === 'PENDING') {
      return NextResponse.json({ error: 'You already sent this user a friend request.' }, { status: 409 });
    }

    // They already sent us a request — accept it instead of creating a duplicate.
    if (reverseRequest?.status === 'PENDING') {
      await acceptFriendRequest(reverseRequest);
      return NextResponse.json({ status: 'FRIENDS' });
    }

    if (existingOutgoing?.status === 'DECLINED') {
      const updated = await prisma.friendRequest.update({
        where: { id: existingOutgoing.id },
        data: { status: 'PENDING' },
      });
      await createFriendRequestActivity(updated.id, senderId, receiverId);
      await recordUserActivation(senderId, 'friend_request_sent', updated.updatedAt);
      return NextResponse.json({ status: 'PENDING_OUTGOING', requestId: updated.id });
    }

    const created = await prisma.friendRequest.create({ data: { senderId, receiverId } });
    await createFriendRequestActivity(created.id, senderId, receiverId);
    await recordUserActivation(senderId, 'friend_request_sent', created.createdAt);
    return NextResponse.json({ status: 'PENDING_OUTGOING', requestId: created.id }, { status: 201 });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === 'P2003') {
        return NextResponse.json({ error: 'User not found' }, { status: 404 });
      }
    }

    if (error instanceof z.ZodError) {
      return NextResponse.json(error.issues, { status: 422 });
    }

    return NextResponse.json(null, { status: 500 });
  }
}
