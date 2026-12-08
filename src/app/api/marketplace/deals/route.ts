/**
 * GET /api/marketplace/deals?role=buying|selling
 * - The current user's purchases or sales, for the Marketplace "Deals" tab.
 */
import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { getServerUser } from '@/lib/getServerUser';
import { selectMarketplaceDeal } from '@/lib/prisma/selectMarketplaceDeal';
import { toGetMarketplaceDeal } from '@/lib/prisma/toGetMarketplaceDeal';
import { GetMarketplaceDeal } from '@/types/definitions';

export async function GET(request: Request) {
  const [user] = await getServerUser();
  if (!user) return NextResponse.json({}, { status: 401 });

  const role = new URL(request.url).searchParams.get('role') === 'selling' ? 'selling' : 'buying';

  const deals = await prisma.marketplaceDeal.findMany({
    where: role === 'selling' ? { sellerId: user.id } : { buyerId: user.id },
    orderBy: [{ createdAt: 'desc' }],
    take: 100,
    select: selectMarketplaceDeal,
  });

  return NextResponse.json<GetMarketplaceDeal[]>(deals.map((deal) => toGetMarketplaceDeal(deal, user.id)));
}
