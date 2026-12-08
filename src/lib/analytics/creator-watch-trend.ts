export const CREATOR_WATCH_TREND_DAYS = 30;

export interface CreatorWatchRow {
  channel_id: number;
  date: string;
  watch_seconds: bigint | number;
}

export interface CreatorWatchDay {
  date: string;
  watchSeconds: number;
}

export function creatorWatchWindow(now = new Date()) {
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1));
  const start = new Date(end);
  start.setUTCDate(start.getUTCDate() - CREATOR_WATCH_TREND_DAYS);
  return { start, end };
}

/** Fill the last 30 UTC calendar dates, including today, and retain exact seconds until presentation. */
export function buildCreatorWatchTrend(rows: CreatorWatchRow[], now = new Date()) {
  const { start, end } = creatorWatchWindow(now);
  const firstDate = start.toISOString().slice(0, 10);
  const lastDate = new Date(end.getTime() - 86_400_000).toISOString().slice(0, 10);

  const secondsByChannel = new Map<number, number>();
  const secondsByDate = new Map<string, number>();
  for (const row of rows) {
    const seconds = Number(row.watch_seconds);
    if (
      !Number.isSafeInteger(row.channel_id) ||
      row.channel_id <= 0 ||
      !/^\d{4}-\d{2}-\d{2}$/.test(row.date) ||
      row.date < firstDate ||
      row.date > lastDate ||
      !Number.isSafeInteger(seconds) ||
      seconds < 0
    ) {
      throw new Error('Invalid creator watch-time trend row');
    }
    const channelTotal = (secondsByChannel.get(row.channel_id) ?? 0) + seconds;
    const dayTotal = (secondsByDate.get(row.date) ?? 0) + seconds;
    if (!Number.isSafeInteger(channelTotal) || !Number.isSafeInteger(dayTotal)) {
      throw new Error('Creator watch-time total exceeds safe integer range');
    }
    secondsByChannel.set(row.channel_id, channelTotal);
    secondsByDate.set(row.date, dayTotal);
  }

  const watchTimeTrend: CreatorWatchDay[] = Array.from({ length: CREATOR_WATCH_TREND_DAYS }, (_, index) => {
    const day = new Date(start);
    day.setUTCDate(day.getUTCDate() + index);
    const date = day.toISOString().slice(0, 10);
    return { date, watchSeconds: secondsByDate.get(date) ?? 0 };
  });

  return { start, end, secondsByChannel, watchTimeTrend };
}
