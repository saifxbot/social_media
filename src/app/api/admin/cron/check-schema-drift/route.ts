import { NextRequest, NextResponse } from 'next/server';
import { runSchemaDriftCheck } from '@/lib/analytics/schema-drift-check';

export const runtime = 'nodejs';
export const maxDuration = 30;

export async function POST(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    return NextResponse.json({ success: true, ...(await runSchemaDriftCheck()) });
  } catch (error) {
    console.error('[schema-drift] Scheduled check failed:', error);
    return NextResponse.json({ error: 'Schema drift check failed' }, { status: 500 });
  }
}
