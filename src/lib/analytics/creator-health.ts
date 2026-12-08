import type { Prisma } from '@prisma/client';
import prisma from '@/lib/prisma/prisma';

export const CREATOR_HEALTH_PERIOD_DAYS = 30;

export interface CreatorHealthMetrics {
  periodDays: number;
  eligibleCreators: number;
  activeCreators: number;
  activeCreatorRate: number | null;
  previousActiveCreators: number;
  retainedCreators: number;
  creatorRetentionRate: number | null;
  currentWindow: { start: string; end: string };
  previousWindow: { start: string; end: string };
}

type CreatorId = number;
type CreatorIdRow = { channelId: CreatorId | null };

function toRate(numerator: number, denominator: number): number | null {
  if (denominator === 0) return null;
  return Math.round((numerator / denominator) * 10_000) / 10_000;
}

function uniqueIds(rows: CreatorIdRow[]): Set<CreatorId> {
  return new Set(rows.map((row) => row.channelId).filter((channelId): channelId is CreatorId => channelId !== null));
}

export function getCreatorHealthWindows(now: Date) {
  const periodMs = CREATOR_HEALTH_PERIOD_DAYS * 24 * 60 * 60 * 1000;
  const currentEnd = new Date(now);
  const currentStart = new Date(currentEnd.getTime() - periodMs);
  const previousStart = new Date(currentStart.getTime() - periodMs);

  return { currentEnd, currentStart, previousStart };
}

export function buildCreatorHealthMetrics(
  eligibleRows: CreatorIdRow[],
  currentRows: CreatorIdRow[],
  previousRows: CreatorIdRow[],
  now: Date,
): CreatorHealthMetrics {
  const eligible = uniqueIds(eligibleRows);
  const current = new Set([...uniqueIds(currentRows)].filter((id) => eligible.has(id)));
  const previous = new Set([...uniqueIds(previousRows)].filter((id) => eligible.has(id)));
  const retainedCreators = [...previous].filter((id) => current.has(id)).length;
  const { currentEnd, currentStart, previousStart } = getCreatorHealthWindows(now);

  return {
    periodDays: CREATOR_HEALTH_PERIOD_DAYS,
    eligibleCreators: eligible.size,
    activeCreators: current.size,
    activeCreatorRate: toRate(current.size, eligible.size),
    previousActiveCreators: previous.size,
    retainedCreators,
    creatorRetentionRate: toRate(retainedCreators, previous.size),
    currentWindow: { start: currentStart.toISOString(), end: currentEnd.toISOString() },
    previousWindow: { start: previousStart.toISOString(), end: currentStart.toISOString() },
  };
}

export async function getCreatorHealthMetrics(now = new Date()): Promise<CreatorHealthMetrics> {
  const { currentEnd, currentStart, previousStart } = getCreatorHealthWindows(now);
  const eligibleChannelWhere = {
    moderationStatus: 'ACTIVE',
    terminatedAt: null,
  } satisfies Prisma.ChannelWhereInput;
  const qualifyingVideoWhere = {
    status: 'READY',
    visibility: 'PUBLIC',
    moderationStatus: 'ACTIVE',
    channelId: { not: null },
    channel: {
      is: {
        moderationStatus: 'ACTIVE',
        terminatedAt: null,
      },
    },
  } satisfies Prisma.VideoWhereInput;

  const [eligibleRows, currentRows, previousRows] = await Promise.all([
    prisma.channel
      .findMany({
        where: eligibleChannelWhere,
        select: { id: true },
      })
      .then((channels) => channels.map(({ id }) => ({ channelId: id }))),
    prisma.video.findMany({
      where: {
        ...qualifyingVideoWhere,
        createdAt: { gte: currentStart, lt: currentEnd },
      },
      distinct: ['channelId'],
      select: { channelId: true },
    }),
    prisma.video.findMany({
      where: {
        ...qualifyingVideoWhere,
        createdAt: { gte: previousStart, lt: currentStart },
      },
      distinct: ['channelId'],
      select: { channelId: true },
    }),
  ]);

  return buildCreatorHealthMetrics(eligibleRows, currentRows, previousRows, now);
}
