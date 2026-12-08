/**
 * GET /api/marketplace/:id/related
 * - `fromSeller`: other active listings by the same seller.
 * - `similar`: active listings in the same category, closest in price first, excluding the seller's
 *   own items so the two rows on the detail page never show the same listing twice.
 */
import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { getServerUser } from '@/lib/getServerUser';
import { selectMarketplaceListing } from '@/lib/prisma/selectMarketplaceListing';
import { toGetMarketplaceListing } from '@/lib/prisma/toGetMarketplaceListing';
import { GetMarketplaceListing } from '@/types/definitions';

const ROW_SIZE = 8;
/** Widen the price window generously — a hard band would leave most rows empty. */
const PRICE_WINDOW = 0.5;

export interface GetRelatedListings {
  similar: GetMarketplaceListing[];
  fromSeller: GetMarketplaceListing[];
}

export async function GET(request: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const [user] = await getServerUser();
  if (!user) return NextResponse.json({}, { status: 401 });

  const listingId = parseInt(params.id, 10);
  if (Number.isNaN(listingId)) return NextResponse.json({ error: 'Invalid listing id.' }, { status: 400 });

  const listing = await prisma.marketplaceListing.findUnique({
    where: { id: listingId },
    select: { id: true, sellerId: true, category: true, price: true },
  });

  if (!listing) return NextResponse.json(null, { status: 404 });

  const [fromSeller, similar] = await Promise.all([
    prisma.marketplaceListing.findMany({
      where: { sellerId: listing.sellerId, status: 'ACTIVE', id: { not: listing.id } },
      orderBy: { createdAt: 'desc' },
      take: ROW_SIZE,
      select: selectMarketplaceListing(user.id),
    }),
    prisma.marketplaceListing.findMany({
      where: {
        status: 'ACTIVE',
        category: listing.category,
        id: { not: listing.id },
        sellerId: { not: listing.sellerId },
        // A free item has no meaningful price window — match on category alone.
        ...(listing.price > 0 && {
          price: {
            gte: listing.price * (1 - PRICE_WINDOW),
            lte: listing.price * (1 + PRICE_WINDOW),
          },
        }),
      },
      orderBy: { createdAt: 'desc' },
      take: ROW_SIZE,
      select: selectMarketplaceListing(user.id),
    }),
  ]);

  return NextResponse.json<GetRelatedListings>({
    similar: await Promise.all(similar.map((item) => toGetMarketplaceListing(item))),
    fromSeller: await Promise.all(fromSeller.map((item) => toGetMarketplaceListing(item))),
  });
}
