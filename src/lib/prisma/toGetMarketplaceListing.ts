/**
 * Use this function to convert the result of using the `./selectMarketplaceListing`
 * in a Prisma `marketplaceListing` find query, to the <GetMarketplaceListing> type.
 */
import { FindMarketplaceListingResult, GetMarketplaceListing } from '@/types/definitions';
import { fileNameToUrl } from '../storage/fileNameToUrl';
import { getServerUser } from '@/lib/getServerUser';

export async function toGetMarketplaceListing(
  findResult: FindMarketplaceListingResult,
  /** Kilometres from the viewer — only supplied by the distance-aware browse query. */
  distanceKm: number | null = null,
): Promise<GetMarketplaceListing> {
  const { sellerId, seller, images, attributes, savedBy, reservedForId, _count, ...rest } = findResult;

  let userId: string | undefined;
  try {
    const [user] = await getServerUser();
    userId = user?.id;
  } catch {
    // Ignore if not in request context
  }

  return {
    ...rest,
    seller: {
      id: seller.id,
      username: seller.username!,
      name: seller.name!,
      profilePhoto: fileNameToUrl(seller.profilePhoto),
    },
    images: images.map(({ fileName }) => fileNameToUrl(fileName) as string),
    attributes: attributes.map(({ key, value }) => ({ key, value })),
    isSaved: savedBy.length > 0,
    isOwner: userId === sellerId,
    viewCount: _count.views,
    savedCount: _count.savedBy,
    offerCount: _count.offers,
    // Only the buyer a RESERVED listing is being held for should be told it is theirs.
    isReservedForViewer: Boolean(userId) && reservedForId === userId,
    distanceKm,
  };
}
