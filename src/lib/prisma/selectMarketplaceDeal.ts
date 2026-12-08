const userSummary = {
  select: {
    id: true,
    username: true,
    name: true,
    profilePhoto: true,
  },
} as const;

export const selectMarketplaceDeal = {
  id: true,
  agreedPrice: true,
  currency: true,
  paymentMethod: true,
  status: true,
  meetupNote: true,
  createdAt: true,
  completedAt: true,
  buyerId: true,
  sellerId: true,
  buyer: userSummary,
  seller: userSummary,
  listing: {
    select: {
      id: true,
      title: true,
      price: true,
      currency: true,
      images: {
        select: { fileName: true },
        orderBy: { position: 'asc' as const },
        take: 1,
      },
    },
  },
  reviews: {
    select: {
      raterId: true,
      stars: true,
      comment: true,
    },
  },
} as const;
