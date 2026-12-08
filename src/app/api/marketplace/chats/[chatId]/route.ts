/**
 * GET   /api/marketplace/chats/:chatId  — the thread plus its full message history.
 * PATCH /api/marketplace/chats/:chatId  — archive / unarchive the viewer's side.
 *
 * Loading a thread marks it read for the side that opened it, so the inbox badge
 * clears without a second round trip.
 */
import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { getServerUser } from '@/lib/getServerUser';
import { selectMarketplaceChat, selectMarketplaceChatMessage } from '@/lib/prisma/selectMarketplaceChat';
import { toGetMarketplaceChat, toGetMarketplaceChatMessage } from '@/lib/prisma/toGetMarketplaceChat';
import { GetMarketplaceChatThread } from '@/types/definitions';

/** Loads the thread only if the viewer is one of its two participants. */
async function findViewerChat(chatId: number, viewerId: string) {
  const chat = await prisma.marketplaceChat.findUnique({
    where: { id: chatId },
    select: selectMarketplaceChat,
  });

  if (!chat) return null;
  if (chat.buyerId !== viewerId && chat.sellerId !== viewerId) return null;
  return chat;
}
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ chatId: string }> },
) {
  const [user] = await getServerUser();

  if (!user) {
    return NextResponse.json({}, { status: 401 });
  }

  const { chatId } = await params;

  const chatIdNumber = parseInt(chatId, 10);

  if (Number.isNaN(chatIdNumber)) {
    return NextResponse.json(
      { error: 'Invalid chat.' },
      { status: 400 },
    );
  }

  const chat = await findViewerChat(chatIdNumber, user.id!);

  if (!chat) {
    return NextResponse.json(
      { error: 'Chat not found.' },
      { status: 404 },
    );
  }

  const messages = await prisma.marketplaceChatMessage.findMany({
    where: { chatId: chatIdNumber },
    orderBy: { createdAt: 'asc' },
    take: 300,
    select: selectMarketplaceChatMessage,
  });

  const isBuyer = chat.buyerId === user.id;

  await prisma.marketplaceChat.update({
    where: { id: chatIdNumber },
    data: isBuyer
      ? { buyerReadAt: new Date() }
      : { sellerReadAt: new Date() },
  });

  return NextResponse.json<GetMarketplaceChatThread>({
    // The read stamp above happens after the mapper reads the old one,
    // so report the thread as read rather than handing the client
    // a badge it just cleared.
    ...toGetMarketplaceChat(chat, user.id!),
    isUnread: false,
    messages: messages.map((message) =>
      toGetMarketplaceChatMessage(message, user.id!),
    ),
  });
}
export async function PATCH(request: Request, { params }: { params: { chatId: string } }) {
  const [user] = await getServerUser();
  if (!user) return NextResponse.json({}, { status: 401 });

  const chatId = parseInt(params.chatId, 10);
  if (Number.isNaN(chatId)) return NextResponse.json({ error: 'Invalid chat.' }, { status: 400 });

  const chat = await findViewerChat(chatId, user.id!);
  if (!chat) return NextResponse.json({ error: 'Chat not found.' }, { status: 404 });

  const body = await request.json().catch(() => ({}));
  const archived = Boolean(body?.archived);
  const isBuyer = chat.buyerId === user.id;

  const updated = await prisma.marketplaceChat.update({
    where: { id: chatId },
    data: isBuyer ? { buyerArchived: archived } : { sellerArchived: archived },
    select: selectMarketplaceChat,
  });

  return NextResponse.json(toGetMarketplaceChat(updated, user.id!));
}
