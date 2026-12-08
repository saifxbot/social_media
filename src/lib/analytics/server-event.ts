import { randomUUID } from 'crypto';
import { sendEvent } from '@/lib/event-producer';
import { DEVICE_TYPE, PLATFORM, EVENTS, CONTENT_SOURCE } from '@/lib/analytics-events';
import prisma from '@/lib/prisma/prisma';

/** Emit a server-side analytics event into the Kafka → ClickHouse pipeline. */
export function emitServerAnalyticsEvent(input: {
  event_name: string;
  user_id?: string | null;
  content_id?: string | null;
  creator_id?: string | null;
  properties?: Record<string, unknown>;
}) {
  if (!process.env.KAFKA_BROKERS) return;

  sendEvent({
    event_id: randomUUID(),
    event_name: input.event_name,
    user_id: input.user_id ?? null,
    session_id: `server-${randomUUID()}`,
    device_type: DEVICE_TYPE.DESKTOP,
    platform: PLATFORM.WEB,
    content_id: input.content_id ?? null,
    creator_id: input.creator_id ?? null,
    timestamp: new Date().toISOString(),
    properties: input.properties ? JSON.stringify(input.properties) : undefined,
  }).catch((err) => console.error('[emitServerAnalyticsEvent]', err));
}

/** Fires BusinessPageMessageSent when a DM's recipient owns a business page. */
export async function trackBusinessPageMessageIfApplicable(senderId: string, recipientId: string) {
  const page = await prisma.businessPage.findFirst({
    where: { ownerId: recipientId },
    select: { id: true },
  });
  if (!page) return;

  emitServerAnalyticsEvent({
    event_name: EVENTS.BUSINESS_PAGE_MESSAGE_SENT,
    user_id: senderId,
    content_id: page.id,
    properties: {
      business_page_id: page.id,
      content_source: CONTENT_SOURCE.BUSINESS_PAGE,
    },
  });
}
