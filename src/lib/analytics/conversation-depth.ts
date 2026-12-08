import prisma from '@/lib/prisma/prisma';

export const CONVERSATION_DEPTH_PERIOD_DAYS = 30;

export interface ConversationDepthMetrics {
  periodDays: number;
  threadCount: number;
  totalReplies: number;
  averageRepliesPerThread: number | null;
  averageParticipantsPerThread: number | null;
  window: { start: string; end: string };
}

export interface ConversationThreadRow {
  rootId: number;
  replyCount: number | bigint;
  participantCount: number | bigint;
}

function round4(value: number): number {
  return Math.round(value * 10_000) / 10_000;
}

export function getConversationDepthWindow(now: Date) {
  const periodMs = CONVERSATION_DEPTH_PERIOD_DAYS * 24 * 60 * 60 * 1000;
  return {
    start: new Date(now.getTime() - periodMs),
    end: new Date(now),
  };
}

export function buildConversationDepthMetrics(rows: ConversationThreadRow[], now: Date): ConversationDepthMetrics {
  const { start, end } = getConversationDepthWindow(now);
  const threadCount = rows.length;
  const totalReplies = rows.reduce((sum, row) => sum + Number(row.replyCount), 0);
  const totalParticipants = rows.reduce((sum, row) => sum + Number(row.participantCount), 0);

  return {
    periodDays: CONVERSATION_DEPTH_PERIOD_DAYS,
    threadCount,
    totalReplies,
    averageRepliesPerThread: threadCount === 0 ? null : round4(totalReplies / threadCount),
    averageParticipantsPerThread: threadCount === 0 ? null : round4(totalParticipants / threadCount),
    window: { start: start.toISOString(), end: end.toISOString() },
  };
}

export async function getConversationDepthMetrics(now = new Date()): Promise<ConversationDepthMetrics> {
  const { start, end } = getConversationDepthWindow(now);

  const rows = await prisma.$queryRaw<ConversationThreadRow[]>`
    WITH RECURSIVE thread_comments AS (
      SELECT
        c.id AS "rootId",
        c.id AS "commentId",
        c."postId" AS "postId",
        c."userId" AS "userId"
      FROM "Comment" c
      INNER JOIN "Post" p ON p.id = c."postId"
      WHERE c."parentId" IS NULL
        AND c."createdAt" >= ${start}
        AND c."createdAt" < ${end}
        AND c."moderationStatus" = 'ACTIVE'
        AND p."moderationStatus" = 'ACTIVE'
        AND p.visibility = 'PUBLIC'

      UNION

      SELECT
        thread."rootId",
        child.id AS "commentId",
        thread."postId",
        child."userId"
      FROM thread_comments thread
      INNER JOIN "Comment" child
        ON child."parentId" = thread."commentId"
       AND child."postId" = thread."postId"
      WHERE child."createdAt" < ${end}
        AND child."moderationStatus" = 'ACTIVE'
    )
    SELECT
      "rootId",
      COUNT(*) - 1 AS "replyCount",
      COUNT(DISTINCT "userId") AS "participantCount"
    FROM thread_comments
    GROUP BY "rootId"
  `;

  return buildConversationDepthMetrics(rows, now);
}
