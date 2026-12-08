/**
 * One-off backfill: create `Video` rows for active posts whose videos were never synced.
 *
 * /api/videos used to do this inside the request once a minute. Post writes now sync their own
 * videos (src/lib/videos/syncPostVideos.ts), so run this once after deploying to catch up on
 * anything created before that change. Safe to re-run: synced files are skipped.
 *
 *   npx tsx scripts/backfill-post-videos.ts
 */
import { config } from 'dotenv';
config({ path: '.env' });
config({ path: '.env.local' });

async function main() {
  // Import after dotenv so the shared Prisma client sees DATABASE_URL.
  const { syncAllMissingPostVideos, backfillPostVideoRenditions } = await import('../src/lib/videos/syncPostVideos');
  const started = Date.now();
  const { scanned, failed } = await syncAllMissingPostVideos();
  console.log(`Synced ${scanned - failed}/${scanned} post videos in ${Date.now() - started} ms (${failed} failed).`);

  const extra = await backfillPostVideoRenditions();
  console.log(`Checked 1080p/360p renditions for ${extra.scanned} post videos (${extra.failed} failed).`);
  process.exit(failed + extra.failed > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error('Backfill failed:', err);
  process.exit(1);
});
