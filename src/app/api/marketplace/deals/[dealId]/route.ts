/**
 * PATCH /api/marketplace/deals/:dealId
 * - Cancels a RESERVED deal when the meetup falls through.
 *
 * JSON body: { action: 'cancel' }
 *
 * Either side may cancel. The listing goes back to ACTIVE so other buyers can bid
 * again, and the accepted offer is marked withdrawn so it cannot be re-accepted.
 * A COMPLETED deal is never cancellable — that record is what the reviews hang off.
 */
import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { getServerUser } from '@/lib/getServerUser';
import { selectMarketplaceDeal } from '@/lib/prisma/selectMarketplaceDeal';
import { toGetMarketplaceDeal } from '@/lib/prisma/toGetMarketplaceDeal';
import { GetMarketplaceDeal } from '@/types/definitions';

export async function PATCH(request: Request, props: { params: Promise<{ dealId: string }> }) {
  const params = await props.params;
  const [user] = await getServerUser();
  if (!user) return NextResponse.json({}, { status: 401 });

  const dealId = parseInt(params.dealId, 10);
  if (Number.isNaN(dealId)) return NextResponse.json({ error: 'Invalid deal.' }, { status: 400 });

  const { action } = await request.json();
  if (action !== 'cancel') return NextResponse.json({ error: 'Unsupported action.' }, { status: 400 });

  const deal = await prisma.marketplaceDeal.findUnique({
    where: { id: dealId },
    select: { id: true, listingId: true, buyerId: true, sellerId: true, status: true, offerId: true },
  });

  if (!deal) return NextResponse.json({ error: 'Deal not found.' }, { status: 404 });
  if (deal.buyerId !== user.id && deal.sellerId !== user.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
  }
  if (deal.status !== 'RESERVED') {
    return NextResponse.json({ error: 'Only a reserved deal can be cancelled.' }, { status: 409 });
  }

  const cancelled = await prisma.$transaction(async (tx) => {
    const updated = await tx.marketplaceDeal.update({
      where: { id: dealId },
      data: { status: 'CANCELLED', cancelledAt: new Date() },
      select: selectMarketplaceDeal,
    });

    await tx.marketplaceListing.update({
      where: { id: deal.listingId },
      data: { status: 'ACTIVE', reservedForId: null },
    });

    if (deal.offerId) {
      await tx.marketplaceOffer.update({
        where: { id: deal.offerId },
        data: { status: 'WITHDRAWN' },
      });
    }

    return updated;
  });

  return NextResponse.json<GetMarketplaceDeal>(toGetMarketplaceDeal(cancelled, user.id));
}
