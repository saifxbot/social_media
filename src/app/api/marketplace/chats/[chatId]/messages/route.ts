/**
 * GET  /api/marketplace/chats/:chatId/messages?after=<id>
 * - Messages in the thread. `after` returns only what arrived since that id, which is
 *   what the open chat pane polls with.
 *
 * POST /api/marketplace/chats/:chatId/messages
 * - Sends a message. JSON body: { body: string }
 */
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { RateLimitAction } from '@prisma/client';
import prisma from '@/lib/prisma/prisma';
import { getServerUser } from '@/lib/getServerUser';
import { rejectIfSanctioned } from '@/lib/moderation/enforcement.service';
import { withRateLimit } from '@/lib/rate-limit/withRateLimit';
import { marketplaceChatMessageSchema } from '@/lib/validations/marketplace';
import { selectMarketplaceChatMessage } from '@/lib/prisma/selectMarketplaceChat';
import { toGetMarketplaceChatMessage } from '@/lib/prisma/toGetMarketplaceChat';
import { notifyMarketplaceMessage } from '@/lib/marketplaceActivity';
import { GetMarketplaceChatMessage } from '@/types/definitions';

async function findParticipantChat(chatId: number, viewerId: string) {
  const chat = await prisma.marketplaceChat.findUnique({
    where: { id: chatId },
    select: { id: true, listingId: true, buyerId: true, sellerId: true },
  });

  if (!chat) return null;
  if (chat.buyerId !== viewerId && chat.sellerId !== viewerId) return null;
  return chat;
}

export async function GET(request: Request, { params }: { params: { chatId: string } }) {
  const [user] = await getServerUser();
  if (!user) return NextResponse.json({}, { status: 401 });

  const chatId = parseInt(params.chatId, 10);
  if (Number.isNaN(chatId)) return NextResponse.json({ error: 'Invalid chat.' }, { status: 400 });

  const chat = await findParticipantChat(chatId, user.id!);
  if (!chat) return NextResponse.json({ error: 'Chat not found.' }, { status: 404 });

  const afterRaw = new URL(request.url).searchParams.get('after');
  const after = afterRaw ? parseInt(afterRaw, 10) : NaN;

  const messages = await prisma.marketplaceChatMessage.findMany({
    where: { chatId, ...(Number.isNaN(after) ? {} : { id: { gt: after } }) },
    orderBy: { createdAt: 'asc' },
    take: 300,
    select: selectMarketplaceChatMessage,
  });

  return NextResponse.json<GetMarketplaceChatMessage[]>(
    messages.map((message) => toGetMarketplaceChatMessage(message, user.id!)),
  );
}

export const POST = withRateLimit(
  async (request: Request, context: unknown) => {
    const { params } = context as { params: { chatId: string } };
    const [user] = await getServerUser();
    if (!user) return NextResponse.json({}, { status: 401 });
    const blocked = await rejectIfSanctioned(user.id);
    if (blocked) return blocked;

    const chatId = parseInt(params.chatId, 10);
    if (Number.isNaN(chatId)) return NextResponse.json({ error: 'Invalid chat.' }, { status: 400 });

    try {
      const { body } = marketplaceChatMessageSchema.parse(await request.json());

      const { moderateContent, getModerationErrorMessage } = await import('@/lib/contentModeration');
      const moderation = await moderateContent(body);
      if (!moderation.allowed) {
        return NextResponse.json({ error: getModerationErrorMessage(moderation) }, { status: 422 });
      }

      const chat = await findParticipantChat(chatId, user.id!);
      if (!chat) return NextResponse.json({ error: 'Chat not found.' }, { status: 404 });

      const isBuyer = chat.buyerId === user.id;
      const now = new Date();

      const message = await prisma.$transaction(async (tx) => {
        const created = await tx.marketplaceChatMessage.create({
          data: { chatId, senderId: user.id!, body },
          select: selectMarketplaceChatMessage,
        });

        // Sending both bumps the thread and marks it read for the sender — their own
        // message must never come back as an unread badge. A message also pulls the
        // thread out of the *recipient's* archive, the way a reply revives a chat.
        await tx.marketplaceChat.update({
          where: { id: chatId },
          data: isBuyer
            ? { lastMessageAt: now, buyerReadAt: now, sellerArchived: false }
            : { lastMessageAt: now, sellerReadAt: now, buyerArchived: false },
        });

        return created;
      });

      await notifyMarketplaceMessage({
        listingId: chat.listingId,
        chatId,
        actorId: user.id!,
        recipientId: isBuyer ? chat.sellerId : chat.buyerId,
      });

      return NextResponse.json<GetMarketplaceChatMessage>(toGetMarketplaceChatMessage(message, user.id!), {
        status: 201,
      });
    } catch (error) {
      if (error instanceof z.ZodError) {
        return NextResponse.json({ error: error.issues[0].message }, { status: 422 });
      }
      console.error('[POST /api/marketplace/chats/:chatId/messages]', error);
      return NextResponse.json({ error: 'Error sending the message.' }, { status: 500 });
    }
  },
  { action: RateLimitAction.MARKETPLACE_MESSAGE, requireUser: false },
);
