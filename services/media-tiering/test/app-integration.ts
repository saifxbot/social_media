/*
 * App-side half of the end-to-end test (run by test/e2e-local.sh from the repository root):
 * the Next.js app's own media modules against a real SFTP server sharing the vault with the
 * LiteSpeed gate, and the media Worker under `wrangler dev`.
 *
 *   npx tsx services/media-tiering/test/app-integration.ts <video.mp4>
 *
 * Reads the same environment the app does (MEDIA_*, HOSTBRR_SFTP_*), plus WORKER_API_KEY.
 */
import { createHash } from 'crypto';
import fs from 'fs';
import http from 'http';
import type { AddressInfo } from 'net';
import { hostbrrUpload } from '@/lib/media/hostbrrStorage';
import { deleteTieredMedia, isMediaTieringEnabled, registerMedia, reportTieredView } from '@/lib/media/mediaService';
import { checkMediaWorker, mediaBaseUrl, mediaIdForPath, tieredPathFromUrl } from '@/lib/media/tiering';
import { fileNameToUrl } from '@/lib/storage/fileNameToUrl';
import { uploadRenditions } from '@/lib/videoProcessor';
import { VIDEO_RENDITIONS } from '@/lib/videoQuality';

const source = process.argv[2];
if (!source) throw new Error('usage: app-integration.ts <video.mp4>');
const want = sha(fs.readFileSync(source));
let failures = 0;

