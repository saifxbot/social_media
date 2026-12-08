/**
 * Converts a Prisma result selected with `./selectMarketplaceDeal` into the
 * <GetMarketplaceDeal> response type.
 */
import { Prisma } from '@prisma/client';
import { GetMarketplaceDeal } from '@/types/definitions';
import { fileNameToUrl } from '../storage/fileNameToUrl';
import { selectMarketplaceDeal } from './selectMarketplaceDeal';

type FindDealResult = Prisma.MarketplaceDealGetPayload<{ select: typeof selectMarketplaceDeal }>;

export function toGetMarketplaceDeal(deal: FindDealResult, viewerId: string): GetMarketplaceDeal {
  const { buyerId, sellerId, buyer, seller, listing, reviews, ...rest } = deal;

  const viewerReview = reviews.find((review) => review.raterId === viewerId) ?? null;

  return {
    ...rest,
    buyer: {
      id: buyer.id,
      username: buyer.username!,
      name: buyer.name!,
      profilePhoto: fileNameToUrl(buyer.profilePhoto),
    },
    seller: {
      id: seller.id,
      username: seller.username!,
      name: seller.name!,
      profilePhoto: fileNameToUrl(seller.profilePhoto),
    },
    listing: {
      id: listing.id,
      title: listing.title,
      price: listing.price,
      currency: listing.currency,
      image: listing.images[0] ? (fileNameToUrl(listing.images[0].fileName) as string) : null,
    },
    viewerRole: viewerId === sellerId ? 'SELLER' : 'BUYER',
    // Reviews are only unlocked by a deal that actually concluded, and only once.
    canReview: rest.status === 'COMPLETED' && viewerReview === null,
    viewerReview: viewerReview ? { stars: viewerReview.stars, comment: viewerReview.comment } : null,
  };
}
