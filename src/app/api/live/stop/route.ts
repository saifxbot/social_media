import { NextRequest, NextResponse } from 'next/server';
import { getUserId } from '@/lib/auth/getUserId';
import prisma from '@/lib/prisma/prisma';

import { handleStreamEnd } from '@/lib/live/vod';

/**
 * POST /api/live/stop
 *
 * Ends an active live stream. Only the stream owner can stop it.
 */
export async function POST(request: NextRequest) {
  try {
    const userId = await getUserId(request);
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const { streamId } = body;

    if (!streamId) {
      return NextResponse.json({ error: 'streamId is required' }, { status: 400 });
    }

    // Find and verify ownership
    const stream = await prisma.liveStream.findUnique({
      where: { id: streamId },
      select: { id: true, userId: true, status: true, streamKey: true },
    });

    if (!stream) {
      return NextResponse.json({ error: 'Stream not found' }, { status: 404 });
    }

    if (stream.userId !== userId) {
      return NextResponse.json({ error: 'Not authorized to stop this stream' }, { status: 403 });
    }

    if (stream.status === 'ENDED' || stream.status === 'FAILED') {
      return NextResponse.json({ error: 'Stream is already ended' }, { status: 400 });
    }

    // End the stream and trigger the VOD conversion pipeline
    const updatedStream = await handleStreamEnd(stream.streamKey);

    return NextResponse.json({
      success: true,
      stream: updatedStream,
    });
  } catch (error) {
    console.error('Error stopping live stream:', error);
    return NextResponse.json({ error: 'Failed to stop live stream' }, { status: 500 });
  }
}
