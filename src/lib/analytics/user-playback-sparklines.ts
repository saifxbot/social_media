import { getClickHouseClient } from '@/lib/clickhouse';

type PlaybackRow = {
  date: string;
  category: string;
  watched_sec: number | string;
  duration_sec: number | string;
  completion_pct: number | string;
};
type Point = { date: string; value: number | null };

/** Daily playback signals; the card values remain the stored rolling 30-day metrics. */
export async function getUserPlaybackSparklines(
  userId: string,
  since: Date,
  until: Date,
): Promise<{ watchCompletion: Point[]; contentDiversity: Point[] } | null> {
  const client = getClickHouseClient();
  if (!client) return null;
  try {
    const result = await client.query({
      query: `
        SELECT toString(event_date) AS date,
               anyIf(JSONExtractString(properties, 'content_category'),
                 JSONExtractString(properties, 'content_category') != '') AS category,
               max(JSONExtractFloat(properties, 'watched_sec')) AS watched_sec,
               max(JSONExtractFloat(properties, 'video_duration_sec')) AS duration_sec,
               max(JSONExtractFloat(properties, 'completion_percent')) AS completion_pct
        FROM analytics.events
        WHERE user_id = {userId:String}
          AND event_date >= toDate({since:String}) AND event_date <= toDate({until:String})
          AND event_name IN ('VideoPlayStarted', 'VideoAbandoned', 'VideoProgressReached',
                             'VideoBounced', 'VideoSkipped')
          AND content_id IS NOT NULL AND session_id != ''
        GROUP BY event_date, session_id, content_id
      `,
      query_params: {
        userId,
        since: since.toISOString().slice(0, 10),
        until: until.toISOString().slice(0, 10),
      },
      format: 'JSONEachRow',
    });
    const rows = (await result.json()) as PlaybackRow[];
    const byDay = new Map<string, PlaybackRow[]>();
    for (const row of rows) {
      const day = byDay.get(row.date) ?? [];
      day.push(row);
      byDay.set(row.date, day);
    }
    const watchCompletion: Point[] = [];
    const contentDiversity: Point[] = [];
    for (let index = 0; index < 28; index++) {
      const date = new Date(since);
      date.setUTCDate(date.getUTCDate() + index);
      const key = date.toISOString().slice(0, 10);
      const plays = byDay.get(key) ?? [];
      const completions: number[] = [];
      const categories = new Map<string, number>();
      for (const play of plays) {
        const watched = Number(play.watched_sec);
        const duration = Number(play.duration_sec);
        const percent = Number(play.completion_pct);
        if (Number.isFinite(watched) && Number.isFinite(duration) && duration > 0) {
          completions.push(Math.max(0, Math.min(1, watched / duration)));
        } else if (Number.isFinite(percent) && percent > 0) {
          completions.push(Math.max(0, Math.min(1, percent / 100)));
        }
        if (play.category && Number.isFinite(watched) && watched > 0) {
          categories.set(play.category, (categories.get(play.category) ?? 0) + watched);
        }
      }
      watchCompletion.push({
        date: key,
        value: completions.length
          ? Math.round((completions.reduce((sum, item) => sum + item, 0) / completions.length) * 1000) / 10
          : null,
      });
      const weights = [...categories.values()];
      const total = weights.reduce((sum, value) => sum + value, 0);
      const entropy =
        weights.length > 1 && total > 0
          ? -weights.reduce((sum, weight) => {
              const proportion = weight / total;
              return sum + proportion * Math.log2(proportion);
            }, 0) / Math.log2(weights.length)
          : weights.length === 1
          ? 0
          : null;
      contentDiversity.push({
        date: key,
        value: entropy === null ? null : Math.round(entropy * 1000) / 1000,
      });
    }
    return { watchCompletion, contentDiversity };
  } catch (error) {
    console.error('[admin-users-analytics] Playback sparkline query unavailable:', error);
    return null;
  }
}
