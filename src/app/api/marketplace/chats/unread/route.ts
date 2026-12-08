/**
 * GET /api/marketplace/chats/unread
 * - How many threads have something new for the viewer, split by side so the inbox can
 *   badge the Buying and Selling tabs independently.
 */
import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { getServerUser } from '@/lib/getServerUser';

export interface MarketplaceUnreadCounts {
  buying: number;
  selling: number;
  total: number;
}

export async function GET() {
  const [user] = await getServerUser();
  if (!user) return NextResponse.json({}, { status: 401 });

  // "Unread" is lastMessageAt running ahead of that side's readAt, which Prisma cannot
  // express as a column-to-column comparison — so count the two cases separately:
  // never opened, or opened before the newest message.
  const [buying, selling] = await Promise.all([
    prisma.marketplaceChat.count({
      where: {
        buyerId: user.id,
        buyerArchived: false,
        messages: { some: {} },
        OR: [{ buyerReadAt: null }, { buyerReadAt: { lt: prisma.marketplaceChat.fields.lastMessageAt } }],
      },
    }),
    prisma.marketplaceChat.count({
      where: {
        sellerId: user.id,
        sellerArchived: false,
        messages: { some: {} },
        OR: [{ sellerReadAt: null }, { sellerReadAt: { lt: prisma.marketplaceChat.fields.lastMessageAt } }],
      },
    }),
  ]);

  return NextResponse.json<MarketplaceUnreadCounts>({ buying, selling, total: buying + selling });
}
