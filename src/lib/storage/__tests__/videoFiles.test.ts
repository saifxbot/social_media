import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import { fallbackMediaUrl } from '@/lib/media/tiering';
import { buildBunnyUrl, publicFileBase } from '@/lib/storage/bunnyCdn';
import { fileNameToUrl } from '@/lib/storage/fileNameToUrl';
import { libraryPathOf } from '@/lib/storage/libraryFallback';
import { isVideoFile, videoFilesBaseUrl } from '@/lib/storage/videoFiles';

const saved = { ...process.env };
const PUBLIC = 'https://media.example.org';
const FILES = 'https://files.example.org';
const LIBRARY = '25b72b62-b9f6-4808-902a-0424e5db9ba0/videos/5004d776-f77e-4ff3-9bfe-df92df0078a8/source.mp4';

beforeEach(() => {
  process.env.BUNNY_CDN_BASE = PUBLIC;
  process.env.VIDEO_FILES_BASE_URL = `${FILES}/`;
  delete process.env.NEXT_PUBLIC_VIDEO_FILES_BASE_URL;
  delete process.env.NEXT_PUBLIC_BUNNY_CDN_BASE;
  delete process.env.BUNNY_LIBRARY_CDN_BASE;
  delete process.env.NEXT_PUBLIC_BUNNY_LIBRARY_CDN_BASE;
  delete process.env.MEDIA_BASE_URL;
  delete process.env.NEXT_PUBLIC_MEDIA_BASE_URL;
  delete process.env.MEDIA_LIBRARY_TIERING;
  process.env.MEDIA_FAILOVER = 'off';
});
afterEach(() => {
  process.env = { ...saved };
});

test('isVideoFile goes by the extension, ignoring query, hash and case', () => {
  for (const name of ['a.mp4', 'a.M4V', 'x/y/a.mov', 'a.webm', 'a.mkv', 'a.3gp', `${PUBLIC}/v/a.mp4?t=1#x`]) {
    assert.equal(isVideoFile(name), true, name);
  }
  for (const name of ['a.jpg', 'a.mp4.jpg', 'mp4', 'a.mp4x', 'a.png?file=b.mp4', 'a.jpg#b.mp4', '', 'videos/clip']) {
    assert.equal(isVideoFile(name), false, name);
  }
});

test('videoFilesBaseUrl reads the server var first, then the public one, trimmed; empty is null', () => {
  assert.equal(videoFilesBaseUrl(), FILES);
  process.env.VIDEO_FILES_BASE_URL = '  ';
  assert.equal(videoFilesBaseUrl(), null);
  process.env.NEXT_PUBLIC_VIDEO_FILES_BASE_URL = ' https://browser.example.org// ';
  assert.equal(videoFilesBaseUrl(), 'https://browser.example.org');
  delete process.env.NEXT_PUBLIC_VIDEO_FILES_BASE_URL;
  delete process.env.VIDEO_FILES_BASE_URL;
  assert.equal(videoFilesBaseUrl(), null);
});

test('videos are built on the video files base, images on the public site', () => {
  assert.equal(buildBunnyUrl('videos/a_720p.mp4'), `${FILES}/videos/a_720p.mp4`);
  assert.equal(buildBunnyUrl(LIBRARY), `${FILES}/${LIBRARY}`);
  assert.equal(buildBunnyUrl('thumbnails/a.jpg'), `${PUBLIC}/thumbnails/a.jpg`);
  // A bare file name is post media: it keeps the posts/ folder, on the host its type calls for.
  assert.equal(buildBunnyUrl('clip.mp4'), `${FILES}/posts/clip.mp4`);
  assert.equal(buildBunnyUrl('pic.jpg'), `${PUBLIC}/posts/pic.jpg`);
  assert.equal(fileNameToUrl('videos/a_720p.mp4'), `${FILES}/videos/a_720p.mp4`);
  assert.equal(publicFileBase('a.mp4'), FILES);
  assert.equal(publicFileBase('a.jpg'), PUBLIC);
});

test('without the variable everything stays on the public site', () => {
  delete process.env.VIDEO_FILES_BASE_URL;
  assert.equal(buildBunnyUrl('videos/a_720p.mp4'), `${PUBLIC}/videos/a_720p.mp4`);
  assert.equal(fileNameToUrl(`${PUBLIC}/videos/a.mp4`), `${PUBLIC}/videos/a.mp4`);
  assert.equal(publicFileBase('a.mp4'), PUBLIC);
});

test('a stored full public-site video URL moves to the video base, an image URL does not', () => {
  assert.equal(fileNameToUrl(`${PUBLIC}/videos/a.mp4?x=1`), `${FILES}/videos/a.mp4?x=1`);
  assert.equal(fileNameToUrl(`${PUBLIC}/thumbnails/a.jpg`), `${PUBLIC}/thumbnails/a.jpg`);
  // Other hosts are never touched.
  assert.equal(fileNameToUrl('https://other.example.net/videos/a.mp4'), 'https://other.example.net/videos/a.mp4');
  // Already on the video base: unchanged.
  assert.equal(fileNameToUrl(`${FILES}/videos/a.mp4`), `${FILES}/videos/a.mp4`);
});

test('a library path is recognised on both the public site and the video base', () => {
  assert.equal(libraryPathOf(`${PUBLIC}/${LIBRARY}`), LIBRARY);
  assert.equal(libraryPathOf(`${FILES}/${LIBRARY}`), LIBRARY);
  assert.equal(libraryPathOf(`${FILES}/videos/a.mp4`), null);
  assert.equal(libraryPathOf(`https://other.example.net/${LIBRARY}`), null);
  delete process.env.VIDEO_FILES_BASE_URL;
  assert.equal(libraryPathOf(`${FILES}/${LIBRARY}`), null);
});

test('with library tiering on, a stored library URL on either base goes through the Worker', () => {
  process.env.MEDIA_BASE_URL = 'https://worker.example.org';
  process.env.MEDIA_LIBRARY_TIERING = 'true';
  assert.equal(fileNameToUrl(`${PUBLIC}/${LIBRARY}`), `https://worker.example.org/${LIBRARY}`);
  assert.equal(fileNameToUrl(`${FILES}/${LIBRARY}`), `https://worker.example.org/${LIBRARY}`);
});

test('a library video that fails on the Worker falls back to the video base, else the public site', () => {
  process.env.MEDIA_BASE_URL = 'https://worker.example.org';
  assert.equal(fallbackMediaUrl(`https://worker.example.org/${LIBRARY}`), `${FILES}/${LIBRARY}`);
  delete process.env.VIDEO_FILES_BASE_URL;
  assert.equal(fallbackMediaUrl(`https://worker.example.org/${LIBRARY}`), `${PUBLIC}/${LIBRARY}`);
});
