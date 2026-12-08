import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { getUserId } from '@/lib/auth/getUserId';
import prisma from '@/lib/prisma/prisma';
import { fileNameToUrl } from '@/lib/storage/fileNameToUrl';

export const dynamic = 'force-dynamic';

const DEFAULT_LIMIT = 30;
const MAX_LIMIT = 100;

/**
 * Lists the subscribers of a channel owned by the signed-in user.
 * Only the channel owner can see this list.
 *
 * Query: channelId (required), cursor (subscription id, optional), limit (optional).
 */
export async function GET(request: NextRequest) {
  try {
    const userId = await getUserId(request);
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = request.nextUrl;
    const channelId = Number(searchParams.get('channelId'));
    if (!Number.isInteger(channelId) || channelId <= 0) {
      return NextResponse.json({ error: 'Invalid channelId' }, { status: 400 });
    }

    const channel = await prisma.channel.findUnique({
      where: { id: channelId },
      select: { ownerId: true },
    });
    // Same response for "missing" and "not yours" so channel ids can't be probed.
    if (!channel || channel.ownerId !== userId) {
      return NextResponse.json({ error: 'Channel not found' }, { status: 404 });
    }

    const rawLimit = Number(searchParams.get('limit')) || DEFAULT_LIMIT;
    const limit = Math.min(Math.max(1, Math.floor(rawLimit)), MAX_LIMIT);
    const cursorParam = searchParams.get('cursor');
    const cursor = cursorParam ? Number(cursorParam) : null;
    if (cursor !== null && (!Number.isInteger(cursor) || cursor <= 0)) {
      return NextResponse.json({ error: 'Invalid cursor' }, { status: 400 });
    }

    const where: Prisma.SubscriptionWhereInput = {
      channelId,
      user: { deletedAt: null },
    };

    const [rows, total] = await Promise.all([
      prisma.subscription.findMany({
        where,
        orderBy: { id: 'desc' },
        take: limit + 1,
        ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
        select: {
          id: true,
          createdAt: true,
          user: {
            select: {
              id: true,
              name: true,
              username: true,
              image: true,
              profilePhoto: true,
            },
          },
        },
      }),
      prisma.subscription.count({ where }),
    ]);

    const hasMore = rows.length > limit;
    const page = hasMore ? rows.slice(0, limit) : rows;

    return NextResponse.json({
      subscribers: page.map((row) => ({
        id: row.user.id,
        name: row.user.name,
        username: row.user.username,
        photo: fileNameToUrl(row.user.profilePhoto) ?? row.user.image,
        subscribedAt: row.createdAt,
      })),
      total,
      nextCursor: hasMore ? page[page.length - 1].id : null,
    });
  } catch (error) {
    console.error('Error fetching channel subscribers:', error);
    return NextResponse.json({ error: 'Failed to fetch subscribers' }, { status: 500 });
  }
}
