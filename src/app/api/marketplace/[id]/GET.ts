/**
 * GET /api/marketplace/:id
 * - Returns the data of a specific marketplace listing.
 */

import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { getServerUser } from '@/lib/getServerUser';
import { selectMarketplaceListing } from '@/lib/prisma/selectMarketplaceListing';
import { toGetMarketplaceListing } from '@/lib/prisma/toGetMarketplaceListing';
import { GetMarketplaceListing } from '@/types/definitions';

export async function GET(request: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const [user] = await getServerUser();
  if (!user) return NextResponse.json({}, { status: 401 });

  const listingId = parseInt(params.id, 10);

  const res = await prisma.marketplaceListing.findUnique({
    where: { id: listingId },
    select: selectMarketplaceListing(user.id),
  });

  if (!res) return NextResponse.json(null, { status: 404 });

  // Deleted listings and unpublished drafts only exist for their seller.
  if ((res.status === 'DELETED' || res.status === 'DRAFT') && res.sellerId !== user.id) {
    return NextResponse.json(null, { status: 404 });
  }

  return NextResponse.json<GetMarketplaceListing>(await toGetMarketplaceListing(res));
}
