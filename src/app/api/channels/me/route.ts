import { NextRequest, NextResponse } from 'next/server';
import { getUserId } from '@/lib/auth/getUserId';
import prisma from '@/lib/prisma/prisma';
import { ensureChannelFromRequest } from '@/lib/channel/ensureChannelFromRequest';

export const dynamic = 'force-dynamic';

const channelSelect = {
  id: true,
  name: true,
  handle: true,
  about: true,
  category: true,
  avatar: true,
  banner: true,
  createdAt: true,
  moderationStatus: true,
  moderationReason: true,
  moderatedAt: true,
  _count: {
    select: {
      subscribers: true,
      videos: true,
    },
  },
} as const;

export async function GET(request: NextRequest) {
  try {
    const userId = await getUserId(request);

    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    let channel = await prisma.channel.findFirst({
      where: { ownerId: userId },
      select: channelSelect,
      orderBy: { createdAt: 'desc' },
    });

    if (!channel) {
      const approved = await prisma.channelRequest.findFirst({
        where: { userId, status: 'APPROVED' },
        orderBy: { reviewedAt: 'desc' },
      });
      if (approved) {
        const created = await ensureChannelFromRequest(approved);
        channel = await prisma.channel.findUnique({
          where: { id: created.id },
          select: channelSelect,
        });
      }
    }

    if (!channel) {
      return NextResponse.json({ hasChannel: false, channel: null });
    }

    return NextResponse.json({
      hasChannel: true,
      channel: {
        id: channel.id,
        name: channel.name,
        handle: channel.handle,
        about: channel.about,
        category: channel.category,
        avatar: channel.avatar,
        banner: channel.banner,
        createdAt: channel.createdAt,
        subscriberCount: channel._count.subscribers,
        videoCount: channel._count.videos,
        moderationStatus: channel.moderationStatus,
        moderationReason: channel.moderationReason,
        moderatedAt: channel.moderatedAt,
      },
    });
  } catch (error) {
    console.error('Error checking channel:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to check channel' },
      { status: 500 },
    );
  }
}
