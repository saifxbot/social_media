import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { getUserId } from '@/lib/auth/getUserId';
import { visibleUserWhere } from '@/lib/user-blocks';

// Reads request headers/URL — never prerender at build time
export const dynamic = 'force-dynamic';

/**
 * GET /api/live/streams
 *
 * Lists all currently active live streams across the platform.
 * Useful for discover/feed pages.
 */
export async function GET(request: NextRequest) {
  try {
    const viewerId = await getUserId(request);
    const { searchParams } = new URL(request.url);
    const streamId = searchParams.get('id');

    if (streamId) {
      const stream = await prisma.liveStream.findFirst({
        where: { id: streamId, user: visibleUserWhere(viewerId ?? undefined) },
        select: {
          id: true,
          title: true,
          description: true,
          streamKey: true,
          viewerCount: true,
          startedAt: true,
          postId: true,
          channel: {
            select: {
              id: true,
              name: true,
              handle: true,
              avatar: true,
            },
          },
          user: {
            select: {
              id: true,
              name: true,
              username: true,
              image: true,
            },
          },
        },
      });

      if (!stream) {
        return NextResponse.json({ error: 'Stream not found' }, { status: 404 });
      }

      const llhlsBase = process.env.NEXT_PUBLIC_OME_LLHLS_BASE_URL || 'http://localhost:3335';
      const streamWithUrl = {
        ...stream,
        playbackUrl: `${llhlsBase}/live/${stream.streamKey}/llhls.m3u8`,
      };

      return NextResponse.json({ stream: streamWithUrl, streams: [streamWithUrl] });
    }

    const limit = Math.min(parseInt(searchParams.get('limit') || '20', 10), 50);

    const streams = await prisma.liveStream.findMany({
      where: {
        status: 'LIVE',
        visibility: 'PUBLIC',
        user: visibleUserWhere(viewerId ?? undefined),
      },
      select: {
        id: true,
        title: true,
        description: true,
        streamKey: true,
        viewerCount: true,
        startedAt: true,
        createdAt: true,
        postId: true,
        channel: {
          select: {
            id: true,
            name: true,
            handle: true,
            avatar: true,
          },
        },
        user: {
          select: {
            id: true,
            name: true,
            username: true,
            image: true,
          },
        },
      },
      orderBy: { viewerCount: 'desc' },
      take: limit,
    });

    // Fetch all active stream keys from OvenMediaEngine
    let activeOmeKeys: string[] = [];
    try {
      const omeApiUrl = process.env.OME_API_URL || 'http://localhost:3333';
      const accessToken = process.env.OME_API_ACCESS_TOKEN || 'amanah_ome_api_token_change_me';
      const base64Auth = Buffer.from(accessToken).toString('base64');

      const listRes = await fetch(`${omeApiUrl}/v1/vhosts/default/apps/live/streams`, {
        headers: {
          Authorization: `Basic ${base64Auth}`,
        },
        cache: 'no-store',
      });

      if (listRes.ok) {
        const listData = await listRes.json();
        activeOmeKeys = listData?.response || [];
      }
    } catch (err) {
      console.error('[Streams List OME Sync] Failed to fetch active OME keys:', err);
      // Fallback: assume OME is down/unreachable, keep DB streams
      activeOmeKeys = streams.map((s) => s.streamKey);
    }

    // Identify stale streams (LIVE in DB but missing from OME and > 15s old)
    const now = Date.now();
    const staleStreamIds: string[] = [];
    const validStreams = streams.filter((s) => {
      const isOmeActive = activeOmeKeys.includes(s.streamKey);
      const ageInSeconds = (now - new Date(s.startedAt || s.createdAt).getTime()) / 1000;

      if (!isOmeActive && ageInSeconds > 15) {
        staleStreamIds.push(s.id);
        return false;
      }
      return true;
    });

    // Update stale streams in DB
    if (staleStreamIds.length > 0) {
      console.log(`[Streams List Sync] Found ${staleStreamIds.length} stale streams. Marking as ended in DB.`);
      try {
        await prisma.liveStream.updateMany({
          where: { id: { in: staleStreamIds } },
          data: {
            status: 'ENDED',
            endedAt: new Date(),
          },
        });
      } catch (e) {
        console.error('[Streams List Sync] Failed to update stale streams:', e);
      }
    }

    // Build playback URLs
    const llhlsBase = process.env.NEXT_PUBLIC_OME_LLHLS_BASE_URL || 'http://localhost:3335';

    const streamsWithUrls = validStreams.map((s) => ({
      ...s,
      playbackUrl: `${llhlsBase}/live/${s.streamKey}/llhls.m3u8`,
    }));

    return NextResponse.json({ streams: streamsWithUrls });
  } catch (error) {
    console.error('Error fetching live streams:', error);
    return NextResponse.json({ error: 'Failed to fetch streams' }, { status: 500 });
  }
}
