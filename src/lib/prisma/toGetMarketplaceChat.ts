import 'server-only';

/**
 * Converts the result of selecting `./selectMarketplaceChat` into the
 * <GetMarketplaceChat> the inbox renders.
 *
 * Everything side-dependent is resolved here rather than in the client: who "the other
 * user" is, whether the thread is unread, whether it is archived. The UI then never has
 * to know it is looking at the buyer or the seller column.
 */
import { Prisma } from '@prisma/client';
import { GetMarketplaceChat, GetMarketplaceChatMessage } from '@/types/definitions';
import { fileNameToUrl } from '../storage/fileNameToUrl';
import { selectMarketplaceChat, selectMarketplaceChatMessage } from './selectMarketplaceChat';

type FindChatResult = Prisma.MarketplaceChatGetPayload<{ select: typeof selectMarketplaceChat }>;
type FindChatMessageResult = Prisma.MarketplaceChatMessageGetPayload<{
  select: typeof selectMarketplaceChatMessage;
}>;

export function toGetMarketplaceChat(chat: FindChatResult, viewerId: string): GetMarketplaceChat {
  const isBuyer = chat.buyerId === viewerId;
  const other = isBuyer ? chat.seller : chat.buyer;
  const readAt = isBuyer ? chat.buyerReadAt : chat.sellerReadAt;
  const [last] = chat.messages;

  return {
    id: chat.id,
    viewerRole: isBuyer ? 'BUYER' : 'SELLER',
    otherUser: {
      id: other.id,
      username: other.username!,
      name: other.name!,
      profilePhoto: fileNameToUrl(other.profilePhoto),
    },
    listing: {
      id: chat.listing.id,
      title: chat.listing.title,
      price: chat.listing.price,
      currency: chat.listing.currency,
      image: fileNameToUrl(chat.listing.images[0]?.fileName ?? null),
      status: chat.listing.status,
    },
    lastMessage: last
      ? {
          body: last.body,
          createdAt: last.createdAt,
          fromViewer: last.senderId === viewerId,
        }
      : null,
    lastMessageAt: chat.lastMessageAt,
    // A thread the viewer sent the last message in is never unread, which the timestamp
    // comparison already gives us: sending stamps the reader's own readAt too.
    isUnread: !readAt || chat.lastMessageAt > readAt,
    isArchived: isBuyer ? chat.buyerArchived : chat.sellerArchived,
    createdAt: chat.createdAt,
  };
}

export function toGetMarketplaceChatMessage(
  message: FindChatMessageResult,
  viewerId: string,
): GetMarketplaceChatMessage {
  return {
    id: message.id,
    body: message.body,
    createdAt: message.createdAt,
    senderId: message.senderId,
    fromViewer: message.senderId === viewerId,
  };
}
