/**
 * GET /api/marketplace/offers?role=buying|selling
 * - Every offer the current user is involved in, for the Marketplace "Offers" tab.
 *   `buying`  — offers they sent (plus the seller's counters back to them).
 *   `selling` — offers sitting on their own listings.
 */
import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { getServerUser } from '@/lib/getServerUser';
import { selectMarketplaceOffer } from '@/lib/prisma/selectMarketplaceOffer';
import { toGetMarketplaceOffer } from '@/lib/prisma/toGetMarketplaceOffer';
import { GetMarketplaceOffer } from '@/types/definitions';

export async function GET(request: Request) {
  const [user] = await getServerUser();
  if (!user) return NextResponse.json({}, { status: 401 });

  const role = new URL(request.url).searchParams.get('role') === 'selling' ? 'selling' : 'buying';

  const offers = await prisma.marketplaceOffer.findMany({
    where: role === 'selling' ? { sellerId: user.id } : { buyerId: user.id },
    orderBy: [{ createdAt: 'desc' }],
    take: 100,
    select: selectMarketplaceOffer,
  });

  return NextResponse.json<GetMarketplaceOffer[]>(offers.map((offer) => toGetMarketplaceOffer(offer, user.id)));
}
