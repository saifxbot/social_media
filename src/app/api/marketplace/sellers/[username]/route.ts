/**
 * GET /api/marketplace/sellers/:username
 * - Reputation summary for a seller's Marketplace storefront: star averages, how many
 *   items they have sold, how many are live, and how long they take to reply.
 */
import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { fileNameToUrl } from '@/lib/storage/fileNameToUrl';
import { GetMarketplaceSellerProfile } from '@/types/definitions';

export async function GET(request: Request, props: { params: Promise<{ username: string }> }) {
  const params = await props.params;
  const seller = await prisma.user.findUnique({
    where: { username: params.username },
    select: { id: true, username: true, name: true, profilePhoto: true, createdAt: true },
  });

  if (!seller) return NextResponse.json({ error: 'Seller not found.' }, { status: 404 });

  const [asSeller, asBuyer, itemsSold, activeListingCount] = await Promise.all([
    prisma.marketplaceReview.aggregate({
      where: { rateeId: seller.id, role: 'AS_SELLER' },
      _avg: { stars: true },
      _count: { _all: true },
    }),
    prisma.marketplaceReview.aggregate({
      where: { rateeId: seller.id, role: 'AS_BUYER' },
      _avg: { stars: true },
      _count: { _all: true },
    }),
    prisma.marketplaceDeal.count({ where: { sellerId: seller.id, status: 'COMPLETED' } }),
    prisma.marketplaceListing.count({ where: { sellerId: seller.id, status: 'ACTIVE' } }),
  ]);

  return NextResponse.json<GetMarketplaceSellerProfile>({
    seller: {
      id: seller.id,
      username: seller.username!,
      name: seller.name!,
      profilePhoto: fileNameToUrl(seller.profilePhoto),
    },
    joinedAt: seller.createdAt,
    ratingAsSeller: asSeller._avg.stars,
    ratingCountAsSeller: asSeller._count._all,
    ratingAsBuyer: asBuyer._avg.stars,
    ratingCountAsBuyer: asBuyer._count._all,
    itemsSold,
    activeListingCount,
    responseTimeHours: await medianResponseTimeHours(seller.id),
  });
}

/**
 * Median hours between a buyer's opening message and the seller's first reply, across
 * the seller's most recent conversations. Returns null when they have never replied.
 */
async function medianResponseTimeHours(sellerId: string): Promise<number | null> {
  const conversations = await prisma.conversation.findMany({
    where: {
      OR: [{ participant1Id: sellerId }, { participant2Id: sellerId }],
    },
    orderBy: { lastMessageAt: 'desc' },
    take: 30,
    select: {
      messages: {
        orderBy: { createdAt: 'asc' },
        take: 20,
        select: { senderId: true, createdAt: true },
      },
    },
  });

  const gapsHours: number[] = [];

  for (const conversation of conversations) {
    const first = conversation.messages[0];
    // Only conversations somebody else opened say anything about response time.
    if (!first || first.senderId === sellerId) continue;

    const reply = conversation.messages.find((message) => message.senderId === sellerId);
    if (!reply) continue;

    gapsHours.push((reply.createdAt.getTime() - first.createdAt.getTime()) / (60 * 60 * 1000));
  }

  if (gapsHours.length === 0) return null;

  gapsHours.sort((a, b) => a - b);
  const middle = Math.floor(gapsHours.length / 2);
  const median = gapsHours.length % 2 === 0 ? (gapsHours[middle - 1] + gapsHours[middle]) / 2 : gapsHours[middle];

  return Math.round(median * 10) / 10;
}