function sha(data: Uint8Array): string {
  return createHash('sha256').update(data).digest('hex').slice(0, 16);
}
function check(what: string, actual: unknown, expected: unknown) {
  const ok = actual === expected;
  if (!ok) failures++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${what.padEnd(58)} ${ok ? String(actual) : `got "${String(actual)}", want "${String(expected)}"`}`);
}
async function api(path: string, init: RequestInit = {}) {
  return fetch(`${mediaBaseUrl()}${path}`, {
    ...init,
    headers: { authorization: `Bearer ${process.env.MEDIA_API_KEY}`, 'content-type': 'application/json' },
  });
}
async function tier(path: string): Promise<string> {
  return ((await (await api(`/api/videos/${mediaIdForPath(path)}`)).json()) as { tier?: string }).tier ?? 'missing';
}
async function waitTier(path: string, want: string, seconds = 90): Promise<string> {
  let current = '';
  for (let i = 0; i < seconds; i++) {
    current = await tier(path);
    if (current === want) break;
    await new Promise((r) => setTimeout(r, 1000));
  }
  return current;
}
/** Follows the media router's redirect and returns where it pointed plus the body's hash. */
async function play(url: string): Promise<{ location: string; status: number; hash: string }> {
  const redirect = await fetch(url, { redirect: 'manual' });
  const location = redirect.headers.get('location') ?? '';
  if (redirect.status !== 302) return { location, status: redirect.status, hash: '' };
  const res = await fetch(location);
  return { location, status: res.status, hash: sha(new Uint8Array(await res.arrayBuffer())) };
}

/**
 * Watching as the players report it through /api/media/views: when playback starts, then
 * `seconds` of real time later with `seconds` watched (the Worker credits no more than that).
 */
async function watch(url: string, viewers: string[], seconds: number) {
  await Promise.all(viewers.map((viewer) => reportTieredView(url, viewer, 0)));
  await new Promise((r) => setTimeout(r, seconds * 1000 + 300));
  await Promise.all(viewers.map((viewer) => reportTieredView(url, viewer, seconds)));
}

/**
 * Stand-in for the Bunny emergency pull zone: forwards requests to the HostBrr box with the
 * X-Origin-Verify header that the zone's edge rule adds.
 */
async function emergencyZone(): Promise<{ url: string; close: () => void }> {
  const server = http.createServer(async (req, res) => {
    const upstream = await fetch(`${process.env.E2E_GATE}${req.url}`, {
      method: req.method,
      headers: { 'x-origin-verify': process.env.E2E_ORIGIN_SECRET ?? '', ...(req.headers.range ? { range: req.headers.range } : {}) },
    });
    const pass = ['content-type', 'content-length', 'content-range', 'accept-ranges'];
    res.writeHead(upstream.status, Object.fromEntries(pass.flatMap((h) => (upstream.headers.has(h) ? [[h, upstream.headers.get(h)!]] : []))));
    res.end(Buffer.from(await upstream.arrayBuffer()));
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, close: () => server.close() };
}

async function main() {
  const p720 = VIDEO_RENDITIONS.find((r) => r.label === '720p')!;
  const base = `e2e-app-${Date.now()}`;

  console.log('\n## 11. App: a new upload goes to HostBrr over SFTP and is registered');
  check('MEDIA_TIERING_ENABLED with all settings', isMediaTieringEnabled(), true);
  const [stored] = await uploadRenditions([p720], [source], base, 20);
  check('stored path', stored.remotePath, `media/${base}_720p.mp4`);
  check('CDN URL is the media Worker', stored.cdn, `${mediaBaseUrl()}/media/${base}_720p.mp4`);
  check('fileNameToUrl(stored path)', fileNameToUrl(stored.remotePath), stored.cdn);
  const first = await play(stored.cdn);
  check('media router answers from HostBrr (still cold)', new URL(first.location).pathname, `/v/${stored.remotePath}`);
  check('bytes through router + HostBrr match the master', first.hash, want);
  check('nobody has watched it yet: stays on HostBrr', await tier(stored.remotePath), 'cold');
  await watch(stored.cdn, ['user-0'], 5);
  check('one viewer: still on HostBrr', await tier(stored.remotePath), 'cold');
  await watch(stored.cdn, ['user-1', 'user-2'], 5);
  check('its third meaningful viewer copies it to R2', await waitTier(stored.remotePath, 'hot'), 'hot');
  const hot = await play(stored.cdn);
  check('media router now answers from R2', new URL(hot.location).pathname, `/v/${mediaIdForPath(stored.remotePath)}/1.mp4`);
  check('bytes from R2 match the master', hot.hash, want);

  console.log('\n## 12. App: watch time reported by the players promotes an older video');
  const older = `media/${base}-old_720p.mp4`;
  const [size] = await hostbrrUpload([{ localPath: source, remotePath: older }]);
  await registerMedia(older, { sizeBytes: size, durationSec: 20, publishedAt: new Date('2020-01-01T00:00:00Z') });
  check('registered with an old publish date: cold', await tier(older), 'cold');
  const olderUrl = fileNameToUrl(older)!;
  // 5 s of a 20 s video each: meaningful (20% rule) but only 0.25x the file streamed per viewer,
  // so the views rule, not the bandwidth rule, decides here.
  await watch(olderUrl, ['user-1', 'user-2'], 5);
  await watch(olderUrl, ['user-1'], 5); // the same person again
  await reportTieredView('https://zone-one.b-cdn.net/videos/x_720p.mp4', 'user-3', 5); // not tiered: ignored
  check('two distinct viewers: still cold', await tier(older), 'cold');
  await watch(olderUrl, ['ip:anonymous-hash'], 5);
  check('third viewer: promoted', await waitTier(older, 'hot'), 'hot');

  console.log('\n## 13. App: if the media Worker stops answering, videos come from the Bunny emergency zone');
  const zone = await emergencyZone();
  const workerUrl = mediaBaseUrl()!;
  process.env.MEDIA_FALLBACK_BASE_URL = zone.url;
  await checkMediaWorker();
  check('Worker answering: URLs on the media domain', fileNameToUrl(older), `${workerUrl}/${older}`);
  process.env.MEDIA_BASE_URL = 'http://127.0.0.1:9'; // nothing answers there
  await checkMediaWorker();
  await checkMediaWorker();
  check('2 failed health checks: no switch yet', fileNameToUrl(older), `http://127.0.0.1:9/${older}`);
  await checkMediaWorker();
  check('3 failed health checks: URLs on the emergency zone', fileNameToUrl(older), `${zone.url}/${older}`);
  const pulled = await fetch(`${zone.url}/${older}`);
  check('emergency zone serves the master, pulled from HostBrr', sha(new Uint8Array(await pulled.arrayBuffer())), want);
  check('Range request through it', (await fetch(`${zone.url}/${older}`, { headers: { range: 'bytes=0-99' } })).status, 206);
  check('its URLs map back to the same file for watch time', tieredPathFromUrl(`${zone.url}/${older}`), older);
  process.env.MEDIA_BASE_URL = workerUrl;
  for (let i = 0; i < 9; i += 1) await checkMediaWorker();
  check('9 good checks: still on the emergency zone', fileNameToUrl(older), `${zone.url}/${older}`);
  await checkMediaWorker();
  check('10 good checks: back on the media domain', fileNameToUrl(older), `${workerUrl}/${older}`);
  process.env.MEDIA_FAILOVER = 'on';
  check('MEDIA_FAILOVER=on forces the emergency zone (drills)', fileNameToUrl(older), `${zone.url}/${older}`);
  delete process.env.MEDIA_FAILOVER;
  delete process.env.MEDIA_FALLBACK_BASE_URL;
  zone.close();

  console.log('\n## 14. App: deleting a video removes it everywhere');
  await deleteTieredMedia(older);
  check('media Worker forgot it', (await api(`/api/videos/${mediaIdForPath(older)}`)).status, 404);
  check('media URL now 404s', (await fetch(olderUrl, { redirect: 'manual' })).status, 404);
  const gone = await fetch(`${process.env.E2E_GATE}/media/${older.slice('media/'.length)}`, {
    headers: { 'x-origin-verify': process.env.E2E_ORIGIN_SECRET ?? '' },
  });
  check('master deleted from HostBrr', gone.status, 404);

  console.log('\n## 15. App: SFTP refuses a server with the wrong host key');
  process.env.HOSTBRR_SFTP_HOST_FINGERPRINT = 'SHA256:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';
  const refused = await hostbrrUpload([{ localPath: source, remotePath: `media/${base}-x.mp4` }]).then(
    () => 'uploaded',
    () => 'refused',
  );
  check('upload with a mismatched fingerprint', refused, 'refused');

  if (failures > 0) {
    console.log(`\n${failures} app check(s) failed`);
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
