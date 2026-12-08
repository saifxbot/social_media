import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import { fileNameToUrl } from '@/lib/storage/fileNameToUrl';
import {
  checkPublicSite,
  fallbackLibraryUrl,
  publicSiteDown,
  withLibraryFallback,
} from '@/lib/storage/libraryFallback';

const saved = { ...process.env };
const savedFetch = globalThis.fetch;
const LIBRARY = '25b72b62-b9f6-4808-902a-0424e5db9ba0/videos/5004d776-f77e-4ff3-9bfe-df92df0078a8/source.mp4';
const HOSTBRR = 'https://media.example.org';
const ZONE_TWO = 'https://examplepullzonetwo.b-cdn.net';

beforeEach(() => {
  process.env.BUNNY_CDN_BASE = HOSTBRR;
  process.env.BUNNY_LIBRARY_CDN_BASE = `${ZONE_TWO}/`;
  delete process.env.MEDIA_BASE_URL;
  delete process.env.NEXT_PUBLIC_MEDIA_BASE_URL;
  process.env.MEDIA_FAILOVER = 'off';
});

afterEach(() => {
  process.env = { ...saved };
  globalThis.fetch = savedFetch;
});

/** The public-site health check answers with `status` (or a network error). */
function siteAnswers(status: number | 'network error') {
  globalThis.fetch = (async () => {
    if (status === 'network error') throw new TypeError('fetch failed');
    return new Response(null, { status });
  }) as typeof fetch;
}

async function checks(n: number) {
  for (let i = 0; i < n; i += 1) {
    // eslint-disable-next-line no-await-in-loop -- sequential on purpose
    await checkPublicSite();
  }
}

test('library videos are served from HostBrr normally, even with pull zone two configured', () => {
  assert.equal(fileNameToUrl(LIBRARY), `${HOSTBRR}/${LIBRARY}`);
  assert.equal(fileNameToUrl('thumbnails/a.jpg'), `${HOSTBRR}/thumbnails/a.jpg`);
});

test('MEDIA_FAILOVER=on moves library URLs, and only those, to pull zone two', () => {
  process.env.MEDIA_FAILOVER = 'on';
  assert.equal(fileNameToUrl(LIBRARY), `${ZONE_TWO}/${LIBRARY}`);
  assert.equal(fileNameToUrl(`${HOSTBRR}/${LIBRARY}`), `${ZONE_TWO}/${LIBRARY}`);
  // Not library files: no Bunny copy, so they stay where they are (zone one is not used).
  assert.equal(fileNameToUrl('thumbnails/a.jpg'), `${HOSTBRR}/thumbnails/a.jpg`);
  assert.equal(fileNameToUrl('videos/1700-abc_720p.mp4'), `${HOSTBRR}/videos/1700-abc_720p.mp4`);
  assert.equal(fileNameToUrl('https://i.ytimg.com/vi/x/hqdefault.jpg'), 'https://i.ytimg.com/vi/x/hqdefault.jpg');
});

test('without pull zone two nothing changes, even when forced', () => {
  process.env.MEDIA_FAILOVER = 'on';
  delete process.env.BUNNY_LIBRARY_CDN_BASE;
  assert.equal(publicSiteDown(), false);
  assert.equal(fileNameToUrl(LIBRARY), `${HOSTBRR}/${LIBRARY}`);
  assert.equal(fallbackLibraryUrl(`${HOSTBRR}/${LIBRARY}`), null);
});

test('the browser retries a library video on pull zone two, never the other way round', () => {
  assert.equal(fallbackLibraryUrl(`${HOSTBRR}/${LIBRARY}`), `${ZONE_TWO}/${LIBRARY}`);
  assert.equal(fallbackLibraryUrl(`${ZONE_TWO}/${LIBRARY}`), null);
  assert.equal(fallbackLibraryUrl(`${HOSTBRR}/posts/clip.mp4`), null);
  assert.equal(fallbackLibraryUrl(`${HOSTBRR}.evil.test/${LIBRARY}`), null);
  assert.equal(fallbackLibraryUrl(null), null);
});

test('auto: switches after repeated Cloudflare failures, and back only after a healthy streak', async () => {
  process.env.MEDIA_FAILOVER = 'auto';
  siteAnswers(404); // a missing page is still Cloudflare answering
  await checks(5);
  assert.equal(publicSiteDown(), false);

  siteAnswers(522);
  await checks(2);
  assert.equal(publicSiteDown(), false, 'two failures are not enough');
  siteAnswers('network error');
  await checks(1);
  assert.equal(publicSiteDown(), true);
  assert.equal(withLibraryFallback(`${HOSTBRR}/${LIBRARY}`), `${ZONE_TWO}/${LIBRARY}`);

  siteAnswers(200);
  await checks(9);
  assert.equal(publicSiteDown(), true, 'nine good checks are not enough');
  await checks(1);
  assert.equal(publicSiteDown(), false);
});
