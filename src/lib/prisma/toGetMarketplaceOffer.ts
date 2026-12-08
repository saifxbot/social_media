/**
 * Converts a Prisma result selected with `./selectMarketplaceOffer` into the
 * <GetMarketplaceOffer> response type.
 */
import { Prisma } from '@prisma/client';
import { GetMarketplaceOffer } from '@/types/definitions';
import { fileNameToUrl } from '../storage/fileNameToUrl';
import { selectMarketplaceOffer } from './selectMarketplaceOffer';

type FindOfferResult = Prisma.MarketplaceOfferGetPayload<{ select: typeof selectMarketplaceOffer }>;

export function toGetMarketplaceOffer(offer: FindOfferResult, viewerId: string | undefined): GetMarketplaceOffer {
  const { buyer, seller, listing, counterOffer, ...rest } = offer;

  // A pending offer is waiting on whoever did not send it.
  const isAwaitingViewer =
    rest.status === 'PENDING' && (offer.fromSellerSide ? viewerId === buyer.id : viewerId === seller.id);

  return {
    ...rest,
    currency: listing.currency,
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
    counterOffer: counterOffer
      ? {
          id: counterOffer.id,
          amount: counterOffer.amount,
          status: counterOffer.status,
          createdAt: counterOffer.createdAt,
        }
      : null,
    isAwaitingViewer,
    listing: {
      id: listing.id,
      title: listing.title,
      price: listing.price,
      currency: listing.currency,
      image: listing.images[0] ? (fileNameToUrl(listing.images[0].fileName) as string) : null,
      status: listing.status,
    },
  };
}
