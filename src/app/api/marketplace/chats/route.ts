/**
 * GET  /api/marketplace/chats?role=buying|selling&archived=true
 * - The viewer's Marketplace threads for one side of the marketplace.
 *
 * POST /api/marketplace/chats
 * - With `body`: creates the thread (if needed) and the first message.
 * - Without `body`: returns the existing thread, or 404 if none — opening Message Seller
 *   must not persist an empty conversation.
 *
 * JSON body: { listingId: number, body?: string }
 */
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { RateLimitAction } from '@prisma/client';
import prisma from '@/lib/prisma/prisma';
import { getServerUser } from '@/lib/getServerUser';
import { withRateLimit } from '@/lib/rate-limit/withRateLimit';
import { marketplaceChatCreateSchema } from '@/lib/validations/marketplace';
import { selectMarketplaceChat } from '@/lib/prisma/selectMarketplaceChat';
import { notifyMarketplaceMessage } from '@/lib/marketplaceActivity';
import { toGetMarketplaceChat } from '@/lib/prisma/toGetMarketplaceChat';
import { GetMarketplaceChat } from '@/types/definitions';

export async function GET(request: Request) {
  const [user] = await getServerUser();
  if (!user) return NextResponse.json({}, { status: 401 });

  const { searchParams } = new URL(request.url);
  const role = searchParams.get('role') === 'selling' ? 'selling' : 'buying';
  const archived = searchParams.get('archived') === 'true';

  const chats = await prisma.marketplaceChat.findMany({
    where:
      role === 'buying'
        ? { buyerId: user.id, buyerArchived: archived, messages: { some: {} } }
        : { sellerId: user.id, sellerArchived: archived, messages: { some: {} } },
    orderBy: { lastMessageAt: 'desc' },
    take: 100,
    select: selectMarketplaceChat,
  });

  return NextResponse.json<GetMarketplaceChat[]>(chats.map((chat) => toGetMarketplaceChat(chat, user.id!)));
}

export const POST = withRateLimit(
  async (request: Request) => {
    const [user] = await getServerUser();
    if (!user) return NextResponse.json({}, { status: 401 });

    try {
      const { listingId, body } = marketplaceChatCreateSchema.parse(await request.json());

      const listing = await prisma.marketplaceListing.findUnique({
        where: { id: listingId },
        select: { id: true, sellerId: true, status: true },
      });

      if (!listing || listing.status === 'DELETED') {
        return NextResponse.json({ error: 'Listing not found.' }, { status: 404 });
      }
      // Threads only exist between a buyer and a seller, so the seller has no thread of
      // their own to open — they can only reply to one a buyer started.
      if (listing.sellerId === user.id) {
        return NextResponse.json({ error: 'You cannot message yourself about your own listing.' }, { status: 403 });
      }

      const now = new Date();

      const chat = await prisma.$transaction(async (tx) => {
        if (!body) {
          const existing = await tx.marketplaceChat.findUnique({
            where: { listingId_buyerId: { listingId, buyerId: user.id! } },
            select: { id: true },
          });
          if (!existing) return null;
          await tx.marketplaceChat.update({
            where: { id: existing.id },
            data: { buyerArchived: false, buyerReadAt: now },
          });
          return tx.marketplaceChat.findUniqueOrThrow({
            where: { id: existing.id },
            select: selectMarketplaceChat,
          });
        }

        // Upsert on (listingId, buyerId): coming back to an item resumes the same thread
        // rather than stacking a second one beside it.
        const existing = await tx.marketplaceChat.upsert({
          where: { listingId_buyerId: { listingId, buyerId: user.id! } },
          create: {
            listingId,
            buyerId: user.id!,
            sellerId: listing.sellerId,
            lastMessageAt: now,
            buyerReadAt: now,
          },
          update: { buyerArchived: false, buyerReadAt: now },
          select: { id: true },
        });

        await tx.marketplaceChatMessage.create({
          data: { chatId: existing.id, senderId: user.id!, body },
        });
        await tx.marketplaceChat.update({
          where: { id: existing.id },
          data: { lastMessageAt: now, buyerReadAt: now, sellerArchived: false },
        });

        return tx.marketplaceChat.findUniqueOrThrow({
          where: { id: existing.id },
          select: selectMarketplaceChat,
        });
      });

      if (!chat) {
        return NextResponse.json({ error: 'Chat not found.' }, { status: 404 });
      }

      if (body) {
        await notifyMarketplaceMessage({
          listingId,
          chatId: chat.id,
          actorId: user.id!,
          recipientId: listing.sellerId,
        });
      }

      return NextResponse.json<GetMarketplaceChat>(toGetMarketplaceChat(chat, user.id!), { status: 201 });
    } catch (error) {
      if (error instanceof z.ZodError) {
        return NextResponse.json({ error: error.issues[0].message }, { status: 422 });
      }
      console.error('[POST /api/marketplace/chats]', error);
      return NextResponse.json({ error: 'Error starting the chat.' }, { status: 500 });
    }
  },
  { action: RateLimitAction.MARKETPLACE_MESSAGE, requireUser: false },
);
