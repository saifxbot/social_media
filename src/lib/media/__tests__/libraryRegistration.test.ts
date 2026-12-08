import assert from 'node:assert/strict';
import { afterEach, mock, test } from 'node:test';
import { ensureLibraryVideoRegistered, type LibraryRegistrationDeps } from '@/lib/media/libraryRegistration';

const LIB = '6cf4504f-67bb-4e0f-abac-6692dcc8e2a6/videos/3cf15db4-571a-466b-86df-9290636b01b2/source.mp4';
const KEY = 'media:library-register:yt-3cf15db4-571a-466b-86df-9290636b01b2';

afterEach(() => mock.restoreAll());

/** In-memory claims (like Redis SET NX EX) and a recording Worker. */
function fakes(
  video: { fileSize: bigint | null; duration: number | null } | null = { fileSize: BigInt(5000), duration: 120 },
) {
  const claims = new Map<string, number>();
  const registrations: Array<{ path: string; sizeBytes: number; durationSec: number | null }> = [];
  const retries: number[] = [];
  let workerAnswers = true;
  const deps: LibraryRegistrationDeps = {
    async claim(key, seconds) {
      if (claims.has(key)) return false;
      claims.set(key, seconds);
      return true;
    },
    async retryAfter(key, seconds) {
      claims.set(key, seconds);
      retries.push(seconds);
    },
    async findVideo() {
      await new Promise((r) => {
        setTimeout(r, 5);
      }); // a real query takes a moment: lets concurrent calls overlap
      return video && { ...video, createdAt: new Date('2025-03-01T00:00:00Z') };
    },
    async fileSize() {
      return 7777;
    },
    async register(path, file) {
      registrations.push({ path, sizeBytes: file.sizeBytes, durationSec: file.durationSec });
      return workerAnswers;
    },
  };
  return {
    deps,
    claims,
    registrations,
    retries,
    failWorker() {
      workerAnswers = false;
    },
  };
}

test('registers a library video once, with its size, duration and publish date', async () => {
  const f = fakes();
  assert.equal(await ensureLibraryVideoRegistered(LIB, f.deps), true);
  assert.deepEqual(f.registrations, [{ path: LIB, sizeBytes: 5000, durationSec: 120 }]);
  assert.equal(f.claims.get(KEY), 600);
});

test('many viewers opening the same video at once cost one registration', async () => {
  const f = fakes();
  const results = await Promise.all(Array.from({ length: 20 }, () => ensureLibraryVideoRegistered(LIB, f.deps)));
  assert.equal(f.registrations.length, 1);
  assert.equal(results.filter(Boolean).length, 1);
});

test('a path that is not one of our videos is not registered (and not looked up again for a while)', async () => {
  const f = fakes(null);
  assert.equal(await ensureLibraryVideoRegistered(LIB, f.deps), false);
  assert.equal(await ensureLibraryVideoRegistered(LIB, f.deps), false);
  assert.equal(f.registrations.length, 0);
});

test('only real library paths are considered', async () => {
  const f = fakes();
  for (const path of ['media/x_720p.mp4', 'videos/x.mp4', `../${LIB}`]) {
    // eslint-disable-next-line no-await-in-loop
    assert.equal(await ensureLibraryVideoRegistered(path, f.deps), false);
  }
  assert.equal(f.claims.size, 0);
});

test('a video without a stored size takes the size of the file on the public site', async () => {
  const f = fakes({ fileSize: null, duration: null });
  assert.equal(await ensureLibraryVideoRegistered(LIB, f.deps), true);
  assert.deepEqual(f.registrations, [{ path: LIB, sizeBytes: 7777, durationSec: null }]);
});

test('a failed registration is retried after a minute, not on every report', async () => {
  const f = fakes();
  f.failWorker();
  assert.equal(await ensureLibraryVideoRegistered(LIB, f.deps), false);
  assert.deepEqual(f.retries, [60]);
  assert.equal(await ensureLibraryVideoRegistered(LIB, f.deps), false); // claim still held
  assert.equal(f.registrations.length, 1);
});

test('never throws', async () => {
  const f = fakes();
  f.deps.findVideo = async () => {
    throw new Error('db down');
  };
  mock.method(console, 'warn', () => undefined);
  assert.equal(await ensureLibraryVideoRegistered(LIB, f.deps), false);
  assert.deepEqual(f.retries, [60]);
});
