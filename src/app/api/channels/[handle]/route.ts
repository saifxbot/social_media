import { NextRequest, NextResponse } from 'next/server';
import { getUserId } from '@/lib/auth/getUserId';
import prisma from '@/lib/prisma/prisma';
import { visibleUserWhere } from '@/lib/user-blocks';

export async function GET(request: NextRequest, props: { params: Promise<{ handle: string }> }) {
  const params = await props.params;
  try {
    const userId = await getUserId(request);
    const { handle } = params;

    const channel = await prisma.channel.findFirst({
      where: {
        handle: { equals: handle, mode: 'insensitive' },
        owner: visibleUserWhere(userId ?? undefined),
      },
      include: {
        owner: {
          select: {
            id: true,
            name: true,
            username: true,
            image: true,
          },
        },
        _count: {
          select: {
            subscribers: true,
            videos: {
              where: { status: 'READY', visibility: 'PUBLIC', moderationStatus: 'ACTIVE' },
            },
          },
        },
      },
    });

    if (!channel) {
      return NextResponse.json({ error: 'Channel not found' }, { status: 404 });
    }

    // Owner (and staff with adminRole) can still open their own / for review.
    if (channel.moderationStatus !== 'ACTIVE') {
      const isOwner = !!userId && userId === channel.ownerId;
      let isStaff = false;
      if (userId && !isOwner) {
        const staff = await prisma.user.findUnique({
          where: { id: userId },
          select: { adminRole: true },
        });
        isStaff = !!staff?.adminRole;
      }
      if (!isOwner && !isStaff) {
        return NextResponse.json({ error: 'Channel not found' }, { status: 404 });
      }
    }

    // Check if current user is subscribed
    let isSubscribed = false;
    if (userId) {
      const subscription = await prisma.subscription.findUnique({
        where: {
          channelId_userId: {
            channelId: channel.id,
            userId: userId,
          },
        },
      });
      isSubscribed = !!subscription;
    }

    return NextResponse.json({
      channel: {
        id: channel.id,
        name: channel.name,
        handle: channel.handle,
        about: channel.about,
        category: channel.category,
        avatar: channel.avatar,
        banner: channel.banner,
        owner: channel.owner,
        subscriberCount: channel._count.subscribers,
        videoCount: channel._count.videos,
        createdAt: channel.createdAt,
        isSubscribed,
      },
    });
  } catch (error) {
    console.error('Error fetching channel:', error);
    return NextResponse.json({ error: 'Failed to fetch channel' }, { status: 500 });
  }
}
