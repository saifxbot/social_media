import { NextRequest, NextResponse } from 'next/server';
import { getServerUser } from '@/lib/getServerUser';
import { ensureAdvertiserPixel } from '@/lib/ads/conversions';
import { appBaseUrl } from '@/lib/ads/memberInviteEmail';

export const dynamic = 'force-dynamic';

/** GET /api/ads-manager/pixel — fetch or create advertiser conversion pixel. */
export async function GET() {
  const [user] = await getServerUser();
  if (!user) return NextResponse.json({}, { status: 401 });
  const pixel = await ensureAdvertiserPixel(user.id);
  return NextResponse.json({
    pixel: {
      id: pixel.id,
      name: pixel.name,
      publicKey: pixel.publicKey,
      snippet: `<!-- Amanah Ads Pixel -->\n<script>\nwindow.amanahAds=window.amanahAds||function(){(amanahAds.q=amanahAds.q||[]).push(arguments)};\namanahAds('init','${pixel.publicKey}');\n</script>\n<script async src="${appBaseUrl()}/ads-pixel.js"></script>`,
      convertExample: {
        method: 'POST',
        url: '/api/ads/conversions',
        body: {
          pixelKey: pixel.publicKey,
          eventType: 'PURCHASE',
          clickToken: 'FROM_URL_amanah_click',
          value: 19.99,
          currency: 'USD',
        },
      },
    },
  });
}

/** POST kept for future rename; same as GET ensure. */
export async function POST(_request: NextRequest) {
  return GET();
}
