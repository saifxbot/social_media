// No 'server-only' guard, matching the other notification helpers used from admin routes.
import prisma from '@/lib/prisma/prisma';
import { ActivityType } from '@prisma/client';
import { getPlatformNotificationUserId } from './platformNotificationUser';
import { CONTENT_MODERATION_REASONS, USER_MODERATION_REASONS } from '@/constants/reasons';

/** Content kinds an admin can take down, as named in the user-facing notice. */
export type ModeratedContentKind = 'post' | 'video' | 'comment' | 'channel' | 'listing' | 'playlist';

/**
 * Writes a moderation notice into the user's notification center (checklist item 6).
 * The UI shows a translated title per type with `message` as the detail, so plain-text
 * messages written by the admin panel's own code render the same way.
 *
 * Best-effort: callers run this after the moderation action has committed, so a failure
 * is logged rather than thrown — a successful removal must not come back to the admin as a 500.
 */
async function notify(params: {
  type: typeof ActivityType.CONTENT_REMOVED | typeof ActivityType.ACCOUNT_SUSPENDED | typeof ActivityType.WARNING;
  targetUserId: string;
  message: string;
  contentId?: number | null;
}) {
  try {
    const sourceUserId = await getPlatformNotificationUserId();
    await prisma.activity.create({
      data: {
        type: params.type,
        sourceId: 0,
        targetId: params.contentId ?? null,
        sourceUserId,
        targetUserId: params.targetUserId,
        notificationMessage: params.message,
      },
    });
  } catch (error) {
    console.error(`[moderationNotification] Failed to send ${params.type} to ${params.targetUserId}:`, error);
  }
}

const REASON_LABELS = new Map<string, string>(
  [...USER_MODERATION_REASONS, ...CONTENT_MODERATION_REASONS].map(({ id, label }) => [id, label]),
);

/** Admin reasons are codes (e.g. SPAM_COMMERCIAL); show their label, or a readable form of an unknown code. */
export function moderationReasonLabel(reason: string): string {
  const code = reason.trim();
  const known = REASON_LABELS.get(code);
  if (known) return known;
  if (/^[A-Z0-9_]+$/.test(code)) {
    const words = code.toLowerCase().replace(/_/g, ' ');
    return words.charAt(0).toUpperCase() + words.slice(1);
  }
  return code;
}

const withReason = (text: string, reason?: string | null) =>
  reason?.trim() ? `${text} Reason: ${moderationReasonLabel(reason)}` : text;

export function notifyContentRemoved(params: {
  targetUserId: string;
  kind: ModeratedContentKind;
  contentId?: number | null;
  reason?: string | null;
}) {
  return notify({
    type: ActivityType.CONTENT_REMOVED,
    targetUserId: params.targetUserId,
    contentId: params.contentId,
    message: withReason(`Your ${params.kind} was removed for violating our community guidelines.`, params.reason),
  });
}

export function notifyAccountSuspended(params: {
  targetUserId: string;
  suspendedUntil?: Date | null;
  reason?: string | null;
}) {
  const until = params.suspendedUntil ? ` until ${params.suspendedUntil.toISOString().slice(0, 10)}` : '';
  return notify({
    type: ActivityType.ACCOUNT_SUSPENDED,
    targetUserId: params.targetUserId,
    message: withReason(`Your account has been suspended${until}.`, params.reason),
  });
}

export function notifyAccountWarned(params: { targetUserId: string; reason?: string | null }) {
  return notify({
    type: ActivityType.WARNING,
    targetUserId: params.targetUserId,
    message: withReason('You received a warning from our moderation team.', params.reason),
  });
}

/** Auto-revert after deferred AI flags a profile text field. */
export function notifyProfileTextReverted(params: {
  targetUserId: string;
  field: 'name' | 'bio';
}) {
  const label = params.field === 'name' ? 'display name' : 'bio';
  return notify({
    type: ActivityType.WARNING,
    targetUserId: params.targetUserId,
    message: `Your ${label} was reverted because it violated our community guidelines.`,
  });
}

/** Auto-revert after deferred AI flags a playlist title/description. */
export function notifyPlaylistTextReverted(params: {
  targetUserId: string;
  field: 'title' | 'description';
}) {
  const label = params.field === 'title' ? 'playlist title' : 'playlist description';
  return notify({
    type: ActivityType.WARNING,
    targetUserId: params.targetUserId,
    message: `Your ${label} was reverted because it violated our community guidelines.`,
  });
}

/** A restriction is sent as a WARNING notice (the ActivityType enum has no restriction type). */
export function notifyAccountRestricted(params: {
  targetUserId: string;
  restrictedUntil: Date;
  reason?: string | null;
}) {
  return notify({
    type: ActivityType.WARNING,
    targetUserId: params.targetUserId,
    message: withReason(
      `Your account is restricted until ${params.restrictedUntil
        .toISOString()
        .slice(0, 10)}: you can browse, but you can't post, comment, upload or send messages.`,
      params.reason,
    ),
  });
}