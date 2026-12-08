/**
 * POST /api/marketplace/deals/:dealId/review
 * - One side of a completed deal rates the other.
 *
 * JSON body: { stars: 1-5, comment?: string }
 *
 * The deal must be COMPLETED and the reviewer must be one of its two parties — that
 * requirement is the whole point of keeping a deal record for a cash sale, since it is
 * what stops strangers rating each other. The unique index on (dealId, raterId) makes
 * a second review from the same person impossible.
 */
import { NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma/prisma';
import { getServerUser } from '@/lib/getServerUser';
import { rejectIfSanctioned } from '@/lib/moderation/enforcement.service';
import { marketplaceReviewSchema } from '@/lib/validations/marketplace';
import { notifyMarketplace } from '@/lib/marketplaceActivity';

export async function POST(request: Request, props: { params: Promise<{ dealId: string }> }) {
  const params = await props.params;
  const [user] = await getServerUser();
  if (!user) return NextResponse.json({}, { status: 401 });
  const blocked = await rejectIfSanctioned(user.id);
  if (blocked) return blocked;

  const dealId = parseInt(params.dealId, 10);
  if (Number.isNaN(dealId)) return NextResponse.json({ error: 'Invalid deal.' }, { status: 400 });

  try {
    const { stars, comment } = marketplaceReviewSchema.parse(await request.json());

    if (comment && comment.trim()) {
      const { moderateContent, getModerationErrorMessage } = await import('@/lib/contentModeration');
      const moderation = await moderateContent(comment.trim());
      if (!moderation.allowed) {
        return NextResponse.json({ error: getModerationErrorMessage(moderation) }, { status: 422 });
      }
    }

    const deal = await prisma.marketplaceDeal.findUnique({
      where: { id: dealId },
      select: { id: true, listingId: true, buyerId: true, sellerId: true, status: true },
    });

    if (!deal) return NextResponse.json({ error: 'Deal not found.' }, { status: 404 });
    if (deal.status !== 'COMPLETED') {
      return NextResponse.json({ error: 'You can only review a completed deal.' }, { status: 409 });
    }

    const isBuyer = deal.buyerId === user.id;
    const isSeller = deal.sellerId === user.id;
    if (!isBuyer && !isSeller) {
      return NextResponse.json({ error: 'You were not part of this deal.' }, { status: 403 });
    }

    const alreadyReviewed = await prisma.marketplaceReview.findUnique({
      where: { dealId_raterId: { dealId, raterId: user.id } },
      select: { id: true },
    });
    if (alreadyReviewed) {
      return NextResponse.json({ error: 'You have already reviewed this deal.' }, { status: 409 });
    }

    const rateeId = isBuyer ? deal.sellerId : deal.buyerId;

    const review = await prisma.marketplaceReview.create({
      data: {
        dealId,
        raterId: user.id,
        rateeId,
        // A buyer rates how the seller behaved, and vice versa.
        role: isBuyer ? 'AS_SELLER' : 'AS_BUYER',
        stars,
        comment,
      },
      select: { id: true, stars: true, comment: true, createdAt: true, role: true },
    });

    await notifyMarketplace({
      type: 'MARKETPLACE_REVIEW_RECEIVED',
      listingId: deal.listingId,
      relatedId: review.id,
      actorId: user.id,
      recipientId: rateeId,
    });

    return NextResponse.json(review, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.issues[0].message }, { status: 422 });
    }
    console.error('[POST /api/marketplace/deals/:dealId/review]', error);
    return NextResponse.json({ error: 'Error saving review.' }, { status: 500 });
  }
}
