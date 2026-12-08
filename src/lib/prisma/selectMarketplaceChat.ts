import 'server-only';

/**
 * The shape every Marketplace chat endpoint selects, so the inbox list and the thread
 * detail can share one mapper (`./toGetMarketplaceChat`).
 *
 * `messages` is the *last* message only — the inbox row needs a preview and nothing
 * more. The thread endpoint loads the full history separately rather than widening
 * this, because it pages and this does not.
 */
export const selectMarketplaceChat = {
  id: true,
  listingId: true,
  buyerId: true,
  sellerId: true,
  lastMessageAt: true,
  buyerArchived: true,
  sellerArchived: true,
  buyerReadAt: true,
  sellerReadAt: true,
  createdAt: true,
  buyer: {
    select: { id: true, username: true, name: true, profilePhoto: true },
  },
  seller: {
    select: { id: true, username: true, name: true, profilePhoto: true },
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
  messages: {
    select: { id: true, body: true, senderId: true, createdAt: true },
    orderBy: { createdAt: 'desc' as const },
    take: 1,
  },
} as const;

export const selectMarketplaceChatMessage = {
  id: true,
  body: true,
  senderId: true,
  createdAt: true,
} as const;
