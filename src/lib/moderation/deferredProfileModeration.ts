import { after } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import {
  logModerationEvent,
  moderateContent,
  type ModerationResult,
} from '@/lib/contentModeration';
import { notifyProfileTextReverted } from '@/lib/notifications/moderationNotification';

export type DeferredProfileField = 'name' | 'bio';

export type DeferredProfileFieldChange = {
  field: DeferredProfileField;
  submitted: string;
  previous: string | null;
};

function isInfraSoftFail(result: ModerationResult): boolean {
  return result.reason === 'ai_moderation_timeout' || result.reason === 'ai_moderation_unavailable';
}

async function revertAndNotify(params: {
  userId: string;
  field: DeferredProfileField;
  submitted: string;
  previous: string | null;
  result: ModerationResult;
}) {
  const { userId, field, submitted, previous, result } = params;

  const updated =
    field === 'bio'
      ? await prisma.user.updateMany({
          where: { id: userId, bio: submitted },
          data: { bio: previous },
        })
      : await prisma.user.updateMany({
          where: { id: userId, name: submitted },
          data: { name: previous },
        });

  if (updated.count === 0) return;

  logModerationEvent(userId, `deferred_profile_${field}`, submitted, result);
  await notifyProfileTextReverted({ targetUserId: userId, field });
}

/**
 * After profile save: run full AI in the background. On definitive guilt, revert
 * the field (if still equal to what was saved) and notify. Soft infra failures leave it.
 */
export function scheduleDeferredProfileModeration(params: {
  userId: string;
  fields: DeferredProfileFieldChange[];
}): void {
  const { userId, fields } = params;
  if (fields.length === 0) return;

  after(async () => {
    for (const { field, submitted, previous } of fields) {
      try {
        const result = await moderateContent(submitted);
        if (result.allowed || isInfraSoftFail(result)) continue;
        await revertAndNotify({ userId, field, submitted, previous, result });
      } catch (err) {
        console.error(`[deferredProfileModeration] Failed for ${field}:`, err);
      }
    }
  });
}
