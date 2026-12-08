import prisma from '@/lib/prisma/prisma';
import { getClickHouseClient } from '@/lib/clickhouse';

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;
const WINDOW_DAYS = 30 as const;
const METRIC_KEY = 'content_half_life';

type Video = { id: number; createdAt: Date };
type View = { content_id: string; first_ms: string | number };

export type ContentHalfLifeMetric = {
  available: boolean;
  status: 'not_armed' | 'collecting' | 'unavailable' | 'ready';
  windowDays: 30;
  eligibleVideos: number;
  videosWithQualifiedViews: number;
  medianHours: number | null;
  p95Hours: number | null;
  trackingStartedAt: string | null;
};

type Dependencies = {
  readStart: () => Promise<Date | null>;
  listVideos: (start: Date, end: Date) => Promise<Video[]>;
  readViews: (ids: number[], start: Date, end: Date) => Promise<View[]>;
};

const defaultDependencies: Dependencies = {
  readStart: async () => {
    const row = await prisma.analyticsMetricTracking.findUnique({
      where: { metricKey: METRIC_KEY },
      select: { startedAt: true },
    });
    return row?.startedAt ?? null;
  },
  listVideos: (start, end) =>
    prisma.video.findMany({
      where: {
        createdAt: { gte: start, lt: end },
        source: 'UPLOAD',
        status: 'READY',
        visibility: 'PUBLIC',
        moderationStatus: 'ACTIVE',
      },
      select: { id: true, createdAt: true },
    }),
  readViews: async (ids, start, end) => {
    if (ids.length === 0) return [];
    if (!ids.every((id) => Number.isSafeInteger(id) && id > 0)) throw new Error('Invalid video ID');
    const sql = [
      'SELECT assumeNotNull(content_id) AS content_id,',
      'toUnixTimestamp64Milli(min(timestamp)) AS first_ms',
      'FROM analytics.events',
      "WHERE event_name = 'QualifiedView'",
      'AND content_id IN (' + ids.map((id) => "'" + id + "'").join(',') + ')',
      'AND timestamp >= fromUnixTimestamp64Milli(' + start.getTime() + ')',
      'AND timestamp < fromUnixTimestamp64Milli(' + end.getTime() + ')',
      'AND isValidJSON(properties)',
      "AND JSONExtractUInt(properties, 'metric_version') = 1",
      "AND JSONExtractString(properties, 'playback_id') != ''",
      "GROUP BY content_id, JSONExtractString(properties, 'playback_id')",
    ].join('\n');
    const ch = getClickHouseClient();
    if (!ch) throw new Error('ClickHouse is not configured');
    const result = await ch.query({ query: sql, format: 'JSONEachRow' });
    return (await result.json()) as View[];
  },
};

function percentile(sorted: number[], p: number): number {
  const position = (sorted.length - 1) * p;
  const lower = Math.floor(position);
  const upper = Math.ceil(position);
  return sorted[lower] + (sorted[upper] - sorted[lower]) * (position - lower);
}

/** Observed 30-day qualified-view half-life for mature, uploaded public videos. */
export async function getContentHalfLifeMetric(
  now: Date = new Date(),
  deps: Dependencies = defaultDependencies,
): Promise<ContentHalfLifeMetric> {
  const empty: ContentHalfLifeMetric = {
    available: false,
    status: 'unavailable',
    windowDays: WINDOW_DAYS,
    eligibleVideos: 0,
    videosWithQualifiedViews: 0,
    medianHours: null,
    p95Hours: null,
    trackingStartedAt: null,
  };

  try {
    if (!Number.isFinite(now.getTime())) return empty;
    const startedAt = await deps.readStart();
    if (!startedAt) return { ...empty, status: 'not_armed' };
    if (!Number.isFinite(startedAt.getTime()) || startedAt > now) return empty;

    const cohortEnd = new Date(now.getTime() - WINDOW_DAYS * DAY_MS);
    const cohortStart = new Date(Math.max(startedAt.getTime(), cohortEnd.getTime() - WINDOW_DAYS * DAY_MS));
    const trackingStartedAt = startedAt.toISOString();
    if (cohortStart >= cohortEnd) return { ...empty, status: 'collecting', trackingStartedAt };

    const videos = await deps.listVideos(cohortStart, cohortEnd);
    if (
      videos.some(
        (video) =>
          !Number.isSafeInteger(video.id) ||
          video.id <= 0 ||
          !Number.isFinite(video.createdAt.getTime()) ||
          video.createdAt < cohortStart ||
          video.createdAt >= cohortEnd,
      ) ||
      new Set(videos.map((video) => video.id)).size !== videos.length
    ) {
      throw new Error('Invalid eligible video cohort');
    }

    const viewsByVideo = new Map(videos.map((video) => [String(video.id), [] as number[]]));
    const videoById = new Map(videos.map((video) => [String(video.id), video]));
    for (let offset = 0; offset < videos.length; offset += 500) {
      const chunk = videos.slice(offset, offset + 500);
      const rows = await deps.readViews(
        chunk.map((video) => video.id),
        cohortStart,
        now,
      );
      for (const row of rows) {
        const video = videoById.get(row.content_id);
        if (!video) throw new Error('Qualified view for ineligible video');
        const firstMs = Number(row.first_ms);
        if (!Number.isSafeInteger(firstMs)) throw new Error('Invalid qualified view timestamp');
        if (firstMs >= video.createdAt.getTime() && firstMs < video.createdAt.getTime() + WINDOW_DAYS * DAY_MS) {
          viewsByVideo.get(row.content_id)!.push(firstMs);
        }
      }
    }

    const halfLives: number[] = [];
    for (const video of videos) {
      const times = viewsByVideo.get(String(video.id))!;
      if (times.length === 0) continue;
      times.sort((a, b) => a - b);
      halfLives.push((times[Math.ceil(times.length / 2) - 1] - video.createdAt.getTime()) / HOUR_MS);
    }
    halfLives.sort((a, b) => a - b);

    return {
      available: true,
      status: 'ready',
      windowDays: WINDOW_DAYS,
      eligibleVideos: videos.length,
      videosWithQualifiedViews: halfLives.length,
      medianHours: halfLives.length ? Math.round(percentile(halfLives, 0.5) * 100) / 100 : null,
      p95Hours: halfLives.length ? Math.round(percentile(halfLives, 0.95) * 100) / 100 : null,
      trackingStartedAt,
    };
  } catch (error) {
    console.error('[content-half-life] Query unavailable:', error);
    return empty;
  }
}
