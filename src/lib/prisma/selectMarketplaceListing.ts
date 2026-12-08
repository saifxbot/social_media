export const selectMarketplaceListing = (userId: string | undefined) => ({
  id: true,
  sellerId: true,
  title: true,
  description: true,
  price: true,
  currency: true,
  category: true,
  subcategory: true,
  condition: true,
  location: true,
  latitude: true,
  longitude: true,
  status: true,
  quantity: true,
  isNegotiable: true,
  expiresAt: true,
  reservedForId: true,
  createdAt: true,
  soldAt: true,
  seller: {
    select: {
      id: true,
      username: true,
      name: true,
      profilePhoto: true,
    },
  },
  images: {
    select: {
      id: true,
      fileName: true,
      position: true,
    },
    orderBy: {
      position: 'asc' as const,
    },
  },
  /** Category-specific fields (mileage, bedrooms, …) rendered as a spec table. */
  attributes: {
    select: {
      key: true,
      value: true,
    },
  },
  /**
   * Use savedBy to store the <MarketplaceSavedListing>'s id of the user to the listing.
   * If there is a savedBy id, that means the user requesting has saved the listing.
   */
  savedBy: {
    select: {
      id: true,
    },
    where: {
      userId,
    },
  },
  /** Totals for the "N views · N saved · N offers" social proof on the listing detail page. */
  _count: {
    select: {
      views: true,
      savedBy: true,
      offers: true,
    },
  },
});
