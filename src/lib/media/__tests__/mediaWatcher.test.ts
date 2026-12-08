/* eslint-disable max-classes-per-file -- a minimal fake DOM */
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { afterEach, beforeEach, mock, test } from 'node:test';
import { FIRST_REPORT_SECONDS, REPORT_ENDPOINT, reportDue, watchTieredMedia } from '@/lib/media/mediaWatcher';

const BASE = 'https://media.example-media.net';
const FALLBACK = 'https://emergency.b-cdn.net';
const saved = { ...process.env };

// Just enough DOM for the watcher: elements, a document and a window that record listeners.
class FakeTarget {
  listeners = new Map<string, Set<(event: unknown) => void>>();

  addEventListener(type: string, fn: (event: unknown) => void) {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type)!.add(fn);
  }

  removeEventListener(type: string, fn: (event: unknown) => void) {
    this.listeners.get(type)?.delete(fn);
  }

  fire(type: string, target: unknown = this) {
    for (const fn of [...(this.listeners.get(type) ?? [])]) fn({ type, target });
  }
}
class FakeVideo extends FakeTarget {
  src = '';

  currentSrc = '';

  currentTime = 0;

  paused = true;

  seeking = false;

  autoplay = false;

  isConnected = true;

  loads = 0;

  plays = 0;

  load() {
    this.loads += 1;
    this.currentSrc = this.src;
  }

  play() {
    this.plays += 1;
    this.paused = false;
    return Promise.resolve();
  }
}
class FakeSource extends FakeTarget {}

let clock = 0;
let beacons: Array<{ url: string; body: { src: string; watchedSeconds: number } }> = [];
let doc: FakeTarget & { defaultView: unknown; visibilityState: string };
let stop: () => void;

beforeEach(() => {
  Object.assign(globalThis, { HTMLVideoElement: FakeVideo, HTMLSourceElement: FakeSource });
  process.env.NEXT_PUBLIC_MEDIA_BASE_URL = BASE;
  process.env.NEXT_PUBLIC_MEDIA_FALLBACK_BASE_URL = FALLBACK;
  clock = 0;
  mock.method(performance, 'now', () => clock);
  beacons = [];
  const win = Object.assign(new FakeTarget(), {
    navigator: {
      sendBeacon: (url: string, body: string) => {
        beacons.push({ url, body: JSON.parse(body) });
        return true;
      },
    },
  });
  doc = Object.assign(new FakeTarget(), { defaultView: win, visibilityState: 'visible' });
  stop = watchTieredMedia(doc as unknown as Document);
});
afterEach(() => {
  stop();
  mock.restoreAll();
  process.env = { ...saved };
});

/** Plays `video` for `seconds`, with timeupdate every 250 ms as browsers do. */
function play(video: FakeVideo, seconds: number) {
  // eslint-disable-next-line no-param-reassign -- the fake element under test
  video.paused = false;
  for (let i = 0; i < seconds * 4; i += 1) {
    clock += 250;
    doc.fire('timeupdate', video);
  }
}

function tiered(name = 'a_720p') {
  const video = new FakeVideo();
  video.currentSrc = `${BASE}/media/${name}.mp4`;
  return video;
}

test('reports after 2 s, then every 10 s for a minute, then every minute', () => {
  assert.equal(FIRST_REPORT_SECONDS, 2);
  assert.equal(reportDue(1.9, 0), false);
  assert.equal(reportDue(2, 0), true);
  assert.equal(reportDue(11.9, 2), false);
  assert.equal(reportDue(12, 2), true);
  assert.equal(reportDue(119, 62), false);
  assert.equal(reportDue(122, 62), true);
});

test('reports the seconds a tiered video actually played', () => {
  const video = tiered();
  play(video, 12.5);
  assert.deepEqual(
    beacons.map((b) => b.body.watchedSeconds),
    [2, 12],
  );
  assert.equal(beacons[0].url, REPORT_ENDPOINT);
  assert.equal(beacons[0].body.src, `${BASE}/media/a_720p.mp4`);

  // Pausing reports what is left; time spent paused or seeking doesn't count.
  video.paused = true;
  doc.fire('pause', video);
  clock += 60_000;
  video.seeking = true;
  play(video, 5);
  video.seeking = false;
  doc.fire('ended', video);
  assert.deepEqual(
    beacons.map((b) => b.body.watchedSeconds),
    [2, 12, 12.2],
  );
});

test('says nothing about a video scrolled past or not served through the media domain', () => {
  const glimpse = tiered('b_720p');
  play(glimpse, 1.5);
  doc.fire('pause', glimpse);
  const bunny = new FakeVideo();
  bunny.currentSrc = 'https://zone-one.b-cdn.net/videos/c_720p.mp4';
  play(bunny, 30);
  doc.fire('pause', bunny);
  assert.equal(beacons.length, 0);
});

test('reports a video removed from the page and everything when the page is left', () => {
  const removed = tiered('d_720p');
  const other = tiered('e_720p');
  play(removed, 5);
  removed.isConnected = false;
  play(other, 3);
  assert.deepEqual(
    beacons.map((b) => [b.body.src.split('/').at(-1), b.body.watchedSeconds]),
    [
      ['d_720p.mp4', 2],
      ['d_720p.mp4', 4.7], // 5 s of ticks: the first one only starts the clock
      ['e_720p.mp4', 2],
    ],
  );
  (doc.defaultView as FakeTarget).fire('pagehide');
  assert.deepEqual(beacons.at(-1)?.body, { src: `${BASE}/media/e_720p.mp4`, watchedSeconds: 2.7 });
});

test('retries a media-domain video that fails to load on the fallback zone, where it was', () => {
  const video = tiered();
  play(video, 3);
  video.currentTime = 42;
  doc.fire('error', video);
  assert.equal(video.src, `${FALLBACK}/media/a_720p.mp4`);
  assert.equal(video.loads, 1);
  assert.equal(video.plays, 1); // it was playing
  video.fire('loadedmetadata');
  assert.equal(video.currentTime, 42);

  // A failing fallback URL is left alone (no loop), and so is anything else.
  doc.fire('error', video);
  assert.equal(video.loads, 1);
  const bunny = new FakeVideo();
  bunny.currentSrc = 'https://zone-one.b-cdn.net/videos/c_720p.mp4';
  doc.fire('error', bunny);
  assert.equal(bunny.loads, 0);
});

test('without a fallback zone a failed video is left to the player', () => {
  delete process.env.NEXT_PUBLIC_MEDIA_FALLBACK_BASE_URL;
  const video = tiered();
  doc.fire('error', video);
  assert.equal(video.loads, 0);
});
