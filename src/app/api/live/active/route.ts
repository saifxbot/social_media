import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { getUserId } from '@/lib/auth/getUserId';
import { visibleUserWhere } from '@/lib/user-blocks';
import { isFeatureEnabled } from '@/lib/featureFlags';
import { FeatureFlagKey } from '@/lib/featureFlagKeys';

// Reads request headers/URL — never prerender at build time
export const dynamic = 'force-dynamic';

/**
 * GET /api/live/active?channelHandle=xxx
 *
 * Check if a channel currently has an active live stream.
 * Returns stream info + playback URLs if live.
 */
export async function GET(request: NextRequest) {
  try {
    const viewerId = await getUserId(request);
    const { searchParams } = new URL(request.url);
    const channelHandle = searchParams.get('channelHandle');

    if (!channelHandle) {
      return NextResponse.json({ error: 'channelHandle is required' }, { status: 400 });
    }

    const channel = await prisma.channel.findFirst({
      where: { handle: channelHandle, owner: visibleUserWhere(viewerId ?? undefined) },
      select: { id: true, name: true, handle: true, avatar: true },
    });

    if (!channel) {
      return NextResponse.json({ error: 'Channel not found' }, { status: 404 });
    }

    // Find the active stream
    const activeStream = await prisma.liveStream.findFirst({
      where: {
        channelId: channel.id,
        status: 'LIVE',
      },
      select: {
        id: true,
        title: true,
        description: true,
        streamKey: true,
        viewerCount: true,
        peakViewers: true,
        startedAt: true,
        createdAt: true,
        postId: true,
      },
    });

    // Live streaming switched off by an admin: report the channel as not live.
    if (!activeStream || !(await isFeatureEnabled(FeatureFlagKey.LIVE_STREAMING_ENABLED))) {
      return NextResponse.json({ isLive: false, channel });
    }

    let updatedViewerCount = activeStream.viewerCount;
    let updatedPeakViewers = activeStream.peakViewers;

    // Fetch active connection metrics from OvenMediaEngine REST API
    try {
      const omeApiUrl = process.env.OME_API_URL || 'http://localhost:3333';
      const accessToken = process.env.OME_API_ACCESS_TOKEN || 'amanah_ome_api_token_change_me';
      const base64Auth = Buffer.from(accessToken).toString('base64');

      const statsRes = await fetch(
        `${omeApiUrl}/v1/stats/current/vhosts/default/apps/live/streams/${activeStream.streamKey}`,
        {
          headers: {
            Authorization: `Basic ${base64Auth}`,
          },
          cache: 'no-store',
        },
      );

      if (statsRes.status === 404) {
        // Only mark as ended if it has been active for at least 15 seconds (to avoid startup race conditions)
        const ageInSeconds = (Date.now() - new Date(activeStream.startedAt || activeStream.createdAt).getTime()) / 1000;
        if (ageInSeconds > 15) {
          console.log(
            `[Active Stream Sync] OME returned 404 for stream ${activeStream.streamKey} (Age: ${ageInSeconds}s). Marking stream as ended.`,
          );
          await prisma.liveStream.update({
            where: { id: activeStream.id },
            data: {
              status: 'ENDED',
              endedAt: new Date(),
            },
          });
          return NextResponse.json({ isLive: false, channel });
        }
      }

      if (statsRes.ok) {
        const statsData = await statsRes.json();
        const connections = statsData?.response?.connections || {};

        // Sum connections across standard play outputs.
        // Note: The broadcaster publishes via WebRTC, which OME includes under 'webrtc' connections.
        // Since our player plays strictly via LL-HLS / HLS, we exclude 'webrtc' from the viewer count.
        const activeConnections = (connections.llhls || 0) + (connections.hls || 0);

        if (activeConnections !== activeStream.viewerCount) {
          updatedViewerCount = activeConnections;
          updatedPeakViewers = Math.max(activeStream.peakViewers, activeConnections);

          await prisma.liveStream.update({
            where: { id: activeStream.id },
            data: {
              viewerCount: updatedViewerCount,
              peakViewers: updatedPeakViewers,
            },
          });
        }
      }
    } catch (err) {
      console.error('[OME Viewer Query] Error fetching metrics:', err);
    }

    // Build playback URLs
    const llhlsBase = process.env.NEXT_PUBLIC_OME_LLHLS_BASE_URL || 'http://localhost:3335';
    const webrtcBase = process.env.NEXT_PUBLIC_OME_WEBRTC_SIGNALING_URL || 'ws://localhost:3334';

    return NextResponse.json({
      isLive: true,
      channel,
      stream: {
        id: activeStream.id,
        title: activeStream.title,
        description: activeStream.description,
        viewerCount: updatedViewerCount,
        peakViewers: updatedPeakViewers,
        startedAt: activeStream.startedAt,
        postId: activeStream.postId,
        playbackUrl: `${llhlsBase}/live/${activeStream.streamKey}/llhls.m3u8`,
        webrtcPlaybackUrl: `${webrtcBase}/live/${activeStream.streamKey}`,
      },
    });
  } catch (error) {
    console.error('Error checking active stream:', error);
    return NextResponse.json({ error: 'Failed to check stream status' }, { status: 500 });
  }
}
