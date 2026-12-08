/**
 * POST /api/marketplace/:id/offers
 * - A buyer proposes a price for a listing.
 *
 * JSON body: { amount: number, message?: string }
 *
 * One open offer per buyer per listing: sending a new one withdraws the buyer's
 * previous PENDING offer rather than stacking a second live negotiation on the same item.
 */
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { RateLimitAction } from '@prisma/client';
import prisma from '@/lib/prisma/prisma';
import { getServerUser } from '@/lib/getServerUser';
import { withRateLimit } from '@/lib/rate-limit/withRateLimit';
import { marketplaceOfferCreateSchema } from '@/lib/validations/marketplace';
import { selectMarketplaceOffer } from '@/lib/prisma/selectMarketplaceOffer';
import { toGetMarketplaceOffer } from '@/lib/prisma/toGetMarketplaceOffer';
import { notifyMarketplace } from '@/lib/marketplaceActivity';
import { GetMarketplaceOffer } from '@/types/definitions';

export const POST = withRateLimit(
  async (request: Request, context: unknown) => {
    const { params: paramsPromise } = context as { params: Promise<{ id: string }> };
    const params = await paramsPromise;
    const [user] = await getServerUser();
    if (!user) return NextResponse.json({}, { status: 401 });

    const listingId = parseInt(params.id, 10);
    if (Number.isNaN(listingId)) return NextResponse.json({ error: 'Invalid listing.' }, { status: 400 });

    try {
      const { amount, message } = marketplaceOfferCreateSchema.parse(await request.json());

      const listing = await prisma.marketplaceListing.findUnique({
        where: { id: listingId },
        select: { id: true, sellerId: true, status: true },
      });

      if (!listing) return NextResponse.json({ error: 'Listing not found.' }, { status: 404 });
      if (listing.sellerId === user.id) {
        return NextResponse.json({ error: 'You cannot make an offer on your own listing.' }, { status: 403 });
      }
      if (listing.status !== 'ACTIVE') {
        return NextResponse.json({ error: 'This listing is no longer accepting offers.' }, { status: 409 });
      }

      const offer = await prisma.$transaction(async (tx) => {
        await tx.marketplaceOffer.updateMany({
          where: { listingId, buyerId: user.id, status: 'PENDING' },
          data: { status: 'WITHDRAWN', respondedAt: new Date() },
        });

        return tx.marketplaceOffer.create({
          data: {
            listingId,
            buyerId: user.id,
            sellerId: listing.sellerId,
            amount,
            message,
          },
          select: selectMarketplaceOffer,
        });
      });

      await notifyMarketplace({
        type: 'MARKETPLACE_OFFER_RECEIVED',
        listingId,
        relatedId: offer.id,
        actorId: user.id,
        recipientId: listing.sellerId,
      });

      return NextResponse.json<GetMarketplaceOffer>(toGetMarketplaceOffer(offer, user.id), { status: 201 });
    } catch (error) {
      if (error instanceof z.ZodError) {
        return NextResponse.json({ error: error.issues[0].message }, { status: 422 });
      }
      console.error('[POST /api/marketplace/:id/offers]', error);
      return NextResponse.json({ error: 'Error sending offer.' }, { status: 500 });
    }
  },
  {
    action: RateLimitAction.MARKETPLACE_OFFER,
    requireUser: false,
  },
);
