import { NextRequest, NextResponse } from 'next/server';
import { getUserId } from '@/lib/auth/getUserId';
import prisma from '@/lib/prisma/prisma';

export async function POST(
  request: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  const params = await props.params;
  try {
    const userId = await getUserId(request);
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const playlistId = parseInt(params.id, 10);
    if (isNaN(playlistId)) {
      return NextResponse.json({ error: 'Invalid playlist ID' }, { status: 400 });
    }

    const body = await request.json();
    const videoId = parseInt(body.videoId, 10);
    if (isNaN(videoId)) {
      return NextResponse.json({ error: 'Invalid video ID' }, { status: 400 });
    }

    // Find playlist and check ownership
    const playlist = await prisma.playlist.findUnique({
      where: { id: playlistId },
      select: {
        channel: {
          select: { ownerId: true },
        },
        userId: true,
      },
    });

    if (!playlist) {
      return NextResponse.json({ error: 'Playlist not found' }, { status: 404 });
    }

    const isAuthorizedOwner = playlist.channel ? playlist.channel.ownerId === userId : playlist.userId === userId;

    if (!isAuthorizedOwner) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    // Check if video already exists in the playlist
    const existingItem = await prisma.playlistItem.findFirst({
      where: {
        playlistId,
        videoId,
      },
    });

    if (existingItem) {
      return NextResponse.json({ error: 'Video already in playlist' }, { status: 400 });
    }

    // Find next position
    const maxPositionItem = await prisma.playlistItem.findFirst({
      where: { playlistId },
      orderBy: { position: 'desc' },
      select: { position: true },
    });

    const nextPosition = maxPositionItem ? maxPositionItem.position + 1 : 0;

    const playlistItem = await prisma.playlistItem.create({
      data: {
        playlistId,
        videoId,
        position: nextPosition,
      },
    });

    return NextResponse.json({ playlistItem });
  } catch (error) {
    console.error('Error adding video to playlist:', error);
    return NextResponse.json({ error: 'Failed to add video to playlist' }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  const params = await props.params;
  try {
    const userId = await getUserId(request);
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const playlistId = parseInt(params.id, 10);
    if (isNaN(playlistId)) {
      return NextResponse.json({ error: 'Invalid playlist ID' }, { status: 400 });
    }

    const { searchParams } = new URL(request.url);
    const videoId = parseInt(searchParams.get('videoId') || '', 10);
    if (isNaN(videoId)) {
      return NextResponse.json({ error: 'Invalid video ID' }, { status: 400 });
    }

    // Find playlist and check ownership
    const playlist = await prisma.playlist.findUnique({
      where: { id: playlistId },
      select: {
        channel: {
          select: { ownerId: true },
        },
        userId: true,
      },
    });

    if (!playlist) {
      return NextResponse.json({ error: 'Playlist not found' }, { status: 404 });
    }

    const isAuthorizedOwner = playlist.channel ? playlist.channel.ownerId === userId : playlist.userId === userId;

    if (!isAuthorizedOwner) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    // Find item to delete
    const itemToDelete = await prisma.playlistItem.findFirst({
      where: {
        playlistId,
        videoId,
      },
    });

    if (!itemToDelete) {
      return NextResponse.json({ error: 'Video not found in playlist' }, { status: 404 });
    }

    await prisma.playlistItem.delete({
      where: {
        id: itemToDelete.id,
      },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error removing video from playlist:', error);
    return NextResponse.json({ error: 'Failed to remove video from playlist' }, { status: 500 });
  }
}
