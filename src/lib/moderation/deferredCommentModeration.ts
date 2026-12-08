import { after } from 'next/server';
import { ModerationReason, ModerationStatus } from '@prisma/client';
import prisma from '@/lib/prisma/prisma';
import {
  logModerationEvent,
  moderateContent,
  type ModerationResult,
} from '@/lib/contentModeration';
import { notifyContentRemoved } from '@/lib/notifications/moderationNotification';
import { getIO } from '@/lib/socket-io';
import {
  COMMENT_REMOVED_EVENT,
  type CommentRemovedPayload,
  type DeferredCommentKind,
} from '@/lib/moderation/commentModerationEvents';

export type { DeferredCommentKind, CommentRemovedPayload };
export { COMMENT_REMOVED_EVENT };

function isInfraSoftFail(result: ModerationResult): boolean {
  return result.reason === 'ai_moderation_timeout' || result.reason === 'ai_moderation_unavailable';
}

async function hideAndNotify(params: {
  kind: DeferredCommentKind;
  commentId: number;
  userId: string;
  content: string;
  result: ModerationResult;
  videoId?: number;
  postId?: number;
}) {
  const { kind, commentId, userId, content, result, videoId, postId } = params;
  const hideData = {
    moderationStatus: ModerationStatus.HIDDEN,
    moderatedAt: new Date(),
    moderationReason: ModerationReason.HATE,
    removalType: 'AUTO_AI_MODERATION',
    moderationSnapshot: JSON.stringify({
      reason: result.reason,
      source: result.source,
      flaggedWords: result.flaggedWords,
    }),
  };

  const updated =
    kind === 'video_comment'
      ? await prisma.videoComment.updateMany({
          where: { id: commentId, moderationStatus: ModerationStatus.ACTIVE },
          data: { ...hideData, isHidden: true },
        })
      : await prisma.comment.updateMany({
          where: { id: commentId, moderationStatus: ModerationStatus.ACTIVE },
          data: hideData,
        });

  if (updated.count === 0) return;

  logModerationEvent(userId, `deferred_${kind}`, content, result);
  await notifyContentRemoved({
    targetUserId: userId,
    kind: 'comment',
    contentId: commentId,
    reason: 'HATEFUL_CONTENT',
  });

  const payload: CommentRemovedPayload = { kind, commentId, videoId, postId };
  try {
    getIO()?.to(`user:${userId}`).emit(COMMENT_REMOVED_EVENT, payload);
  } catch (err) {
    console.warn('[deferredCommentModeration] socket emit failed:', err);
  }
}

/**
 * After create: run full AI in the background. On definitive guilt, hide + notify + socket.
 * Soft infra failures leave the published comment up.
 */
export function scheduleDeferredCommentModeration(params: {
  kind: DeferredCommentKind;
  commentId: number;
  userId: string;
  content: string;
  videoId?: number;
  postId?: number;
}): void {
  const { kind, commentId, userId, content, videoId, postId } = params;

  after(async () => {
    try {
      const result = await moderateContent(content);
      if (result.allowed || isInfraSoftFail(result)) return;
      await hideAndNotify({ kind, commentId, userId, content, result, videoId, postId });
    } catch (err) {
      console.error('[deferredCommentModeration] Failed:', err);
    }
  });
}
