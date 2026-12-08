import prisma from '@/lib/prisma/prisma';
import { setSessionsRevokedAt } from '@/lib/moderation/sanctionCache';

export const DELETION_GRACE_DAYS = 14;
const DAY_MS = 24 * 60 * 60 * 1000;
const NOTICE_PREFIX = 'Your account is scheduled for permanent deletion';

function deletionNotice(scheduledFor: Date) {
  const date = scheduledFor.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });
  return `${NOTICE_PREFIX} on ${date}. Sign in before then and choose "Keep my account" to recover it.`;
}

const noticeWhere = (userId: string) => ({
  type: 'WARNING' as const,
  sourceUserId: userId,
  targetUserId: userId,
  notificationMessage: { startsWith: NOTICE_PREFIX },
});

export class AccountDeletionError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

export interface PendingDeletion {
  scheduledFor: Date;
  requestedAt: Date;
}

/** The user's active deletion request, or null when nothing is scheduled. */
export async function getPendingDeletion(userId: string): Promise<PendingDeletion | null> {
  const job = await prisma.userDeletionJob.findFirst({
    where: { userId, status: 'PENDING', scheduledFor: { not: null }, requestedBy: userId },
    orderBy: { createdAt: 'desc' },
    select: { scheduledFor: true, createdAt: true },
  });
  return job?.scheduledFor ? { scheduledFor: job.scheduledFor, requestedAt: job.createdAt } : null;
}

/**
 * Self-service account deletion (Google Play "Account deletion" requirement).
 *
 * Nothing is removed yet: the account is scheduled for deletion in DELETION_GRACE_DAYS days and
 * stays fully usable, so signing in during that window lets the user keep it. The sessions are
 * revoked so the request signs the person out everywhere. purgeAccount runs once the date passes.
 */
export async function scheduleAccountDeletion(userId: string): Promise<PendingDeletion> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, adminRole: true, deletedAt: true },
  });

  if (!user || user.deletedAt) throw new AccountDeletionError('Account not found', 404);
  if (user.adminRole) {
    throw new AccountDeletionError('Admin accounts cannot be self-deleted. Contact another administrator.', 403);
  }

  // Asking twice must not push the date back.
  const existing = await getPendingDeletion(userId);
  if (existing) return existing;

  const now = new Date();
  const scheduledFor = new Date(now.getTime() + DELETION_GRACE_DAYS * DAY_MS);
  await prisma.userDeletionJob.create({
    data: { userId, status: 'PENDING', requestedBy: userId, scheduledFor },
  });

  // Waiting in the notifications list for when they sign back in.
  await prisma.activity.create({
    data: { type: 'WARNING', sourceId: 0, sourceUserId: userId, targetUserId: userId, notificationMessage: deletionNotice(scheduledFor) },
  });

  await setSessionsRevokedAt(userId, now);
  return { scheduledFor, requestedAt: now };
}

/** Cancels a scheduled deletion; the account carries on as before. */
export async function cancelAccountDeletion(userId: string): Promise<void> {
  const { count } = await prisma.userDeletionJob.updateMany({
    where: { userId, status: 'PENDING', scheduledFor: { not: null }, requestedBy: userId },
    data: { status: 'CANCELLED', cancelledAt: new Date() },
  });
  if (count === 0) throw new AccountDeletionError('No deletion is scheduled for this account', 404);
  await prisma.activity.deleteMany({ where: noticeWhere(userId) });
}
