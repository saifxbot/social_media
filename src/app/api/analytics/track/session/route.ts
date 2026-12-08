import { NextRequest, NextResponse } from 'next/server';
import { getServerUser } from '@/lib/getServerUser';
import { trackSession } from '@/lib/analytics/session-tracker';

/**
 * POST /api/analytics/track/session
 * Track or update a user session
 */
export async function POST(req: NextRequest) {
  try {
    const [user] = await getServerUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    let body;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
    }
    const { sessionId, entryPage, referrer } = body;

    const userAgent = req.headers.get('user-agent') || undefined;

    const newSessionId = await trackSession({
      userId: user.id,
      sessionId,
      userAgent,
      entryPage,
      referrer,
    });

    return NextResponse.json({ sessionId: newSessionId });
  } catch (error) {
    console.error('Error tracking session:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
