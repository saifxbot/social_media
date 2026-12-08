import { after } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import {
  logModerationEvent,
  moderateContent,
  type ModerationResult,
} from '@/lib/contentModeration';
import {
  notifyContentRemoved,
  notifyPlaylistTextReverted,
} from '@/lib/notifications/moderationNotification';

export type DeferredPlaylistField = 'title' | 'description';

export type DeferredPlaylistFieldChange = {
  field: DeferredPlaylistField;
  submitted: string;
  previous: string | null;
};

function isInfraSoftFail(result: ModerationResult): boolean {
  return result.reason === 'ai_moderation_timeout' || result.reason === 'ai_moderation_unavailable';
}

async function revertAndNotify(params: {
  playlistId: number;
  userId: string;
  field: DeferredPlaylistField;
  submitted: string;
  previous: string | null;
  result: ModerationResult;
}) {
  const { playlistId, userId, field, submitted, previous, result } = params;

  const updated =
    field === 'title'
      ? await prisma.playlist.updateMany({
          where: { id: playlistId, title: submitted },
          data: { title: previous?.trim() ? previous : 'Playlist' },
        })
      : await prisma.playlist.updateMany({
          where: { id: playlistId, description: submitted },
          data: { description: previous },
        });

  if (updated.count === 0) return;

  logModerationEvent(userId, `deferred_playlist_${field}`, submitted, result);
  await notifyPlaylistTextReverted({ targetUserId: userId, field });
}

async function deleteAndNotify(params: {
  playlistId: number;
  userId: string;
  field: DeferredPlaylistField;
  submitted: string;
  result: ModerationResult;
}) {
  const { playlistId, userId, field, submitted, result } = params;

  const deleted =
    field === 'title'
      ? await prisma.playlist.deleteMany({
          where: { id: playlistId, title: submitted },
        })
      : await prisma.playlist.deleteMany({
          where: { id: playlistId, description: submitted },
        });

  if (deleted.count === 0) return false;

  logModerationEvent(userId, `deferred_playlist_create_${field}`, submitted, result);
  await notifyContentRemoved({
    targetUserId: userId,
    kind: 'playlist',
    contentId: playlistId,
    reason: 'HATEFUL_CONTENT',
  });
  return true;
}

/**
 * After playlist create/update: run full AI in the background.
 * Soft infra failures leave the playlist as saved.
 * On definitive guilt: delete (create) or revert the field (update).
 */
export function scheduleDeferredPlaylistModeration(params: {
  playlistId: number;
  userId: string;
  fields: DeferredPlaylistFieldChange[];
  /** Create flow: remove the playlist instead of reverting text. */
  deleteOnGuilt?: boolean;
}): void {
  const { playlistId, userId, fields, deleteOnGuilt = false } = params;
  if (fields.length === 0) return;

  after(async () => {
    for (const { field, submitted, previous } of fields) {
      try {
        const result = await moderateContent(submitted);
        if (result.allowed || isInfraSoftFail(result)) continue;

        if (deleteOnGuilt) {
          const removed = await deleteAndNotify({
            playlistId,
            userId,
            field,
            submitted,
            result,
          });
          if (removed) return;
          continue;
        }

        await revertAndNotify({
          playlistId,
          userId,
          field,
          submitted,
          previous,
          result,
        });
      } catch (err) {
        console.error(`[deferredPlaylistModeration] Failed for ${field}:`, err);
      }
    }
  });
}
