import prisma from '@/lib/prisma/prisma';

export type ActivationAction =
  | 'post_published'
  | 'video_published'
  | 'comment_submitted'
  | 'like_added'
  | 'follow_added'
  | 'friend_request_sent';

/**
 * Keep the earliest successful action per user, including after an unlike or
 * unfollow removes the current-state record. Analytics failure must not fail
 * the user action, but it is logged so missing instrumentation can be found.
 */
export async function recordUserActivation(
  userId: string,
  actionType: ActivationAction,
  activatedAt: Date = new Date(),
  db: Pick<typeof prisma, '$executeRaw'> = prisma,
): Promise<void> {
  try {
    await db.$executeRaw`
      INSERT INTO "UserActivation" ("userId", "activatedAt", "actionType")
      VALUES (${userId}, ${activatedAt}, ${actionType})
      ON CONFLICT ("userId") DO UPDATE SET
        "actionType" = CASE
          WHEN EXCLUDED."activatedAt" < "UserActivation"."activatedAt"
          THEN EXCLUDED."actionType"
          ELSE "UserActivation"."actionType"
        END,
        "activatedAt" = LEAST("UserActivation"."activatedAt", EXCLUDED."activatedAt")
    `;
  } catch (error) {
    console.error('[user-activation] Failed to persist action:', {
      userId,
      actionType,
      error,
    });
  }
}
