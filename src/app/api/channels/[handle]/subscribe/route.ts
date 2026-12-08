import { NextRequest, NextResponse } from 'next/server';
import { getUserId } from '@/lib/auth/getUserId';
import prisma from '@/lib/prisma/prisma';
import { areUsersBlocked } from '@/lib/user-blocks';
import { recordUserActivation } from '@/lib/analytics/record-user-activation';
import { emitServerAnalyticsEvent } from '@/lib/analytics/server-event';
import { EVENTS } from '@/lib/analytics-events';

export async function POST(request: NextRequest, props: { params: Promise<{ handle: string }> }) {
  const params = await props.params;
  try {
    const userId = await getUserId(request);
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { handle } = params;

    // Find channel by handle
    const channel = await prisma.channel.findUnique({
      where: { handle },
      select: { id: true, ownerId: true },
    });

    if (!channel) {
      return NextResponse.json({ error: 'Channel not found' }, { status: 404 });
    }
    if (await areUsersBlocked(userId, channel.ownerId)) {
      return NextResponse.json({ error: 'Channel not found' }, { status: 404 });
    }

    // Prevent subscribing to own channel
    if (channel.ownerId === userId) {
      return NextResponse.json({ error: 'Cannot subscribe to your own channel' }, { status: 400 });
    }

    // Check if already subscribed
    const existingSubscription = await prisma.subscription.findUnique({
      where: {
        channelId_userId: {
          channelId: channel.id,
          userId,
        },
      },
    });

    if (existingSubscription) {
      return NextResponse.json({ error: 'Already subscribed' }, { status: 400 });
    }

    // Create subscription
    const subscription = await prisma.subscription.create({
      data: {
        channelId: channel.id,
        userId,
      },
    });
    await recordUserActivation(userId, 'follow_added', subscription.createdAt);
    emitServerAnalyticsEvent({
      event_name: EVENTS.SUBSCRIPTION_ADDED,
      user_id: userId,
      content_id: String(channel.id),
      creator_id: channel.ownerId,
      properties: { channel_handle: handle, metric_source: 'server_success' },
    });

    return NextResponse.json({ success: true, subscribed: true });
  } catch (error) {
    console.error('Error subscribing to channel:', error);
    return NextResponse.json({ error: 'Failed to subscribe' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest, props: { params: Promise<{ handle: string }> }) {
  const params = await props.params;
  try {
    const userId = await getUserId(request);
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { handle } = params;

    // Find channel by handle
    const channel = await prisma.channel.findUnique({
      where: { handle },
      select: { id: true, ownerId: true },
    });

    if (!channel) {
      return NextResponse.json({ error: 'Channel not found' }, { status: 404 });
    }

    // Delete subscription
    const deleted = await prisma.subscription.deleteMany({
      where: {
        channelId: channel.id,
        userId,
      },
    });

    if (deleted.count > 0) {
      emitServerAnalyticsEvent({
        event_name: EVENTS.SUBSCRIPTION_REMOVED,
        user_id: userId,
        content_id: String(channel.id),
        creator_id: channel.ownerId,
        properties: { channel_handle: handle, metric_source: 'server_success' },
      });
    }

    return NextResponse.json({ success: true, subscribed: false });
  } catch (error) {
    console.error('Error unsubscribing from channel:', error);
    return NextResponse.json({ error: 'Failed to unsubscribe' }, { status: 500 });
  }
}
