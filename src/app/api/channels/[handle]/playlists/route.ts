import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { getUserId } from '@/lib/auth/getUserId';
import { areUsersBlocked } from '@/lib/user-blocks';

export async function GET(request: NextRequest, props: { params: Promise<{ handle: string }> }) {
  const params = await props.params;
  try {
    const viewerId = await getUserId(request);
    const { handle } = params;

    const channel = await prisma.channel.findUnique({
      where: { handle },
      select: { id: true, ownerId: true },
    });

    if (!channel) {
      return NextResponse.json({ error: 'Channel not found' }, { status: 404 });
    }
    if (viewerId && (await areUsersBlocked(viewerId, channel.ownerId))) {
      return NextResponse.json({ error: 'Channel not found' }, { status: 404 });
    }

    const playlists = await prisma.playlist.findMany({
      where: {
        channelId: channel.id,
        visibility: 'PUBLIC',
      },
      select: {
        id: true,
        title: true,
        description: true,
        thumbnail: true,
        createdAt: true,
        _count: { select: { items: true } },
        items: {
          take: 1,
          orderBy: { position: 'asc' },
          select: {
            video: {
              select: { id: true, thumbnail: true, title: true },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return NextResponse.json({
      playlists: playlists.map((pl) => ({
        id: pl.id,
        title: pl.title,
        description: pl.description,
        createdAt: pl.createdAt,
        videoCount: pl._count.items,
        thumbnail: pl.thumbnail ?? pl.items[0]?.video?.thumbnail ?? null,
        firstVideoId: pl.items[0]?.video?.id ?? null,
      })),
    });
  } catch (error) {
    console.error('Error fetching channel playlists:', error);
    return NextResponse.json({ error: 'Failed to fetch playlists' }, { status: 500 });
  }
}
