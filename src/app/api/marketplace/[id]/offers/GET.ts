/**
 * GET /api/marketplace/:id/offers
 * - The seller gets every offer on their listing (their "interested buyers" panel).
 * - A buyer gets only their own offers on it.
 * Anyone else gets an empty list rather than a 403, so the listing page renders fine.
 */
import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { getServerUser } from '@/lib/getServerUser';
import { selectMarketplaceOffer } from '@/lib/prisma/selectMarketplaceOffer';
import { toGetMarketplaceOffer } from '@/lib/prisma/toGetMarketplaceOffer';
import { GetMarketplaceOffer } from '@/types/definitions';

export async function GET(request: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const [user] = await getServerUser();
  if (!user) return NextResponse.json({}, { status: 401 });

  const listingId = parseInt(params.id, 10);
  if (Number.isNaN(listingId)) return NextResponse.json({ error: 'Invalid listing.' }, { status: 400 });

  const listing = await prisma.marketplaceListing.findUnique({
    where: { id: listingId },
    select: { sellerId: true },
  });
  if (!listing) return NextResponse.json({ error: 'Listing not found.' }, { status: 404 });

  const isSeller = listing.sellerId === user.id;

  const offers = await prisma.marketplaceOffer.findMany({
    where: {
      listingId,
      ...(isSeller ? {} : { buyerId: user.id }),
    },
    // Every step of a negotiation is its own row, counter-offers included — a counter is
    // the only live end of its chain, so hiding it left the side it was waiting on with
    // nothing to accept or decline. PENDING sorts first, so whatever needs an answer is
    // at the top.
    orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
    select: selectMarketplaceOffer,
  });

  return NextResponse.json<GetMarketplaceOffer[]>(offers.map((offer) => toGetMarketplaceOffer(offer, user.id)));
}
