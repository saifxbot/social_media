import { createHash } from 'crypto';
import { headers } from 'next/headers';
import { getServerUser } from '@/lib/getServerUser';
import { ensureLibraryVideoRegistered } from '@/lib/media/libraryRegistration';
import { reportTieredView } from '@/lib/media/mediaService';
import { anonymousViewer, isFromAnotherOrigin, readViewReport } from '@/lib/media/viewReports';
import { getRedisQueue } from '@/lib/redis/redisQueue';

/** Reports per user or IP per minute; a playing video sends about 6 in its first minute. */
const REPORTS_PER_MINUTE = 60;

/**
 * At most REPORTS_PER_MINUTE per viewer in each calendar minute. Counting is one atomic INCR
 * per request, and without Redis nothing is accepted: reports decide what is copied to R2.
 */
async function withinRateLimit(viewer: string): Promise<boolean> {
  try {
    const key = `ratelimit:media-view:${viewer}:${Math.floor(Date.now() / 60_000)}`;
    const [[, count]] = (await getRedisQueue().multi().incr(key).expire(key, 120).exec()) as [[unknown, number]];
    return count <= REPORTS_PER_MINUTE;
  } catch {
    return false;
  }
}

/**
 * Watch time for videos served through the media domain, reported by every player
 * (`src/lib/media/mediaWatcher.ts`) for logged-in and anonymous viewers alike. It goes to the
 * media Worker, which caps it by real elapsed time and per-viewer limits and decides from it
 * which videos to copy to R2. Only the app's own pages may report.
 */
export async function POST(req: Request) {
  const headersList = await headers();
  if (isFromAnotherOrigin(headersList)) return new Response(null, { status: 403 });

  const report = await readViewReport(req);
  if (!report) return new Response(null, { status: 400 });

  const [user] = await getServerUser();
  const network = anonymousViewer(headersList, process.env.MEDIA_CLIENT_IP_HEADER);
  const viewer = user?.id ?? `ip:${createHash('sha256').update(network).digest('hex')}`;
  if (!(await withinRateLimit(viewer))) return new Response(null, { status: 429 });

  // A library video's first watch registers it with the media Worker (once; see libraryRegistration).
  await reportTieredView(report.src, viewer, report.watchedSeconds, {
    registerLibraryVideo: ensureLibraryVideoRegistered,
  });
  return new Response(null, { status: 204 });
}
