import { NextRequest, NextResponse } from 'next/server';
import { getServerUser } from '@/lib/getServerUser';
import { serveAdsForUser, AdPlacement } from '@/lib/ads/delivery';

export const dynamic = 'force-dynamic';

/** GET /api/ads/serve?placement=feed&limit=5 */
export async function GET(request: NextRequest) {
  const [user] = await getServerUser();
  if (!user) return NextResponse.json({}, { status: 401 });

  const placement = (request.nextUrl.searchParams.get('placement') || 'feed') as AdPlacement;
  const limit = Math.min(20, Math.max(1, Number(request.nextUrl.searchParams.get('limit') || 5)));

  try {
    const ads = await serveAdsForUser({ userId: user.id, placement, limit });
    return NextResponse.json({ ads, placement });
  } catch (error) {
    console.error('[GET /api/ads/serve]', error);
    return NextResponse.json({ error: 'Failed to serve ads.' }, { status: 500 });
  }
}
