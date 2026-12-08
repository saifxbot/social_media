import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import {
  fallbackMediaUrl,
  isLibraryVideoPath,
  isTieredPath,
  libraryMediaId,
  mediaIdForPath,
  parseRenditionPath,
  tieredPathFromUrl,
  tieredUrl,
} from '@/lib/media/tiering';
import { fileNameToUrl } from '@/lib/storage/fileNameToUrl';

const BASE = 'https://media.example-media.net';
const saved = { ...process.env };

beforeEach(() => {
  process.env.MEDIA_BASE_URL = `${BASE}/`;
  process.env.BUNNY_CDN_BASE = 'https://zone-one.b-cdn.net';
});
afterEach(() => {
  process.env = { ...saved };
});

test('tiered files are addressed as <media base>/<stored path>', () => {
  assert.equal(isTieredPath('media/1700-abc_720p.mp4'), true);
  assert.equal(isTieredPath('videos/1700-abc_720p.mp4'), false);
  // Client-supplied post paths must not reach the box with traversal or sub-folders.
  assert.equal(isTieredPath('media/../public_html/serve.php'), false);
  assert.equal(isTieredPath('media/sub/x.mp4'), false);
  assert.equal(isTieredPath('media/.htaccess'), false);
  assert.equal(tieredUrl('media/1700-abc_720p.mp4'), `${BASE}/media/1700-abc_720p.mp4`);
  delete process.env.MEDIA_BASE_URL;
  assert.equal(tieredUrl('media/1700-abc_720p.mp4'), null);
});

test('fileNameToUrl sends tiered videos to the media Worker and everything else to Bunny as before', () => {
  assert.equal(fileNameToUrl('media/1700-abc_720p.mp4'), `${BASE}/media/1700-abc_720p.mp4`);
  assert.equal(fileNameToUrl('videos/1700-abc_720p.mp4'), 'https://zone-one.b-cdn.net/videos/1700-abc_720p.mp4');
  assert.equal(
    fileNameToUrl('thumbnails/1700-abc_thumb.jpg'),
    'https://zone-one.b-cdn.net/thumbnails/1700-abc_thumb.jpg',
  );
  // The browser-side copy of the base URL works too.
  delete process.env.MEDIA_BASE_URL;
  process.env.NEXT_PUBLIC_MEDIA_BASE_URL = BASE;
  assert.equal(fileNameToUrl('media/x_480p.mp4'), `${BASE}/media/x_480p.mp4`);
});

test('the 720p -> 480p URL rewrite used by the feed players still lands on a tiered sibling', () => {
  const url = fileNameToUrl('media/1700-abc_720p.mp4')!;
  assert.equal(tieredPathFromUrl(url.replace('_720p', '_480p')), 'media/1700-abc_480p.mp4');
});

test('tieredPathFromUrl recognises only media Worker URLs', () => {
  assert.equal(tieredPathFromUrl(`${BASE}/media/a_720p.mp4?x=1`), 'media/a_720p.mp4');
  assert.equal(tieredPathFromUrl('https://zone-one.b-cdn.net/videos/a_720p.mp4'), null);
  assert.equal(tieredPathFromUrl(`${BASE}/v/a/1.mp4`), null);
  assert.equal(tieredPathFromUrl(`${BASE}/media/../x.mp4`), null);
  assert.equal(tieredPathFromUrl(undefined), null);
});

test('the fallback zone serves the same paths', () => {
  process.env.MEDIA_FALLBACK_BASE_URL = 'https://emergency.b-cdn.net/';
  assert.equal(fallbackMediaUrl(`${BASE}/media/a_720p.mp4?x=1`), 'https://emergency.b-cdn.net/media/a_720p.mp4');
  assert.equal(tieredPathFromUrl('https://emergency.b-cdn.net/media/a_720p.mp4'), 'media/a_720p.mp4');
  // Only media-domain URLs are retried there: a failing fallback URL isn't retried again.
  assert.equal(fallbackMediaUrl('https://emergency.b-cdn.net/media/a_720p.mp4'), null);
  assert.equal(fallbackMediaUrl('https://zone-one.b-cdn.net/videos/a_720p.mp4'), null);
  assert.equal(fallbackMediaUrl(`${BASE}/media/../serve.php`), null);
  delete process.env.MEDIA_FALLBACK_BASE_URL;
  assert.equal(fallbackMediaUrl(`${BASE}/media/a_720p.mp4`), null);
});

