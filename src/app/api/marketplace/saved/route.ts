/**
 * GET /api/marketplace/saved
 * - Returns the current user's saved (favorited) listings, newest-saved first.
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

  const saved = await prisma.marketplaceSavedListing.findMany({
    where: { userId: user.id, listing: { status: { not: 'DELETED' } } },
    orderBy: { createdAt: 'desc' },
    select: {
      listing: {
        select: selectMarketplaceListing(user.id),
      },
    },
  });

  const listings = await Promise.all(saved.map(({ listing }) => toGetMarketplaceListing(listing)));
  return NextResponse.json<GetMarketplaceListing[]>(listings);
}
