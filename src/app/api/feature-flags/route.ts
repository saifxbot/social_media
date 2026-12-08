import { NextResponse } from 'next/server';
import { getFeatureFlags } from '@/lib/featureFlags';

export const dynamic = 'force-dynamic';

/**
 * GET /api/feature-flags
 * Read-only on/off state of the admin-managed feature flags, so the UI can hide
 * switched-off features. The API routes enforce the same flags on their own.
 */
export async function GET() {
  return NextResponse.json(await getFeatureFlags());
}
