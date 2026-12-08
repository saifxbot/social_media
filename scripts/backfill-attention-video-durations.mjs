import { config } from 'dotenv';
config({ path: '.env' });
config({ path: '.env.local', override: false });
import { createClient } from '@clickhouse/client';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';

const apply = process.argv.includes('--apply');
const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});
const ch = createClient({
  url: process.env.CLICKHOUSE_HOST ?? 'http://localhost:8123',
  username: process.env.CLICKHOUSE_USER ?? 'default',
  password: process.env.CLICKHOUSE_PASSWORD ?? '',
  database: 'analytics',
});

try {
  // A valid, consistent playback duration can repair old uploads that were
  // published before the transcode worker persisted metadata in Video.duration.
  const result = await ch.query({
    query: `
      SELECT toInt32OrNull(content_id) AS video_id,
        min(JSONExtractUInt(properties, 'video_duration_sec')) AS duration_sec,
        max(JSONExtractUInt(properties, 'video_duration_sec')) AS max_duration_sec
      FROM analytics.events
      WHERE event_name = 'VideoPlayStarted'
        AND timestamp >= now() - INTERVAL 30 DAY
        AND match(content_id, '^[0-9]+$')
        AND isValidJSON(properties)
        AND JSONExtractUInt(properties, 'video_duration_sec') BETWEEN 1 AND 14400
      GROUP BY video_id
      HAVING duration_sec = max_duration_sec
    `,
    format: 'JSONEachRow',
  });
  const candidates = await result.json();
  const durationById = new Map(candidates.map((row) => [Number(row.video_id), Number(row.duration_sec)]));
  const videos = await prisma.video.findMany({
    where: {
      id: { in: [...durationById.keys()] },
      source: 'UPLOAD',
      status: 'READY',
      duration: null,
    },
    select: { id: true },
  });

  for (const video of videos) {
    const duration = durationById.get(video.id);
    if (!Number.isInteger(duration) || duration < 1 || duration > 14400) continue;
    if (apply) {
      await prisma.video.updateMany({
        where: {
          id: video.id,
          duration: null,
          source: 'UPLOAD',
          status: 'READY',
        },
        data: { duration },
      });
    }
    console.log(`${apply ? 'Updated' : 'Would update'} video ${video.id}: ${duration}s`);
  }
  console.log(`${videos.length} eligible videos; ${apply ? 'applied' : 'dry run'}`);
} finally {
  await Promise.all([ch.close(), prisma.$disconnect()]);
}
