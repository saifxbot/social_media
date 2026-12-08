import { after } from 'next/server';
import { ModerationReason, ModerationStatus } from '@prisma/client';
import prisma from '@/lib/prisma/prisma';
import {
  logModerationEvent,
  moderateContent,
  type ModerationResult,
} from '@/lib/contentModeration';
import { notifyContentRemoved } from '@/lib/notifications/moderationNotification';
import { redisCache } from '@/lib/redis/redisCache';

function isInfraSoftFail(result: ModerationResult): boolean {
  return result.reason === 'ai_moderation_timeout' || result.reason === 'ai_moderation_unavailable';
}

/**
 * After quote create/edit: run full AI in the background. On definitive guilt, hide + notify.
 * Soft infra failures leave the published quote up (same policy as deferred comments).
 */
export function scheduleDeferredQuoteModeration(params: {
  postId: number;
  userId: string;
  content: string;
}): void {
  const { postId, userId, content } = params;
  if (!content.trim()) return;

  after(async () => {
    try {
      const result = await moderateContent(content);
      if (result.allowed || isInfraSoftFail(result)) return;

      const updated = await prisma.post.updateMany({
        where: { id: postId, moderationStatus: ModerationStatus.ACTIVE, isQuote: true },
        data: {
          moderationStatus: ModerationStatus.HIDDEN,
          moderatedAt: new Date(),
          moderationReason: ModerationReason.HATE,
          removalType: 'AUTO_AI_MODERATION',
          moderationSnapshot: JSON.stringify({
            reason: result.reason,
            source: result.source,
            flaggedWords: result.flaggedWords,
          }),
        },
      });
      if (updated.count === 0) return;

      logModerationEvent(userId, 'deferred_quote', content, result);
      await notifyContentRemoved({
        targetUserId: userId,
        kind: 'post',
        contentId: postId,
        reason: 'HATEFUL_CONTENT',
      });
      try {
        await redisCache.del(`post:v4:${postId}`);
      } catch (cacheError) {
        console.warn('[deferredQuoteModeration] Failed to delete Redis cache:', cacheError);
      }
    } catch (err) {
      console.error('[deferredQuoteModeration] Failed:', err);
    }
  });
}
