/**
 * Writes Marketplace rows into the shared `Activity` table that powers the
 * notifications page.
 *
 * Convention for every `MARKETPLACE_*` activity:
 *  - `sourceId`  is the MarketplaceListing id, so the notification can always link
 *                back to the listing it is about.
 *  - `targetId`  is the offer / deal / review / chat id when there is one, else null.
 *
 * `toGetActivities` relies on that convention, so keep both sides in step.
 */
import { ActivityType } from '@prisma/client';
import prisma from './prisma/prisma';

interface NotifyArgs {
  type: ActivityType;
  /** The listing the notification is about. */
  listingId: number;
  /** Offer / deal / review id, when the notification points at one. */
  relatedId?: number | null;
  /** Who caused it. */
  actorId: string;
  /** Who should see it. */
  recipientId: string;
}

export async function notifyMarketplace({ type, listingId, relatedId, actorId, recipientId }: NotifyArgs) {
  // Nobody needs a notification about their own action.
  if (actorId === recipientId) return;

  try {
    await prisma.activity.create({
      data: {
        type,
        sourceId: listingId,
        targetId: relatedId ?? null,
        sourceUserId: actorId,
        targetUserId: recipientId,
      },
    });
  } catch (error) {
    // A missing notification must never fail the offer/deal write that triggered it.
    console.error('[notifyMarketplace] Failed to record activity:', error);
  }
}

/** Fans a single notification out to many recipients, e.g. everyone who saved a listing. */
export async function notifyMarketplaceMany(args: Omit<NotifyArgs, 'recipientId'> & { recipientIds: string[] }) {
  const { recipientIds, ...rest } = args;
  const recipients = recipientIds.filter((id) => id !== rest.actorId);
  if (recipients.length === 0) return;

  try {
    await prisma.activity.createMany({
      data: recipients.map((recipientId) => ({
        type: rest.type,
        sourceId: rest.listingId,
        targetId: rest.relatedId ?? null,
        sourceUserId: rest.actorId,
        targetUserId: recipientId,
      })),
    });
  } catch (error) {
    console.error('[notifyMarketplaceMany] Failed to record activities:', error);
  }
}

/**
 * Notifies the other participant of a Marketplace chat that a message arrived.
 *
 * A burst of messages collapses into one notification: an unread notification for this chat
 * is replaced rather than stacked. It is recreated (not updated) because the notifications
 * list is ordered by id, so only a new row moves it back to the top.
 */
export async function notifyMarketplaceMessage({
  listingId,
  chatId,
  actorId,
  recipientId,
}: {
  listingId: number;
  chatId: number;
  actorId: string;
  recipientId: string;
}) {
  if (actorId === recipientId) return;

  try {
    await prisma.$transaction([
      prisma.activity.deleteMany({
        where: {
          type: 'MARKETPLACE_MESSAGE_RECEIVED',
          targetId: chatId,
          sourceUserId: actorId,
          targetUserId: recipientId,
          isNotificationActive: true,
          isNotificationRead: false,
        },
      }),
      prisma.activity.create({
        data: {
          type: 'MARKETPLACE_MESSAGE_RECEIVED',
          sourceId: listingId,
          targetId: chatId,
          sourceUserId: actorId,
          targetUserId: recipientId,
        },
      }),
    ]);
  } catch (error) {
    // A missing notification must never fail the message send that triggered it.
    console.error('[notifyMarketplaceMessage] Failed to record activity:', error);
  }
}
