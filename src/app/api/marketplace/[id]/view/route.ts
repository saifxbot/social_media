/**
 * POST /api/marketplace/:id/view
 * - Records that the current user opened the listing, for the "N views" social proof.
 * - Unique on (listingId, userId), so repeat visits by the same person are not double counted.
 * - The seller viewing their own listing is ignored.
 */
import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { getServerUser } from '@/lib/getServerUser';

export async function POST(request: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const [user] = await getServerUser();
  if (!user) return NextResponse.json({}, { status: 401 });

  const listingId = parseInt(params.id, 10);
  if (Number.isNaN(listingId)) return NextResponse.json({ error: 'Invalid listing id.' }, { status: 400 });

  const listing = await prisma.marketplaceListing.findUnique({
    where: { id: listingId },
    select: { sellerId: true, status: true },
  });

  if (!listing || listing.status === 'DELETED') return NextResponse.json(null, { status: 404 });

  if (listing.sellerId !== user.id) {
    await prisma.marketplaceListingView.upsert({
      where: { listingId_userId: { listingId, userId: user.id } },
      create: { listingId, userId: user.id },
      update: {},
    });
  }

  const viewCount = await prisma.marketplaceListingView.count({ where: { listingId } });
  return NextResponse.json({ viewCount });
}
