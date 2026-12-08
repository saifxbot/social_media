/**
 * PATCH /api/users/:userId/friend-requests/:requestId
 * - Responds to a friend request: `accept`, `decline` or `cancel`.
 *
 * JSON body: { action }
 *
 * Who may do what:
 *  - accept / decline — the receiver (whoever the request is waiting on).
 *  - cancel — the sender, withdrawing their own pending request.
 */
import { getServerUser } from '@/lib/getServerUser';
import prisma from '@/lib/prisma/prisma';
import { friendRequestRespondSchema } from '@/lib/validations/friendRequest';
import { resolveFriendRequestActivity } from '@/lib/friendRequestActivity';
import { acceptFriendRequest } from '@/lib/friendRequests';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { validateGenderInteraction } from '@/lib/genderRestriction';
import { areUsersBlocked } from '@/lib/user-blocks';

export async function PATCH(request: Request, props: { params: Promise<{ userId: string; requestId: string }> }) {
  const params = await props.params;
  const [user] = await getServerUser();
  if (!user || user.id !== params.userId) return NextResponse.json({}, { status: 403 });

  const requestId = parseInt(params.requestId, 10);
  if (Number.isNaN(requestId)) return NextResponse.json({ error: 'Invalid friend request.' }, { status: 400 });

  try {
    const { action } = friendRequestRespondSchema.parse(await request.json());

    const friendRequest = await prisma.friendRequest.findUnique({ where: { id: requestId } });
    if (!friendRequest) return NextResponse.json({ error: 'Friend request not found.' }, { status: 404 });
    if (friendRequest.status !== 'PENDING') {
      return NextResponse.json({ error: 'This friend request has already been resolved.' }, { status: 409 });
    }

    if (action === 'cancel') {
      if (user.id !== friendRequest.senderId) {
        return NextResponse.json({ error: 'Only the sender can cancel this request.' }, { status: 403 });
      }
      await prisma.friendRequest.delete({ where: { id: requestId } });
      await resolveFriendRequestActivity(requestId, friendRequest.senderId, friendRequest.receiverId);
      return NextResponse.json({ status: 'NONE' });
    }

    if (user.id !== friendRequest.receiverId) {
      return NextResponse.json({ error: 'This friend request is not waiting on you.' }, { status: 403 });
    }

    if (action === 'decline') {
      await prisma.friendRequest.update({ where: { id: requestId }, data: { status: 'DECLINED' } });
      await resolveFriendRequestActivity(requestId, friendRequest.senderId, friendRequest.receiverId);
      return NextResponse.json({ status: 'NONE' });
    }

    // action === 'accept'
    if (await areUsersBlocked(friendRequest.senderId, friendRequest.receiverId)) {
      return NextResponse.json({ error: 'Friend request not found.' }, { status: 404 });
    }
    const genderCheck = await validateGenderInteraction(friendRequest.senderId, friendRequest.receiverId);
    if (!genderCheck.isAllowed) {
      return NextResponse.json({ error: genderCheck.reason }, { status: 403 });
    }
    await acceptFriendRequest(friendRequest);
    return NextResponse.json({ status: 'FRIENDS' });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.issues[0].message }, { status: 422 });
    }
    console.error('[PATCH /api/users/:userId/friend-requests/:requestId]', error);
    return NextResponse.json({ error: 'Error responding to friend request.' }, { status: 500 });
  }
}
