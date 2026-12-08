/**
 * GET /api/marketplace/my-listings
 * - Returns the current user's own listings (any status), newest first.
 */
import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { getServerUser } from '@/lib/getServerUser';
import { selectMarketplaceListing } from '@/lib/prisma/selectMarketplaceListing';
import { toGetMarketplaceListing } from '@/lib/prisma/toGetMarketplaceListing';
import { GetMarketplaceListing } from '@/types/definitions';

export async function GET() {
  const [user] = await getServerUser();
  if (!user) return NextResponse.json({}, { status: 401 });

  const res = await prisma.marketplaceListing.findMany({
    where: { sellerId: user.id, status: { not: 'DELETED' } },
    orderBy: { createdAt: 'desc' },
    select: selectMarketplaceListing(user.id),
  });

  const listings = await Promise.all(res.map(toGetMarketplaceListing));
  return NextResponse.json<GetMarketplaceListing[]>(listings);
}
