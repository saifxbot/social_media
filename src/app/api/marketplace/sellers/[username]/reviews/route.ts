/**
 * GET /api/marketplace/sellers/:username/reviews?role=AS_SELLER|AS_BUYER
 * - The written reviews behind a seller's star average.
 */
import { NextResponse } from 'next/server';
import { MarketplaceReviewRole } from '@prisma/client';
import prisma from '@/lib/prisma/prisma';
import { fileNameToUrl } from '@/lib/storage/fileNameToUrl';
import { GetMarketplaceReview } from '@/types/definitions';

export async function GET(request: Request, props: { params: Promise<{ username: string }> }) {
  const params = await props.params;
  const seller = await prisma.user.findUnique({
    where: { username: params.username },
    select: { id: true },
  });
  if (!seller) return NextResponse.json({ error: 'Seller not found.' }, { status: 404 });

  const rawRole = new URL(request.url).searchParams.get('role');
  const role: MarketplaceReviewRole = rawRole === 'AS_BUYER' ? 'AS_BUYER' : 'AS_SELLER';

  const reviews = await prisma.marketplaceReview.findMany({
    where: { rateeId: seller.id, role },
    orderBy: { createdAt: 'desc' },
    take: 50,
    select: {
      id: true,
      stars: true,
      comment: true,
      role: true,
      createdAt: true,
      rater: { select: { id: true, username: true, name: true, profilePhoto: true } },
      deal: { select: { listing: { select: { id: true, title: true } } } },
    },
  });

  return NextResponse.json<GetMarketplaceReview[]>(
    reviews.map((review) => ({
      id: review.id,
      stars: review.stars,
      comment: review.comment,
      role: review.role,
      createdAt: review.createdAt,
      rater: {
        id: review.rater.id,
        username: review.rater.username!,
        name: review.rater.name!,
        profilePhoto: fileNameToUrl(review.rater.profilePhoto),
      },
      listing: review.deal.listing ? { id: review.deal.listing.id, title: review.deal.listing.title } : null,
    })),
  );
}
