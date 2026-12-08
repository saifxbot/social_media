/**
 * The Marketplace listing-expiry sweep.
 *
 * Two jobs, both idempotent so it is safe to run on any schedule:
 *  1. Warn sellers whose ACTIVE listing is inside the expiry window.
 *  2. Flip anything already past `expiresAt` to EXPIRED so it drops out of browse.
 *
 * Reserved and sold listings are left alone — a deal in progress must not vanish from
 * under the two people arranging a meetup.
 */
import prisma from '@/lib/prisma/prisma';
import { LISTING_EXPIRY_WARNING_DAYS } from '@/features/marketplace/listingLifecycle';

export interface SweepResult {
  warned: number;
  expired: number;
}

export async function sweepExpiredListings(): Promise<SweepResult> {
  const now = new Date();
  const warningCutoff = new Date(now.getTime() + LISTING_EXPIRY_WARNING_DAYS * 24 * 60 * 60 * 1000);

  const expiringSoon = await prisma.marketplaceListing.findMany({
    where: {
      status: 'ACTIVE',
      expiresAt: { gt: now, lte: warningCutoff },
    },
    select: { id: true, sellerId: true },
  });

  let warned = 0;
  for (const listing of expiringSoon) {
    // One warning per listing per window — a repeat run must not re-notify.
    const alreadyWarned = await prisma.activity.findFirst({
      where: {
        type: 'MARKETPLACE_LISTING_EXPIRING',
        sourceId: listing.id,
        targetUserId: listing.sellerId,
        createdAt: { gte: new Date(now.getTime() - LISTING_EXPIRY_WARNING_DAYS * 24 * 60 * 60 * 1000) },
      },
      select: { id: true },
    });
    if (alreadyWarned) continue;

    // The seller is both actor and recipient here, and `notifyMarketplace` deliberately
    // skips self-notifications, so this row is written directly.
    await prisma.activity.create({
      data: {
        type: 'MARKETPLACE_LISTING_EXPIRING',
        sourceId: listing.id,
        sourceUserId: listing.sellerId,
        targetUserId: listing.sellerId,
      },
    });
    warned += 1;
  }

  const { count: expired } = await prisma.marketplaceListing.updateMany({
    where: {
      status: 'ACTIVE',
      expiresAt: { lte: now },
    },
    data: { status: 'EXPIRED' },
  });

  return { warned, expired };
}

/** Kept for symmetry with the sweep — silences offers on listings that just expired. */
export async function expireOffersOnDeadListings(): Promise<number> {
  const { count } = await prisma.marketplaceOffer.updateMany({
    where: {
      status: 'PENDING',
      listing: { status: { in: ['EXPIRED', 'DELETED'] } },
    },
    data: { status: 'EXPIRED', respondedAt: new Date() },
  });

  return count;
}
