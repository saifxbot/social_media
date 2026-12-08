import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createMediaHealth, type MediaHealth } from '@/lib/media/mediaHealth';

type Answer = number | 'network error';

/** A monitor whose checks get `answers` (HTTP status or a network error) in order, on a fake clock. */
function monitor(answers: Answer[], url: string | null = 'https://media.example/healthz') {
  let clock = 0;
  const calls: string[] = [];
  const health = createMediaHealth({
    url: () => url,
    fetch: async (input) => {
      calls.push(String(input));
      const answer = answers.shift() ?? 'network error';
      if (answer === 'network error') throw new TypeError('fetch failed');
      return new Response(null, { status: answer });
    },
    now: () => clock,
  });
  const advance = (ms: number) => {
    clock += ms;
  };
  return { health, calls, advance };
}

/** Runs `n` checks one after another: each answer matters in order. */
async function checks(health: MediaHealth, n: number) {
  for (let i = 0; i < n; i += 1) {
    // eslint-disable-next-line no-await-in-loop -- sequential on purpose
    await health.check();
  }
}

test('switches to the fallback after 3 failed checks in a row, back after 10 good ones', async () => {
  const { health } = monitor([503, 'network error', 200, 503, 'network error', 503, ...Array(10).fill(200)]);
  await checks(health, 3);
  assert.equal(health.isDown(), false); // a good answer in between resets the count
  await checks(health, 3);
  assert.equal(health.isDown(), true);
  await checks(health, 9);
  assert.equal(health.isDown(), true); // one good minute isn't enough
  await health.check();
  assert.equal(health.isDown(), false);
});

test('checks in the background at most once per interval', async () => {
  const { health, calls, advance } = monitor([200, 200, 200]);
  assert.equal(health.isDown(), false);
  health.isDown();
  await new Promise<void>((resolve) => {
    setImmediate(resolve);
  });
  assert.deepEqual(calls, ['https://media.example/healthz']);
  advance(29_999);
  health.isDown();
  assert.equal(calls.length, 1);
  advance(1);
  health.isDown();
  assert.equal(calls.length, 2);
});

test('does nothing without a URL to check', async () => {
  const { health, calls } = monitor([], null);
  assert.equal(await health.check(), true);
  assert.equal(health.isDown(), false);
  assert.equal(calls.length, 0);
});
