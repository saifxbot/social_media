/**
 * GET /api/users/:userId/friend-requests?direction=incoming|outgoing
 * - Lists the authenticated user's pending friend requests. `direction=incoming`
 *   (default) returns requests sent to them; `direction=outgoing` returns requests
 *   they sent that are still awaiting a response.
 */
import { getServerUser } from '@/lib/getServerUser';
import prisma from '@/lib/prisma/prisma';
import { includeToUser } from '@/lib/prisma/includeToUser';
import { toGetUser } from '@/lib/prisma/toGetUser';
import { FindUserResult } from '@/types/definitions';
import { NextResponse } from 'next/server';
import { validateGenderInteraction } from '@/lib/genderRestriction';
import { activeUserWhere } from '@/lib/user-blocks';

export async function GET(request: Request, props: { params: Promise<{ userId: string }> }) {
  const params = await props.params;
  const [user] = await getServerUser();
  if (!user || user.id !== params.userId) return NextResponse.json({}, { status: 403 });

  const { searchParams } = new URL(request.url);
  const direction = searchParams.get('direction') === 'outgoing' ? 'outgoing' : 'incoming';

  // Requests to or from a banned or deleted account are not shown.
  const requests = await prisma.friendRequest.findMany({
    where:
      direction === 'incoming'
        ? { receiverId: user.id, status: 'PENDING', sender: activeUserWhere }
        : { senderId: user.id, status: 'PENDING', receiver: activeUserWhere },
    orderBy: { createdAt: 'desc' },
    include: {
      sender: direction === 'incoming' ? { include: includeToUser(user.id) } : false,
      receiver: direction === 'outgoing' ? { include: includeToUser(user.id) } : false,
    },
  });

  const result = (
    await Promise.all(
      requests.map(async (friendRequest) => {
        const peer = (direction === 'incoming'
          ? friendRequest.sender
          : friendRequest.receiver) as unknown as FindUserResult;
        const genderCheck = await validateGenderInteraction(user.id, peer.id);
        return genderCheck.isAllowed ? { requestId: friendRequest.id, user: toGetUser(peer) } : null;
      }),
    )
  ).filter((entry) => entry !== null);

  return NextResponse.json(result);
}