test('MEDIA_FAILOVER=on points new URLs at the fallback zone, off never does', () => {
  process.env.MEDIA_FALLBACK_BASE_URL = 'https://emergency.b-cdn.net';
  process.env.MEDIA_FAILOVER = 'on';
  assert.equal(fileNameToUrl('media/a_720p.mp4'), 'https://emergency.b-cdn.net/media/a_720p.mp4');
  assert.equal(tieredUrl('media/a_720p.mp4'), 'https://emergency.b-cdn.net/media/a_720p.mp4');
  assert.equal(fileNameToUrl('videos/a_720p.mp4'), 'https://zone-one.b-cdn.net/videos/a_720p.mp4');
  process.env.MEDIA_FAILOVER = 'off';
  assert.equal(fileNameToUrl('media/a_720p.mp4'), `${BASE}/media/a_720p.mp4`);
  // Nothing to fail over to without a fallback zone.
  delete process.env.MEDIA_FALLBACK_BASE_URL;
  process.env.MEDIA_FAILOVER = 'on';
  assert.equal(fileNameToUrl('media/a_720p.mp4'), `${BASE}/media/a_720p.mp4`);
});

test('media ids follow the stored path', () => {
  assert.equal(mediaIdForPath('media/1700000000000-3f2a_720p.mp4'), '1700000000000-3f2a_720p');
  assert.equal(mediaIdForPath('media/1700_my.video_480p.mp4'), '1700_my-video_480p');
  assert.throws(() => mediaIdForPath(`media/${'x'.repeat(200)}.mp4`));
});

test('parseRenditionPath finds the base of a 720p rendition in either folder', () => {
  assert.deepEqual(parseRenditionPath('videos/1700_clip_720p.mp4'), { folder: 'videos', base: '1700_clip' });
  assert.deepEqual(parseRenditionPath('media/1700_clip_720p.mp4'), { folder: 'media', base: '1700_clip' });
  assert.equal(parseRenditionPath('media/1700_clip_480p.mp4'), null);
  assert.equal(parseRenditionPath('posts/1700.mp4'), null);
});

const LIB = '6cf4504f-67bb-4e0f-abac-6692dcc8e2a6/videos/3cf15db4-571a-466b-86df-9290636b01b2/source.mp4';

test('library videos go through the media Worker only while library tiering is on', () => {
  // Off (the default): straight from the public site, as before.
  assert.equal(fileNameToUrl(LIB), `https://zone-one.b-cdn.net/${LIB}`);
  process.env.MEDIA_LIBRARY_TIERING = 'true';
  assert.equal(fileNameToUrl(LIB), `${BASE}/${LIB}`);
  // A full public-site URL stored in the database goes the same way.
  assert.equal(fileNameToUrl(`https://zone-one.b-cdn.net/${LIB}`), `${BASE}/${LIB}`);
  // Thumbnails and other files in the library folder stay on the public site.
  const thumb = LIB.replace('source.mp4', 'thumb.jpg');
  assert.equal(fileNameToUrl(thumb), `https://zone-one.b-cdn.net/${thumb}`);
  // The browser reads the NEXT_PUBLIC_ copy of the flag.
  delete process.env.MEDIA_LIBRARY_TIERING;
  process.env.NEXT_PUBLIC_MEDIA_LIBRARY_TIERING = 'true';
  assert.equal(fileNameToUrl(LIB), `${BASE}/${LIB}`);
});

test('library paths, their one Worker id, and their way back from a URL', () => {
  assert.equal(isLibraryVideoPath(LIB), true);
  assert.equal(isLibraryVideoPath('abc/videos/def/source.mp4'), false);
  assert.equal(isLibraryVideoPath(LIB.replace('source.mp4', 'source.php')), false);
  assert.equal(isLibraryVideoPath(`../${LIB}`), false);
  assert.equal(libraryMediaId(LIB), 'yt-3cf15db4-571a-466b-86df-9290636b01b2');
  assert.equal(libraryMediaId(LIB.toUpperCase().replace('.MP4', '.mp4')), 'yt-3cf15db4-571a-466b-86df-9290636b01b2');
  assert.equal(libraryMediaId(LIB.replace('source', 'audio')), 'yt-3cf15db4-571a-466b-86df-9290636b01b2-audio');
  assert.throws(() => libraryMediaId('media/x_720p.mp4'));

  assert.equal(tieredPathFromUrl(`${BASE}/${LIB}?t=1`), LIB);
  assert.equal(tieredPathFromUrl(`https://zone-one.b-cdn.net/${LIB}`), null); // played from the public site: not ours to report
  // A Worker URL that fails to load falls back to the public site (whose own fallback is Bunny zone two).
  assert.equal(fallbackMediaUrl(`${BASE}/${LIB}`), `https://zone-one.b-cdn.net/${LIB}`);
  assert.equal(fallbackMediaUrl(`https://zone-one.b-cdn.net/${LIB}`), null);
});
