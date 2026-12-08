/**
 * POST /api/marketplace/:id/sold
 * - The seller closes the sale, naming the buyer they handed the item to.
 *
 * JSON body: { buyerId: string, agreedPrice?: number, meetupNote?: string }
 *
 * Payment is cash at the meetup — the app never moves money. What this endpoint
 * records is that the two actually transacted, which is what lets them review
 * each other afterwards.
 *
 * Reuses the RESERVED deal when the sale came from an accepted offer, and creates one
 * on the spot when the seller sold without any offer.
 */
import { NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma/prisma';
import { getServerUser } from '@/lib/getServerUser';
import { marketplaceCompleteSaleSchema } from '@/lib/validations/marketplace';
import { selectMarketplaceDeal } from '@/lib/prisma/selectMarketplaceDeal';
import { toGetMarketplaceDeal } from '@/lib/prisma/toGetMarketplaceDeal';
import { notifyMarketplace } from '@/lib/marketplaceActivity';
import { GetMarketplaceDeal } from '@/types/definitions';

export async function POST(request: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const [user] = await getServerUser();
  if (!user) return NextResponse.json({}, { status: 401 });

  const listingId = parseInt(params.id, 10);
  if (Number.isNaN(listingId)) return NextResponse.json({ error: 'Invalid listing.' }, { status: 400 });

  try {
    const { buyerId, agreedPrice, meetupNote } = marketplaceCompleteSaleSchema.parse(await request.json());

    const listing = await prisma.marketplaceListing.findUnique({
      where: { id: listingId },
      select: { id: true, sellerId: true, status: true, price: true, currency: true, quantity: true },
    });

    if (!listing) return NextResponse.json({ error: 'Listing not found.' }, { status: 404 });
    if (listing.sellerId !== user.id) {
      return NextResponse.json({ error: 'Only the seller can close this sale.' }, { status: 403 });
    }
    if (listing.status === 'SOLD') {
      return NextResponse.json({ error: 'This listing is already sold.' }, { status: 409 });
    }
    if (buyerId === user.id) {
      return NextResponse.json({ error: 'You cannot sell to yourself.' }, { status: 400 });
    }

    const buyer = await prisma.user.findUnique({ where: { id: buyerId }, select: { id: true } });
    if (!buyer) return NextResponse.json({ error: 'Buyer not found.' }, { status: 404 });

    const deal = await prisma.$transaction(async (tx) => {
      const existingDeal = await tx.marketplaceDeal.findFirst({
        where: { listingId, buyerId, status: 'RESERVED' },
        select: { id: true, agreedPrice: true },
      });

      const price = agreedPrice ?? existingDeal?.agreedPrice ?? listing.price;

      const completed = existingDeal
        ? await tx.marketplaceDeal.update({
            where: { id: existingDeal.id },
            data: {
              status: 'COMPLETED',
              agreedPrice: price,
              meetupNote,
              completedAt: new Date(),
            },
            select: selectMarketplaceDeal,
          })
        : await tx.marketplaceDeal.create({
            data: {
              listingId,
              buyerId,
              sellerId: user.id,
              agreedPrice: price,
              currency: listing.currency,
              meetupNote,
              status: 'COMPLETED',
              completedAt: new Date(),
            },
            select: selectMarketplaceDeal,
          });

      // Multi-unit listings stay up until the last one goes.
      const remaining = Math.max(listing.quantity - 1, 0);

      await tx.marketplaceListing.update({
        where: { id: listingId },
        data: {
          quantity: remaining,
          status: remaining === 0 ? 'SOLD' : 'ACTIVE',
          soldAt: remaining === 0 ? new Date() : null,
          reservedForId: null,
        },
      });

      // Nobody can still be negotiating for something that is gone.
      if (remaining === 0) {
        await tx.marketplaceOffer.updateMany({
          where: { listingId, status: 'PENDING' },
          data: { status: 'EXPIRED', respondedAt: new Date() },
        });
      }

      return completed;
    });

    await notifyMarketplace({
      type: 'MARKETPLACE_ITEM_SOLD',
      listingId,
      relatedId: deal.id,
      actorId: user.id,
      recipientId: buyerId,
    });

    return NextResponse.json<GetMarketplaceDeal>(toGetMarketplaceDeal(deal, user.id));
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.issues[0].message }, { status: 422 });
    }
    console.error('[POST /api/marketplace/:id/sold]', error);
    return NextResponse.json({ error: 'Error closing the sale.' }, { status: 500 });
  }
}
