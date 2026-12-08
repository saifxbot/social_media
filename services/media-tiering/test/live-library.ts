/*
 * Live check of first-watch registration for the YouTube library, run from your machine before
 * deploying the app: the app's own media code (URL building, view reports, registration with its
 * Redis lock) against the deployed media Worker, a library video from your database and the
 * real HostBrr public site. Nothing is written to your database.
 *
 *   npx tsx services/media-tiering/test/live-library.ts               # picks a small library video
 *   npx tsx services/media-tiering/test/live-library.ts --video-id 42  # or this one
 *
 * Needs, from .env.local / .env: MEDIA_BASE_URL, MEDIA_API_KEY, DATABASE_URL (a database that
 * holds library videos), REDIS_QUEUE_URL (local Redis) and BUNNY_CDN_BASE (the public site;
 * VIDEO_FILES_BASE_URL, when set, is where the final sha comparison fetches the HostBrr file).
 * The Worker must already be deployed with the "library" box. Takes about 2 minutes plus the
 * copy to R2. The video stays registered (and hot until 30 days without views), as after a
 * real first watch.
 */
import '../../../scripts/hostbrr-migration/env';
import { createHash, randomUUID } from 'crypto';
import { ensureLibraryVideoRegistered } from '@/lib/media/libraryRegistration';
import { registerLibraryVideo, reportTieredView } from '@/lib/media/mediaService';
import { isLibraryVideoPath, libraryMediaId, mediaBaseUrl, tieredPathFromUrl } from '@/lib/media/tiering';
import { prisma } from '@/lib/prisma';
import { getRedisQueue } from '@/lib/redis/redisQueue';
import { fileNameToUrl } from '@/lib/storage/fileNameToUrl';

process.env.MEDIA_LIBRARY_TIERING = 'true'; // as the app will run with it on

