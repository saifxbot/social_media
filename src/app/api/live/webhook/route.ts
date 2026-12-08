import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { recordUserActivation } from '@/lib/analytics/record-user-activation';

/**
 * POST /api/live/webhook
 *
 * Receives webhooks from OvenMediaEngine when streams start/stop publishing.
 * OME sends events like:
 *   - Stream created (publish start)
 *   - Stream deleted (publish stop)
 *
 * The stream name in OME corresponds to our streamKey.
 */
import { startRecording } from '@/lib/live/ome';
import { handleStreamEnd } from '@/lib/live/vod';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    // OME sends different event types
    // Common payload fields: eventType, streamName, appName, etc.
    const { eventType, stream } = body;
    const streamName = stream?.name || body.streamName;

    if (!streamName) {
      return NextResponse.json({ error: 'Missing stream name' }, { status: 400 });
    }

    console.log(`[OME Webhook] Event: ${eventType}, Stream: ${streamName}`);

    switch (eventType) {
      case 'streamCreated':
      case 'publish': {
        // Stream started publishing — update status to LIVE
        const updated = await prisma.liveStream.updateMany({
          where: {
            streamKey: streamName,
            status: { in: ['PENDING', 'LIVE'] },
          },
          data: {
            status: 'LIVE',
            startedAt: new Date(),
          },
        });

        if (updated.count === 0) {
          console.warn(`[OME Webhook] No pending stream found for key: ${streamName}`);
        } else {
          // The live post only counts once the stream actually reaches LIVE.
          const publishedStream = await prisma.liveStream.findFirst({
            where: { streamKey: streamName },
            select: { userId: true, startedAt: true },
          });
          if (publishedStream) {
            await recordUserActivation(
              publishedStream.userId,
              'post_published',
              publishedStream.startedAt ?? new Date(),
            );
          }
          // Command OME to start recording the stream
          await startRecording(streamName);
        }

        break;
      }

      case 'streamDeleted':
      case 'unpublish': {
        // Stream stopped publishing — handle ending the stream and processing VOD
        await handleStreamEnd(streamName);
        break;
      }

      default:
        console.log(`[OME Webhook] Unhandled event type: ${eventType}`);
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error processing OME webhook:', error);
    return NextResponse.json({ error: 'Webhook processing failed' }, { status: 500 });
  }
}
