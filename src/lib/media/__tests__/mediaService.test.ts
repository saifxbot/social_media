import assert from 'node:assert/strict';
import { afterEach, beforeEach, mock, test } from 'node:test';
import { hostbrrDelete, hostbrrUpload } from '@/lib/media/hostbrrStorage';
import { isMediaTieringEnabled, registerLibraryVideo, registerMedia, reportTieredView } from '@/lib/media/mediaService';

const BASE = 'https://media.example-media.net';
const saved = { ...process.env };
const ENABLED_ENV = {
  MEDIA_TIERING_ENABLED: 'true',
  MEDIA_BASE_URL: BASE,
  MEDIA_API_KEY: 'test-key',
  HOSTBRR_SFTP_HOST: 'box.example',
  HOSTBRR_SFTP_USER: 'u',
  HOSTBRR_SFTP_HOST_FINGERPRINT: 'SHA256:abc',
  HOSTBRR_VAULT_DIR: 'domains/cold1/public_html/vault-0123456789abcdef0123',
};

function mockFetch(status = 200) {
  return mock.method(globalThis, 'fetch', async () => new Response('{}', { status }));
}

beforeEach(() => {
  Object.assign(process.env, ENABLED_ENV);
});
afterEach(() => {
  process.env = { ...saved };
  mock.restoreAll();
});

test('tiering is on only with the flag and every setting it needs', () => {
  assert.equal(isMediaTieringEnabled(), true);
  process.env.MEDIA_TIERING_ENABLED = 'false';
  assert.equal(isMediaTieringEnabled(), false);
  process.env.MEDIA_TIERING_ENABLED = 'true';
  delete process.env.HOSTBRR_VAULT_DIR;
  assert.equal(isMediaTieringEnabled(), false);
  // An unpinned SFTP host key would trust any server, so tiering stays off without one.
  process.env.HOSTBRR_VAULT_DIR = ENABLED_ENV.HOSTBRR_VAULT_DIR;
  delete process.env.HOSTBRR_SFTP_HOST_FINGERPRINT;
  assert.equal(isMediaTieringEnabled(), false);
});

test('SFTP refuses anything but a plain media/ file before connecting', async () => {
  for (const bad of ['media/../public_html/serve.php', 'media/sub/x.mp4', 'videos/x.mp4', '../x.mp4']) {
    // eslint-disable-next-line no-await-in-loop
    await assert.rejects(hostbrrDelete(bad), /Refusing to touch/);
    // eslint-disable-next-line no-await-in-loop
    await assert.rejects(hostbrrUpload([{ localPath: '/dev/null', remotePath: bad }]), /Refusing to touch/);
  }
});

test('registerMedia registers the file under its derived id with the API key', async () => {
  const fetch = mockFetch(201);
  await registerMedia('media/1700-abc_720p.mp4', {
    sizeBytes: 1234,
    durationSec: 61.5,
    publishedAt: new Date('2026-10-06T00:00:00Z'),
  });
  const [url, init] = fetch.mock.calls[0].arguments as [string, RequestInit];
  assert.equal(url, `${BASE}/api/videos/1700-abc_720p`);
  assert.equal(init.method, 'PUT');
  assert.equal((init.headers as Record<string, string>).authorization, 'Bearer test-key');
  assert.deepEqual(JSON.parse(init.body as string), {
    box: 'box1',
    path: 'media/1700-abc_720p.mp4',
    sizeBytes: 1234,
    durationSec: 61.5,
    publishedAt: '2026-10-06T00:00:00.000Z',
  });
});

test('registerMedia fails loudly so the upload can fall back to Bunny', async () => {
  mockFetch(400);
  await assert.rejects(
    registerMedia('media/x_720p.mp4', { sizeBytes: 1, durationSec: null, publishedAt: new Date() }),
    /refused/,
  );
});

test('reportTieredView forwards tiered playbacks only', async () => {
  const fetch = mockFetch();
  await reportTieredView('https://zone-one.b-cdn.net/videos/x_720p.mp4', 'user-1', 40);
  await reportTieredView(undefined, 'user-1', 40);
  assert.equal(fetch.mock.callCount(), 0);

  await reportTieredView(`${BASE}/media/x_720p.mp4`, 'user-1', 40);
  const [url, init] = fetch.mock.calls[0].arguments as [string, RequestInit];
  assert.equal(url, `${BASE}/api/views/report`);
  assert.deepEqual(JSON.parse(init.body as string), { path: 'media/x_720p.mp4', viewer: 'user-1', watchedSeconds: 40 });
});

test('reportTieredView never throws, so view tracking cannot break the calling endpoint', async () => {
  mock.method(globalThis, 'fetch', async () => {
    throw new TypeError('network down');
  });
  const warn = mock.method(console, 'warn', () => undefined);
  await reportTieredView(`${BASE}/media/x_720p.mp4`, 'user-1', 40);
  assert.equal(warn.mock.callCount(), 1);
});

const LIB = '6cf4504f-67bb-4e0f-abac-6692dcc8e2a6/videos/3cf15db4-571a-466b-86df-9290636b01b2/source.mp4';

test('a library video the Worker does not know is registered on its first report, then reported again', async () => {
  const answers = [404, 200];
  const fetch = mock.method(globalThis, 'fetch', async () => new Response('{}', { status: answers.shift() ?? 200 }));
  const registered: string[] = [];
  await reportTieredView(`${BASE}/${LIB}`, 'user-1', 3, {
    registerLibraryVideo: async (path) => {
      registered.push(path);
      return true;
    },
  });
  assert.deepEqual(registered, [LIB]);
  assert.equal(fetch.mock.callCount(), 2);
  for (const call of fetch.mock.calls) {
    const [url, init] = call.arguments as [string, RequestInit];
    assert.equal(url, `${BASE}/api/views/report`);
    assert.equal(JSON.parse(init.body as string).path, LIB);
  }
});

test('a known library video, or an unknown vault file, is never registered from a report', async () => {
  let registrations = 0;
  const options = {
    registerLibraryVideo: async () => {
      registrations += 1;
      return true;
    },
  };
  mockFetch(200);
  await reportTieredView(`${BASE}/${LIB}`, 'user-1', 40, options);
  mock.restoreAll();
  mockFetch(404);
  await reportTieredView(`${BASE}/media/x_720p.mp4`, 'user-1', 40, options);
  assert.equal(registrations, 0);
});

test('a library video is registered with ifAbsent under its one id on the library box', async () => {
  const fetch = mockFetch(201);
  assert.equal(
    await registerLibraryVideo(LIB, { sizeBytes: 5000, durationSec: 0, publishedAt: new Date('2025-03-01T00:00:00Z') }),
    true,
  );
  const [url, init] = fetch.mock.calls[0].arguments as [string, RequestInit];
  assert.equal(url, `${BASE}/api/videos/yt-3cf15db4-571a-466b-86df-9290636b01b2?ifAbsent=1`);
  assert.equal(init.method, 'PUT');
  assert.deepEqual(JSON.parse(init.body as string), {
    box: 'library',
    path: LIB,
    sizeBytes: 5000,
    durationSec: null,
    publishedAt: '2025-03-01T00:00:00.000Z',
  });
});
