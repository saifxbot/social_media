/**
 * POST /api/marketplace/:id/renew
 * - Pushes an expiring or expired listing back to the front of browse with a fresh
 *   expiry window. Owner-only.
 *
 * A SOLD listing is relisted through here too, which is what the "Relist" button on a
 * sold item does.
 */
import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { getServerUser } from '@/lib/getServerUser';
import { selectMarketplaceListing } from '@/lib/prisma/selectMarketplaceListing';
import { toGetMarketplaceListing } from '@/lib/prisma/toGetMarketplaceListing';
import { listingExpiryFrom } from '@/features/marketplace/listingLifecycle';
import { verifyAccessToListing } from '../verifyAccessToListing';
import { GetMarketplaceListing } from '@/types/definitions';

export async function POST(request: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const [user] = await getServerUser();
  if (!user) return NextResponse.json({}, { status: 401 });

  const listingId = parseInt(params.id, 10);
  if (Number.isNaN(listingId)) return NextResponse.json({ error: 'Invalid listing.' }, { status: 400 });

  if (!(await verifyAccessToListing(listingId))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
  }

  const listing = await prisma.marketplaceListing.findUnique({
    where: { id: listingId },
    select: { status: true, quantity: true },
  });
  if (!listing) return NextResponse.json({ error: 'Listing not found.' }, { status: 404 });

  if (listing.status === 'RESERVED') {
    return NextResponse.json({ error: 'Cancel the reservation before relisting.' }, { status: 409 });
  }
  if (listing.status === 'DELETED') {
    return NextResponse.json({ error: 'This listing was deleted.' }, { status: 409 });
  }

  const renewed = await prisma.marketplaceListing.update({
    where: { id: listingId },
    data: {
      status: 'ACTIVE',
      expiresAt: listingExpiryFrom(),
      soldAt: null,
      reservedForId: null,
      // Relisting something sold out puts one unit back on sale.
      ...(listing.quantity === 0 && { quantity: 1 }),
    },
    select: selectMarketplaceListing(user.id),
  });

  return NextResponse.json<GetMarketplaceListing>(await toGetMarketplaceListing(renewed));
}
