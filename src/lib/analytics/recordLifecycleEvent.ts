import {
  Prisma,
  type UserLifecycleType,
} from '@prisma/client';
import prisma from '@/lib/prisma/prisma';

type RecordLifecycleEventOptions = {
  userId: string;
  eventType: UserLifecycleType;
  metadata?: Prisma.InputJsonValue;
  timestamp?: Date;
};

type RecordLifecycleEventResult = {
  id: number;
  created: boolean;
};

/**
 * Records a lifecycle milestone at most once per user/event type.
 *
 * UserLifecycleEvent currently has an index on (userId, eventType),
 * but no unique constraint, so we explicitly check before inserting.
 *
 * This keeps repeated profile visits, profile edits, posts, or uploads
 * from inflating onboarding funnel counts.
 */
export async function recordLifecycleEventOnce({
  userId,
  eventType,
  metadata,
  timestamp,
}: RecordLifecycleEventOptions): Promise<RecordLifecycleEventResult> {
  const existing = await prisma.userLifecycleEvent.findFirst({
    where: {
      userId,
      eventType,
    },
    select: {
      id: true,
    },
  });

  if (existing) {
    return {
      id: existing.id,
      created: false,
    };
  }

  const created = await prisma.userLifecycleEvent.create({
    data: {
      userId,
      eventType,
      ...(metadata !== undefined && { metadata }),
      ...(timestamp !== undefined && { timestamp }),
    },
    select: {
      id: true,
    },
  });

  return {
    id: created.id,
    created: true,
  };
}