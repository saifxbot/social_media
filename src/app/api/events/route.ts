import { NextRequest, NextResponse } from 'next/server';
import { sendEvent, isProducerHealthy } from '@/lib/event-producer';
import { withRateLimit } from '@/lib/rate-limit/withRateLimit';
import { EVENTS, WireBatchSchema, WireEventSchema, type WireEvent } from '@/lib/analytics-events'; // ← shared schema
import { z } from 'zod';
import { beginEventApiAttempt, completeEventApiAttempt } from '@/lib/analytics/event-api-attempt';

function getClientIp(request: NextRequest): string {
  return request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || request.headers.get('x-real-ip') || 'unknown';
}

function enrichPageViewIp(event: WireEvent, ip: string): WireEvent {
  if (event.event_name !== EVENTS.PAGE_VIEWED) return event;

  let properties: Record<string, unknown> = {};
  if (event.properties) {
    try {
      properties = JSON.parse(event.properties) as Record<string, unknown>;
    } catch {
      properties = {};
    }
  }

  return {
    ...event,
    properties: JSON.stringify({ ...properties, ip }),
  };
}

async function handler(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid event data' }, { status: 400 });
  }

  try {
    const ip = getClientIp(request);
    const isBatch = body !== null && typeof body === 'object' && !Array.isArray(body) && 'events' in body;

    if (isBatch) {
      const { events } = WireBatchSchema.parse(body);
      const enriched = events.map((event) => enrichPageViewIp(event, ip));
      Promise.all(enriched.map((event) => sendEvent(event))).catch((err) =>
        console.error('[Events] Batch send error:', err),
      );

      return NextResponse.json({ success: true, count: enriched.length });
    }

    const event = WireEventSchema.parse(body);
    const enriched = enrichPageViewIp(event, ip);

    sendEvent(enriched).catch((err) => console.error('[Events] Send error:', err));

    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: 'Invalid event data', details: error.errors }, { status: 400 });
    }
    console.error('[Events] Route error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

const rateLimitedPost = withRateLimit(handler, { action: 'TRACK_EVENT' });

export async function POST(request: NextRequest, context: unknown): Promise<Response> {
  let attemptId: bigint;
  try {
    // Record before rate limiting: every POST, including 429s, belongs in the denominator.
    attemptId = await beginEventApiAttempt();
  } catch (error) {
    console.error('[Events] Cannot record API attempt:', error);
    return NextResponse.json({ error: 'Event ingestion temporarily unavailable' }, { status: 503 });
  }

  let response: Response;
  try {
    response = await rateLimitedPost(request, context);
  } catch (error) {
    console.error('[Events] Unhandled POST error:', error);
    response = NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }

  try {
    await completeEventApiAttempt(attemptId, response.status);
  } catch (error) {
    // An unsettled row makes the dashboard metric unavailable instead of falsely healthy.
    console.error('[Events] Cannot complete API attempt:', error);
  }
  return response;
}

export async function GET() {
  const healthy = await isProducerHealthy();
  return NextResponse.json(
    { status: healthy ? 'healthy' : 'unhealthy', timestamp: new Date().toISOString() },
    { status: healthy ? 200 : 503 },
  );
}