let failures = 0;
function check(what: string, actual: unknown, expected: unknown) {
  const ok = actual === expected;
  if (!ok) failures += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${what.padEnd(64)} ${ok ? String(actual) : `got "${String(actual)}", want "${String(expected)}"`}`);
}
const sleep = (ms: number) =>
  new Promise((r) => {
    setTimeout(r, ms);
  });
async function api(path: string, init: RequestInit = {}) {
  return fetch(`${mediaBaseUrl()}${path}`, {
    ...init,
    headers: { authorization: `Bearer ${process.env.MEDIA_API_KEY}`, 'content-type': 'application/json' },
  });
}
async function status(id: string): Promise<{ http: number; tier?: string; viewersInWindow?: number; r2Key?: string; lastError?: string }> {
  const res = await api(`/api/videos/${id}`);
  return { http: res.status, ...(res.ok ? ((await res.json()) as object) : {}) };
}
async function sha(url: string): Promise<string> {
  const res = await fetch(url);
  return createHash('sha256').update(new Uint8Array(await res.arrayBuffer())).digest('hex').slice(0, 16);
}

async function pickVideo(): Promise<{ id: number; path: string; size: number }> {
  const arg = process.argv.indexOf('--video-id');
  const rows =
    arg > 0
      ? await prisma.$queryRaw<Array<{ id: number; originalFile: string; fileSize: bigint | null }>>`
          SELECT id, "originalFile", "fileSize" FROM "Video" WHERE id = ${Number(process.argv[arg + 1])}`
      : // A small one keeps the copy quick (files over 64 MB are copied in parts).
        await prisma.$queryRaw<Array<{ id: number; originalFile: string; fileSize: bigint | null }>>`
          SELECT id, "originalFile", "fileSize" FROM "Video"
          WHERE "originalFile" ~* '^[0-9a-f-]{36}/videos/[0-9a-f-]{36}/[A-Za-z0-9-]+\\.(mp4|m4v|mov|webm|mkv)$'
            AND "fileSize" BETWEEN 1000000 AND 50000000
          ORDER BY random() LIMIT 20`;
  for (const row of rows) {
    if (!isLibraryVideoPath(row.originalFile)) continue;
    // eslint-disable-next-line no-await-in-loop
    if ((await status(libraryMediaId(row.originalFile))).http === 404) {
      return { id: row.id, path: row.originalFile, size: Number(row.fileSize ?? 0) };
    }
  }
  throw new Error(
    'No unregistered library video found in this database (DATABASE_URL). Point it at a database with the YouTube library, or pass --video-id.',
  );
}

async function main() {
  for (const name of ['MEDIA_BASE_URL', 'MEDIA_API_KEY', 'DATABASE_URL', 'BUNNY_CDN_BASE']) {
    if (!process.env[name]) throw new Error(`${name} is not set`);
  }
  const base = mediaBaseUrl()!;
  const video = await pickVideo();
  const id = libraryMediaId(video.path);
  console.log(`Video ${video.id}: ${video.path} (${(video.size / 1e6).toFixed(1)} MB), Worker id ${id}\n`);

  // 1. The app sends library videos through the Worker; the Worker streams them from the library box.
  const url = fileNameToUrl(video.path)!;
  check('app URL goes through the media Worker', url, `${base}/${video.path}`);
  check('browser report maps the URL back to the path', tieredPathFromUrl(url), video.path);
  const before = await fetch(url, { redirect: 'manual' });
  check('unregistered: Worker redirects (302)', before.status, 302);
  check('unregistered: to the file on the library box', new URL(before.headers.get('location') ?? '').pathname, `/${video.path}`);
  check('unregistered: Worker wrote nothing (not registered)', (await status(id)).http, 404);

  // 2. First watch: 5 viewers' first reports at the same moment register the video exactly once.
  const viewers = Array.from({ length: 5 }, () => `live-test-${randomUUID()}`);
  let registrations = 0;
  const options = {
    registerLibraryVideo: async (path: string) => {
      const registered = await ensureLibraryVideoRegistered(path);
      if (registered) registrations += 1;
      return registered;
    },
  };
  await Promise.all(viewers.map((viewer) => reportTieredView(url, viewer, 2, options)));
  check('5 simultaneous first reports registered it once', registrations, 1);
  const registered = await status(id);
  check('registered, cold (served from HostBrr)', `${registered.http} ${registered.tier}`, '200 cold');
  check('registering again changes nothing (ifAbsent)', await registerLibraryVideo(video.path, { sizeBytes: 1, durationSec: null, publishedAt: new Date() }), true);
  const sizeAfter = (await (await api(`/api/videos/${id}`)).json()) as { sizeBytes: number };
  check('size not overwritten by the second registration', sizeAfter.sizeBytes, video.size || sizeAfter.sizeBytes);

  // 3. Three viewers watch 35 s each (sessions opened now, real time must pass).
  const three = viewers.slice(0, 3);
  for (const viewer of three) await reportTieredView(url, viewer, 2, options); // eslint-disable-line no-await-in-loop
  console.log('\n...waiting 40 s of real time, as the Worker caps watching by elapsed time');
  await sleep(40_000);
  for (const [i, viewer] of three.entries()) {
    await reportTieredView(url, viewer, 35, options); // eslint-disable-line no-await-in-loop
    const s = await status(id); // eslint-disable-line no-await-in-loop
    console.log(`      viewer ${i + 1}: ${s.viewersInWindow}/3 viewers, tier ${s.tier}`);
  }

  // 4. Copied to R2 and served from there.
  let hot = await status(id);
  for (let i = 0; i < 180 && hot.tier !== 'hot' && !hot.lastError; i++) {
    await sleep(5_000); // eslint-disable-line no-await-in-loop
    hot = await status(id); // eslint-disable-line no-await-in-loop
  }
  check('third viewer: copied to R2 (tier hot)', hot.tier, 'hot');
  if (hot.lastError) console.log(`      lastError: ${hot.lastError}`);
  const after = await fetch(url, { redirect: 'manual' });
  const location = after.headers.get('location') ?? '';
  check('now served from R2 (Worker /v/ URL)', location.startsWith(`${base}/v/`), true);
  if (hot.tier === 'hot') {
    check('R2 copy identical to the HostBrr file (sha256)', await sha(location), await sha(`${(process.env.VIDEO_FILES_BASE_URL || process.env.BUNNY_CDN_BASE!).replace(/\/+$/, '')}/${video.path}`));
  }

  console.log(failures ? `\n${failures} CHECK(S) FAILED` : '\nALL CHECKS PASSED');
}

main()
  .catch((err) => {
    failures += 1;
    console.error(`\nERROR: ${err instanceof Error ? err.message : err}`);
  })
  .finally(async () => {
    await prisma.$disconnect().catch(() => undefined);
    getRedisQueue().disconnect();
    process.exit(failures ? 1 : 0);
  });
