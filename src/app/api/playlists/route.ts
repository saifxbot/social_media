import { NextRequest, NextResponse } from 'next/server';
import { getUserId } from '@/lib/auth/getUserId';
import prisma from '@/lib/prisma/prisma';
import { InvalidPlaylistThumbnail, savePlaylistThumbnail } from '@/lib/storage/savePlaylistThumbnail';

export async function POST(request: NextRequest) {
  try {
    const userId = await getUserId(request);
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const form = request.headers.get('content-type')?.includes('multipart/form-data') ? await request.formData() : null;
    const body = form ? Object.fromEntries(form.entries()) : await request.json();
    const { title, description, visibility } = body;

    if (typeof title !== 'string' || !title.trim()) {
      return NextResponse.json({ error: 'Title is required' }, { status: 400 });
    }
    if (description != null && typeof description !== 'string') {
      return NextResponse.json({ error: 'Invalid description' }, { status: 400 });
    }
    if (visibility && !['PUBLIC', 'PRIVATE', 'UNLISTED'].includes(visibility)) {
      return NextResponse.json({ error: 'Invalid visibility' }, { status: 400 });
    }

    // Instant gates only; AI runs after create so model warmup/busy never blocks Save.
    const { moderateContentInstantGates, getModerationErrorMessage } = await import(
      '@/lib/contentModeration'
    );
    type DeferredField = { field: 'title' | 'description'; submitted: string; previous: string | null };
    const fieldsToDefer: DeferredField[] = [];

    const titleTrimmed = title.trim();
    const titleMod = await moderateContentInstantGates(titleTrimmed);
    if (!titleMod.allowed) {
      return NextResponse.json({ errorMessage: getModerationErrorMessage(titleMod) }, { status: 422 });
    }
    if (!titleMod.isSacred && titleMod.source !== 'llm') {
      fieldsToDefer.push({ field: 'title', submitted: titleTrimmed, previous: null });
    }

    const descTrimmed = typeof description === 'string' ? description.trim() : '';
    if (descTrimmed) {
      const descMod = await moderateContentInstantGates(descTrimmed);
      if (!descMod.allowed) {
        return NextResponse.json({ errorMessage: getModerationErrorMessage(descMod) }, { status: 422 });
      }
      if (!descMod.isSacred && descMod.source !== 'llm') {
        fieldsToDefer.push({ field: 'description', submitted: descTrimmed, previous: null });
      }
    }

    // Find owner's channel
    const channel = await prisma.channel.findFirst({
      where: { ownerId: userId },
    });

    const thumbnail = await savePlaylistThumbnail(form?.get('thumbnail') ?? null);
    const playlist = await prisma.playlist.create({
      data: {
        channelId: channel?.id || null,
        userId: channel ? null : userId,
        thumbnail,
        title: titleTrimmed,
        description: descTrimmed || null,
        visibility: visibility || 'PUBLIC',
      },
    });

    if (fieldsToDefer.length > 0) {
      const { scheduleDeferredPlaylistModeration } = await import(
        '@/lib/moderation/deferredPlaylistModeration'
      );
      scheduleDeferredPlaylistModeration({
        playlistId: playlist.id,
        userId,
        fields: fieldsToDefer,
        deleteOnGuilt: true,
      });
    }

    return NextResponse.json({ playlist });
  } catch (error) {
    if (error instanceof InvalidPlaylistThumbnail) return NextResponse.json({ error: error.message }, { status: 400 });
    console.error('Error creating playlist:', error);
    return NextResponse.json({ error: 'Failed to create playlist' }, { status: 500 });
  }
}

export async function GET(request: NextRequest) {
  try {
    const userId = await getUserId(request);
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const channel = await prisma.channel.findFirst({
      where: { ownerId: userId },
    });

    const { searchParams } = new URL(request.url);
    const videoIdStr = searchParams.get('videoId');
    const videoId = videoIdStr ? parseInt(videoIdStr, 10) : null;

    const playlists = await prisma.playlist.findMany({
      where: channel ? { channelId: channel.id } : { userId: userId },
      include: {
        _count: {
          select: { items: true },
        },
        items: {
          orderBy: { position: 'asc' },
          select: {
            videoId: true,
            video: {
              select: { thumbnail: true },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    const formattedPlaylists = playlists.map((pl) => ({
      id: pl.id,
      channelId: pl.channelId,
      title: pl.title,
      description: pl.description,
      createdAt: pl.createdAt,
      visibility: pl.visibility,
      videoCount: pl._count.items,
      hasVideo: videoId !== null ? pl.items.some((item) => item.videoId === videoId) : false,
      thumbnail: pl.thumbnail ?? pl.items[0]?.video?.thumbnail ?? null,
      firstVideoId: pl.items[0]?.videoId ?? null,
    }));

    return NextResponse.json({ playlists: formattedPlaylists });
  } catch (error) {
    console.error('Error fetching playlists:', error);
    return NextResponse.json({ error: 'Failed to fetch playlists' }, { status: 500 });
  }
}
