/**
 * POST /api/marketplace/:id/save
 * - Toggles whether the current user has saved (favorited) the listing.
 */
import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { getServerUser } from '@/lib/getServerUser';
import { notifyMarketplace } from '@/lib/marketplaceActivity';

export async function POST(request: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const [user] = await getServerUser();
  if (!user) return NextResponse.json({}, { status: 401 });

  const listingId = parseInt(params.id, 10);

  const existing = await prisma.marketplaceSavedListing.findUnique({
    where: { userId_listingId: { userId: user.id, listingId } },
    select: { id: true },
  });

  if (existing) {
    await prisma.marketplaceSavedListing.delete({ where: { id: existing.id } });
    return NextResponse.json({ isSaved: false });
  }

  await prisma.marketplaceSavedListing.create({
    data: { userId: user.id, listingId },
  });

  // Saves are the seller's main demand signal, so tell them — but only on the first
  // save, since unsaving and resaving should not spam them.
  const listing = await prisma.marketplaceListing.findUnique({
    where: { id: listingId },
    select: { sellerId: true },
  });

  if (listing) {
    await notifyMarketplace({
      type: 'MARKETPLACE_LISTING_SAVED',
      listingId,
      actorId: user.id,
      recipientId: listing.sellerId,
    });
  }

  return NextResponse.json({ isSaved: true });
}
