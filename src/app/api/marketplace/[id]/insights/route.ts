/**
 * GET /api/marketplace/:id/insights
 * - Performance of one listing, for the seller's "how is this doing" panel.
 * Owner-only.
 */
import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { getServerUser } from '@/lib/getServerUser';
import { daysUntilExpiry } from '@/features/marketplace/listingLifecycle';

export interface ListingInsights {
  viewCount: number;
  savedCount: number;
  offerCount: number;
  pendingOfferCount: number;
  /** Highest amount anyone has offered so far, null when nobody has. */
  highestOffer: number | null;
  /** Views per day since the listing went up, rounded to one decimal. */
  viewsPerDay: number;
  daysListed: number;
  daysUntilExpiry: number | null;
  /** Views bucketed by day for the last 14 days, oldest first. */
  viewsByDay: { date: string; views: number }[];
}

const DAY_MS = 24 * 60 * 60 * 1000;
const TREND_DAYS = 14;

export async function GET(request: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const [user] = await getServerUser();
  if (!user) return NextResponse.json({}, { status: 401 });

  const listingId = parseInt(params.id, 10);
  if (Number.isNaN(listingId)) return NextResponse.json({ error: 'Invalid listing.' }, { status: 400 });

  const listing = await prisma.marketplaceListing.findUnique({
    where: { id: listingId },
    select: { sellerId: true, createdAt: true, expiresAt: true },
  });
  if (!listing) return NextResponse.json({ error: 'Listing not found.' }, { status: 404 });
  if (listing.sellerId !== user.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
  }

  const since = new Date(Date.now() - TREND_DAYS * DAY_MS);

  const [viewCount, savedCount, offerCount, pendingOfferCount, topOffer, recentViews] = await Promise.all([
    prisma.marketplaceListingView.count({ where: { listingId } }),
    prisma.marketplaceSavedListing.count({ where: { listingId } }),
    prisma.marketplaceOffer.count({ where: { listingId } }),
    prisma.marketplaceOffer.count({ where: { listingId, status: 'PENDING' } }),
    prisma.marketplaceOffer.aggregate({ where: { listingId }, _max: { amount: true } }),
    prisma.marketplaceListingView.findMany({
      where: { listingId, createdAt: { gte: since } },
      select: { createdAt: true },
    }),
  ]);

  // Seed every day in the window so the chart has no gaps.
  const buckets = new Map<string, number>();
  for (let i = TREND_DAYS - 1; i >= 0; i -= 1) {
    buckets.set(new Date(Date.now() - i * DAY_MS).toISOString().slice(0, 10), 0);
  }
  for (const view of recentViews) {
    const key = view.createdAt.toISOString().slice(0, 10);
    if (buckets.has(key)) buckets.set(key, (buckets.get(key) ?? 0) + 1);
  }

  const daysListed = Math.max(Math.ceil((Date.now() - listing.createdAt.getTime()) / DAY_MS), 1);

  return NextResponse.json<ListingInsights>({
    viewCount,
    savedCount,
    offerCount,
    pendingOfferCount,
    highestOffer: topOffer._max.amount,
    viewsPerDay: Math.round((viewCount / daysListed) * 10) / 10,
    daysListed,
    daysUntilExpiry: daysUntilExpiry(listing.expiresAt),
    viewsByDay: [...buckets.entries()].map(([date, views]) => ({ date, views })),
  });
}
