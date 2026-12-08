import type { Db } from './db';

const SOURCE_COUNTS: Record<string, string> = {
  creators: 'SELECT count(*) FROM creators',
  channels: 'SELECT count(*) FROM channels',
  videos: 'SELECT count(*) FROM videos',
  skipped_videos: 'SELECT count(*) FROM skipped_videos',
  active_videos: 'SELECT count(*) FROM active_videos',
  'active_videos with stored file': `SELECT count(*) FROM active_videos v
    WHERE EXISTS (SELECT 1 FROM assets a WHERE a.video_id = v.id AND a.status = 'STORED')`,
  playlists: 'SELECT count(*) FROM playlists',
  playlist_videos: 'SELECT count(*) FROM playlist_videos',
};

const TARGET_COUNTS: Record<string, string> = {
  User: 'SELECT count(*) FROM "User"',
  'User (imported creators)': 'SELECT count(*) FROM "User" WHERE "importSourceId" IS NOT NULL',
  Channel: 'SELECT count(*) FROM "Channel"',
  'Channel (imported)': 'SELECT count(*) FROM "Channel" WHERE "importSourceId" IS NOT NULL',
  Video: 'SELECT count(*) FROM "Video"',
  'Video (YOUTUBE)': `SELECT count(*) FROM "Video" WHERE source = 'YOUTUBE'`,
  'Video (synced from HostBrr ingestion)': `SELECT count(*) FROM "Video" WHERE "sourceMetadata"->>'storage' = 'hostbrr'`,
  VideoStats: 'SELECT count(*) FROM "VideoStats"',
  Post: 'SELECT count(*) FROM "Post"',
  VisualMedia: 'SELECT count(*) FROM "VisualMedia"',
  Playlist: 'SELECT count(*) FROM "Playlist"',
  'Playlist (imported)': 'SELECT count(*) FROM "Playlist" WHERE "importSourceId" IS NOT NULL',
  PlaylistItem: 'SELECT count(*) FROM "PlaylistItem"',
};

export type Counts = { source: Record<string, number>; target: Record<string, number> };

async function run(db: Db, queries: Record<string, string>): Promise<Record<string, number>> {
  const out: Record<string, number> = {};
  for (const [label, sql] of Object.entries(queries)) {
    // eslint-disable-next-line no-await-in-loop
    out[label] = Number((await db.query<{ count: string }>(sql)).rows[0].count);
  }
  return out;
}

export async function collectCounts(source: Db, target: Db): Promise<Counts> {
  return { source: await run(source, SOURCE_COUNTS), target: await run(target, TARGET_COUNTS) };
}

export function printCounts(title: string, before: Counts, after?: Counts): void {
  console.log(`\n${title}`);
  for (const side of ['source', 'target'] as const) {
    console.log(`  ${side === 'source' ? 'Source (read-only)' : 'Target'}:`);
    for (const [label, n] of Object.entries(before[side])) {
      const later = after?.[side][label];
      const delta =
        later == null
          ? ''
          : `  -> ${later.toLocaleString()} (${later - n >= 0 ? '+' : ''}${(later - n).toLocaleString()})`;
      console.log(`    ${label.padEnd(40)} ${n.toLocaleString().padStart(12)}${delta}`);
    }
  }
}
