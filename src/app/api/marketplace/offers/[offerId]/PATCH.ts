/**
 * PATCH /api/marketplace/offers/:offerId
 * - Responds to an offer: `accept`, `decline`, `counter` or `withdraw`.
 *
 * JSON body: { action, counterAmount?, message? }
 *
 * Who may do what:
 *  - accept / decline / counter — whoever the offer is waiting on (the side that did
 *    not send it).
 *  - withdraw — whoever sent it.
 *
 * Accepting is the pivot of the whole flow: it creates the MarketplaceDeal, holds the
 * listing as RESERVED for that buyer, and expires every other open offer on it.
 */
import { NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma/prisma';
import { getServerUser } from '@/lib/getServerUser';
import { marketplaceOfferRespondSchema } from '@/lib/validations/marketplace';
import { selectMarketplaceOffer } from '@/lib/prisma/selectMarketplaceOffer';
import { toGetMarketplaceOffer } from '@/lib/prisma/toGetMarketplaceOffer';
import { notifyMarketplace } from '@/lib/marketplaceActivity';
import { GetMarketplaceOffer } from '@/types/definitions';

export async function PATCH(request: Request, props: { params: Promise<{ offerId: string }> }) {
  const params = await props.params;
  const [user] = await getServerUser();
  if (!user) return NextResponse.json({}, { status: 401 });

  const offerId = parseInt(params.offerId, 10);
  if (Number.isNaN(offerId)) return NextResponse.json({ error: 'Invalid offer.' }, { status: 400 });

  try {
    const { action, counterAmount, message } = marketplaceOfferRespondSchema.parse(await request.json());

    const offer = await prisma.marketplaceOffer.findUnique({
      where: { id: offerId },
      select: {
        id: true,
        listingId: true,
        buyerId: true,
        sellerId: true,
        amount: true,
        status: true,
        fromSellerSide: true,
        listing: { select: { status: true, price: true, currency: true } },
      },
    });

    if (!offer) return NextResponse.json({ error: 'Offer not found.' }, { status: 404 });
    if (offer.status !== 'PENDING') {
      return NextResponse.json({ error: 'This offer has already been answered.' }, { status: 409 });
    }

    // The sender is on the seller's side for a counter-offer, the buyer's otherwise.
    const senderId = offer.fromSellerSide ? offer.sellerId : offer.buyerId;
    const responderId = offer.fromSellerSide ? offer.buyerId : offer.sellerId;

    if (action === 'withdraw') {
      if (user.id !== senderId) {
        return NextResponse.json({ error: 'Only the sender can withdraw this offer.' }, { status: 403 });
      }
    } else if (user.id !== responderId) {
      return NextResponse.json({ error: 'This offer is not waiting on you.' }, { status: 403 });
    }

    if (action === 'withdraw' || action === 'decline') {
      const updated = await prisma.marketplaceOffer.update({
        where: { id: offerId },
        data: {
          status: action === 'withdraw' ? 'WITHDRAWN' : 'DECLINED',
          respondedAt: new Date(),
        },
        select: selectMarketplaceOffer,
      });

      if (action === 'decline') {
        await notifyMarketplace({
          type: 'MARKETPLACE_OFFER_DECLINED',
          listingId: offer.listingId,
          relatedId: offer.id,
          actorId: user.id,
          recipientId: senderId,
        });
      }

      return NextResponse.json<GetMarketplaceOffer>(toGetMarketplaceOffer(updated, user.id));
    }

    if (action === 'counter') {
      const counter = await prisma.$transaction(async (tx) => {
        await tx.marketplaceOffer.update({
          where: { id: offerId },
          data: { status: 'COUNTERED', respondedAt: new Date() },
        });

        return tx.marketplaceOffer.create({
          data: {
            listingId: offer.listingId,
            buyerId: offer.buyerId,
            sellerId: offer.sellerId,
            amount: counterAmount!,
            message,
            parentOfferId: offer.id,
            // The side answering is now the one proposing, so the flag flips.
            fromSellerSide: !offer.fromSellerSide,
          },
          select: selectMarketplaceOffer,
        });
      });

      await notifyMarketplace({
        type: 'MARKETPLACE_OFFER_COUNTERED',
        listingId: offer.listingId,
        relatedId: counter.id,
        actorId: user.id,
        recipientId: senderId,
      });

      return NextResponse.json<GetMarketplaceOffer>(toGetMarketplaceOffer(counter, user.id), { status: 201 });
    }

    // action === 'accept'
    if (offer.listing.status !== 'ACTIVE') {
      return NextResponse.json({ error: 'This listing is no longer available.' }, { status: 409 });
    }

    const accepted = await prisma.$transaction(async (tx) => {
      const updated = await tx.marketplaceOffer.update({
        where: { id: offerId },
        data: { status: 'ACCEPTED', respondedAt: new Date() },
        select: selectMarketplaceOffer,
      });

      // Every other live negotiation on this item is now moot.
      await tx.marketplaceOffer.updateMany({
        where: { listingId: offer.listingId, status: 'PENDING', id: { not: offerId } },
        data: { status: 'EXPIRED', respondedAt: new Date() },
      });

      // Hold the item for this buyer until the meetup happens.
      await tx.marketplaceListing.update({
        where: { id: offer.listingId },
        data: { status: 'RESERVED', reservedForId: offer.buyerId },
      });

      await tx.marketplaceDeal.create({
        data: {
          listingId: offer.listingId,
          buyerId: offer.buyerId,
          sellerId: offer.sellerId,
          agreedPrice: offer.amount,
          currency: offer.listing.currency,
          offerId: offer.id,
          status: 'RESERVED',
        },
      });

      return updated;
    });

    await notifyMarketplace({
      type: 'MARKETPLACE_OFFER_ACCEPTED',
      listingId: offer.listingId,
      relatedId: offer.id,
      actorId: user.id,
      recipientId: senderId,
    });

    return NextResponse.json<GetMarketplaceOffer>(toGetMarketplaceOffer(accepted, user.id));
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.issues[0].message }, { status: 422 });
    }
    console.error('[PATCH /api/marketplace/offers/:offerId]', error);
    return NextResponse.json({ error: 'Error responding to offer.' }, { status: 500 });
  }
}
