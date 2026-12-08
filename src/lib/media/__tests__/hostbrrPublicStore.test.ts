import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import { bunnyDelete, bunnyUploadBuffer } from '@/lib/bunny';
import { assertPublicPath, isHostbrrPublicStoreEnabled } from '@/lib/storage/hostbrrPublicStore';

const saved = { ...process.env };
const savedFetch = globalThis.fetch;

function enableHostbrr() {
  process.env.HOSTBRR_PUBLIC_DIR = 'domains/media.example.org/public_html';
  process.env.HOSTBRR_SFTP_HOST = '127.0.0.1';
  process.env.HOSTBRR_SFTP_USER = 'test';
  process.env.HOSTBRR_SFTP_HOST_FINGERPRINT = 'SHA256:test';
  process.env.BUNNY_CDN_BASE = 'https://media.example.org';
}

beforeEach(() => {
  delete process.env.HOSTBRR_PUBLIC_DIR;
  // Any call into Bunny storage fails the test.
  globalThis.fetch = (async () => {
    throw new Error('Bunny storage must not be called');
  }) as typeof fetch;
});
afterEach(() => {
  process.env = { ...saved };
  globalThis.fetch = savedFetch;
});

test('public paths keep the Bunny layout and allowed file types', () => {
  assert.equal(assertPublicPath('posts/1700-abc.jpg'), 'posts/1700-abc.jpg');
  assert.equal(assertPublicPath('/thumbnails/1700-abc_thumb.jpg'), 'thumbnails/1700-abc_thumb.jpg');
  assert.equal(assertPublicPath('business-pages/docs/national-id-1-x.pdf'), 'business-pages/docs/national-id-1-x.pdf');
  assert.equal(assertPublicPath('videos/1700-abc_720p.mp4'), 'videos/1700-abc_720p.mp4');
});

test('anything the web server could run, or that escapes the folder, is refused', () => {
  for (const bad of [
    'posts/shell.php',
    'posts/x.phtml',
    'posts/.htaccess',
    'posts/../../index.php',
    '../secret.jpg',
    'posts//x.jpg',
    'posts/x.jpg/',
    'posts/x y.jpg',
    'posts/x.html',
    'media/1700-abc_720p.mp4', // the tiering vault's namespace
    '',
  ]) {
    assert.throws(() => assertPublicPath(bad), /Refusing/, bad);
  }
});

test('the HostBrr store is used only when its folder and SFTP settings are all set', () => {
  assert.equal(isHostbrrPublicStoreEnabled(), false);
  enableHostbrr();
  assert.equal(isHostbrrPublicStoreEnabled(), true);
  delete process.env.HOSTBRR_SFTP_HOST_FINGERPRINT;
  assert.equal(isHostbrrPublicStoreEnabled(), false);
});

test('with HostBrr enabled, uploads and deletes never reach Bunny storage', async () => {
  enableHostbrr();
  // An unsafe path is refused by the HostBrr store before any connection (fetch would throw otherwise).
  await assert.rejects(bunnyUploadBuffer(Buffer.from('x'), 'posts/shell.php'), /Refusing/);
  await assert.rejects(bunnyDelete('posts/../index.php'), /Refusing/);
});
