/**
 * GET /api/marketplace/sellers/:username/listings?status=active|sold
 * - The listings shown on a seller's Marketplace storefront.
 * Drafts are never included — those belong to the owner's "My Listings" tab.
 */
import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { getServerUser } from '@/lib/getServerUser';
import { selectMarketplaceListing } from '@/lib/prisma/selectMarketplaceListing';
import { toGetMarketplaceListing } from '@/lib/prisma/toGetMarketplaceListing';
import { GetMarketplaceListing } from '@/types/definitions';

export async function GET(request: Request, props: { params: Promise<{ username: string }> }) {
  const params = await props.params;
  const [user] = await getServerUser();

  const seller = await prisma.user.findUnique({
    where: { username: params.username },
    select: { id: true },
  });
  if (!seller) return NextResponse.json({ error: 'Seller not found.' }, { status: 404 });

  const wantsSold = new URL(request.url).searchParams.get('status') === 'sold';

  const listings = await prisma.marketplaceListing.findMany({
    where: {
      sellerId: seller.id,
      status: wantsSold ? 'SOLD' : { in: ['ACTIVE', 'RESERVED'] },
    },
    orderBy: { createdAt: 'desc' },
    take: 48,
    select: selectMarketplaceListing(user?.id),
  });

  return NextResponse.json<GetMarketplaceListing[]>(
    await Promise.all(listings.map((listing) => toGetMarketplaceListing(listing))),
  );
}
