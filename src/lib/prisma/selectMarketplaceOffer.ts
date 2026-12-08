const userSummary = {
  select: {
    id: true,
    username: true,
    name: true,
    profilePhoto: true,
  },
} as const;

export const selectMarketplaceOffer = {
  id: true,
  listingId: true,
  amount: true,
  message: true,
  status: true,
  fromSellerSide: true,
  parentOfferId: true,
  createdAt: true,
  respondedAt: true,
  buyer: userSummary,
  seller: userSummary,
  counterOffer: {
    select: {
      id: true,
      amount: true,
      status: true,
      createdAt: true,
    },
  },
  listing: {
    select: {
      id: true,
      title: true,
      price: true,
      currency: true,
      status: true,
      images: {
        select: { fileName: true },
        orderBy: { position: 'asc' as const },
        take: 1,
      },
    },
  },
} as const;
