/**
 * GET /api/marketplace/:id/interested
 * - The candidate buyers the seller picks from when closing a sale.
 *
 * Ranked by how strong the signal is: someone whose offer was accepted first, then
 * anyone who made an offer, then anyone who only saved the listing.
 * Seller-only.
 */
import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { getServerUser } from '@/lib/getServerUser';
import { fileNameToUrl } from '@/lib/storage/fileNameToUrl';
import { UserSummaryAfterSetUp } from '@/types/definitions';

export interface InterestedBuyer {
  user: UserSummaryAfterSetUp;
  /** Highest amount this person offered, null when they only saved the listing. */
  offerAmount: number | null;
  /** True when their offer was accepted and the item is being held for them. */
  isReserved: boolean;
}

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
  if (listing.sellerId !== user.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
  }

  const [offers, savers] = await Promise.all([
    prisma.marketplaceOffer.findMany({
      where: { listingId },
      orderBy: { amount: 'desc' },
      select: {
        amount: true,
        status: true,
        buyer: { select: { id: true, username: true, name: true, profilePhoto: true } },
      },
    }),
    prisma.marketplaceSavedListing.findMany({
      where: { listingId },
      select: { user: { select: { id: true, username: true, name: true, profilePhoto: true } } },
    }),
  ]);

  const byUserId = new Map<string, InterestedBuyer>();

  const toSummary = (u: { id: string; username: string | null; name: string | null; profilePhoto: string | null }) => ({
    id: u.id,
    username: u.username!,
    name: u.name!,
    profilePhoto: fileNameToUrl(u.profilePhoto),
  });

  // Offers are already sorted highest-first, so the first entry per user is their best.
  for (const offer of offers) {
    const existing = byUserId.get(offer.buyer.id);
    if (existing) {
      existing.isReserved = existing.isReserved || offer.status === 'ACCEPTED';
      continue;
    }
    byUserId.set(offer.buyer.id, {
      user: toSummary(offer.buyer),
      offerAmount: offer.amount,
      isReserved: offer.status === 'ACCEPTED',
    });
  }

  for (const saver of savers) {
    if (byUserId.has(saver.user.id)) continue;
    byUserId.set(saver.user.id, { user: toSummary(saver.user), offerAmount: null, isReserved: false });
  }

  const ranked = [...byUserId.values()].sort((a, b) => {
    if (a.isReserved !== b.isReserved) return a.isReserved ? -1 : 1;
    return (b.offerAmount ?? -1) - (a.offerAmount ?? -1);
  });

  return NextResponse.json<InterestedBuyer[]>(ranked);
}
