import prisma from '@/lib/prisma/prisma';
import { getServerUser } from '@/lib/getServerUser';
import { NextResponse } from 'next/dist/server/web/spec-extension/response';

export async function POST(req: Request) {
  try {
    const [user] = await getServerUser();

    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Progress beacons are frequently sent via `navigator.sendBeacon` (or a fetch
    // with keepalive) on tab-close/navigation, which can arrive with an empty or
    // truncated body — req.json() throws SyntaxError on those, which was falling
    // through to the generic 500 handler below. Treat it as a normal bad request.
    let body: { videoId?: unknown; progress?: unknown; completed?: unknown };
    try {
      body = await req.json();
    } catch {
      return Response.json({ error: 'Invalid or empty JSON body' }, { status: 400 });
    }

    const videoId = Number(body.videoId);
    const progress = Math.floor(Number(body.progress || 0));
    const completed = Boolean(body.completed);

    if (isNaN(videoId) || videoId <= 0) {
      return Response.json({ error: 'Invalid videoId' }, { status: 400 });
    }

    if (isNaN(progress) || progress < 0) {
      return Response.json({ error: 'Invalid progress' }, { status: 400 });
    }

    // Session can outlive a DB reset — verify the user row still exists.
    const [dbUser, videoExists] = await Promise.all([
      prisma.user.findUnique({ where: { id: user.id }, select: { id: true } }),
      prisma.video.findUnique({ where: { id: videoId }, select: { id: true } }),
    ]);

    if (!dbUser) {
      return Response.json(
        { error: 'Session expired. Please sign out and sign in again.' },
        { status: 401 },
      );
    }

    if (!videoExists) {
      return Response.json({ error: 'Video not found' }, { status: 404 });
    }

    await prisma.watchHistory.upsert({
      where: {
        userId_videoId: {
          userId: user.id,
          videoId,
        },
      },
      update: {
        progress,
        completed,
        lastWatchedAt: new Date(),
      },
      create: {
        userId: user.id,
        videoId,
        progress,
        completed,
      },
    });

    return Response.json({ ok: true });
  } catch (error) {
    console.error('Error updating watch history:', error);
    return Response.json({ error: error instanceof Error ? error.message : 'Internal server error' }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  try {
    const [user] = await getServerUser();

    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    let videoIdString = searchParams.get('videoId');

    // Also support getting it from body if searchParams didn't have it
    if (!videoIdString) {
      try {
        const body = await req.json();
        videoIdString = body.videoId;
      } catch {
        // ignore body parse errors
      }
    }

    const videoId = Number(videoIdString);

    if (isNaN(videoId) || videoId <= 0) {
      return Response.json({ error: 'Invalid videoId' }, { status: 400 });
    }

    await prisma.watchHistory.delete({
      where: {
        userId_videoId: {
          userId: user.id,
          videoId,
        },
      },
    });

    return Response.json({ ok: true });
  } catch (error) {
    console.error('Error deleting watch history item:', error);
    // If it's a "Record to delete does not exist" error from Prisma (P2025)
    // we can still return 200/ok since the end state is achieved.
    if (error && typeof error === 'object' && 'code' in error && error.code === 'P2025') {
      return Response.json({ ok: true });
    }
    return Response.json({ error: error instanceof Error ? error.message : 'Internal server error' }, { status: 500 });
  }
}
