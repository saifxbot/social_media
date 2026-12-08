import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getServerUser } from '@/lib/getServerUser';
import prisma from '@/lib/prisma/prisma';
import { fileNameToUrl } from '@/lib/storage/fileNameToUrl';
import { blockUser, UserBlockServiceError } from '@/lib/user-blocks';
import { fileBlockReport } from '@/lib/moderation/blockReport';

const blockUserSchema = z.object({ targetUserId: z.string().min(1) });

export async function GET() {
  const [user] = await getServerUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const blocks = await prisma.userBlock.findMany({
    where: { blockerId: user.id },
    orderBy: { createdAt: 'desc' },
    select: {
      createdAt: true,
      blocked: {
        select: {
          id: true,
          name: true,
          username: true,
          profilePhoto: true,
          coverPhoto: true,
          bio: true,
          gender: true,
          _count: { select: { followers: true } },
        },
      },
    },
  });

  return NextResponse.json({
    blockedUsers: blocks.map(({ blocked, createdAt }) => {
      const { _count, ...user } = blocked;
      return {
        ...user,
        profilePhoto: fileNameToUrl(user.profilePhoto),
        coverPhoto: fileNameToUrl(user.coverPhoto),
        followerCount: _count.followers,
        blockedAt: createdAt,
      };
    }),
  });
}

export async function POST(request: Request) {
  const [user] = await getServerUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const { targetUserId } = blockUserSchema.parse(await request.json());
    await blockUser(user.id, targetUserId);
    await fileBlockReport(user.id, targetUserId);
    return NextResponse.json({ blocked: true, targetUserId });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: 'targetUserId is required' }, { status: 400 });
    }
    if (error instanceof UserBlockServiceError) {
      if (error.code === 'SELF_BLOCK') {
        return NextResponse.json({ error: 'You cannot block yourself' }, { status: 400 });
      }
      if (error.code === 'USER_NOT_FOUND') {
        return NextResponse.json({ error: 'User not found' }, { status: 404 });
      }
    }

    console.error('Failed to block user:', error);
    return NextResponse.json({ error: 'Failed to block user' }, { status: 500 });
  }
}
