import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { classifyPath, parseSince, stopReason } from '../plan';

const CREATOR = '25b72b62-b9f6-4808-902a-0424e5db9ba0';
const VIDEO = '5004d776-f77e-4ff3-9bfe-df92df0078a8';

describe('parseSince', () => {
  it('reads days and calendar months', () => {
    assert.deepEqual(parseSince('14d'), { interval: '14 days', label: '14d' });
    assert.deepEqual(parseSince('6m'), { interval: '6 months', label: '6m' });
    assert.deepEqual(parseSince('1m').interval, '1 month');
    assert.deepEqual(parseSince(' 3m ').interval, '3 months');
  });

  it('rejects anything else', () => {
    for (const bad of ['', '6', 'm', '0d', '-3d', '6M', '1.5m', '6 months', '5y', '12345d', "1d'; DROP TABLE x"]) {
      assert.throws(() => parseSince(bad), /--since/, bad);
    }
  });
});

describe('classifyPath', () => {
  it('a library video on the public site is registered in the library box under yt-<uuid>', () => {
    assert.deepEqual(classifyPath(`${CREATOR}/videos/${VIDEO}/source.mp4`), {
      served: true,
      kind: 'library',
      workerId: `yt-${VIDEO}`,
      registerAs: 'library',
      path: `${CREATOR}/videos/${VIDEO}/source.mp4`,
    });
    const other = classifyPath(`${CREATOR}/videos/${VIDEO}/audio-only.webm`);
    assert.equal(other.served && other.workerId, `yt-${VIDEO}-audio-only`);
  });

  it('a library video already linked into the vault is the library kind, registered like an upload', () => {
    assert.deepEqual(classifyPath(`media/lib-${VIDEO}.mp4`), {
      served: true,
      kind: 'library',
      workerId: `lib-${VIDEO}`,
      registerAs: 'media',
      path: `media/lib-${VIDEO}.mp4`,
    });
  });

  it('a tiered upload gets the id of its stored name', () => {
    assert.deepEqual(classifyPath('media/1700000000000-3f2a_720p.mp4'), {
      served: true,
      kind: 'uploads',
      workerId: '1700000000000-3f2a_720p',
      registerAs: 'media',
      path: 'media/1700000000000-3f2a_720p.mp4',
    });
  });

  it('legacy and odd paths are not served by the Worker', () => {
    for (const path of [
      'videos/1700-abc_720p.mp4',
      'posts/clip.mp4',
      `${CREATOR}/videos/${VIDEO}/thumb.jpg`,
      'media/../x.mp4',
    ]) {
      assert.deepEqual(classifyPath(path), { served: false, reason: 'not served by the Worker' }, path);
    }
    assert.deepEqual(classifyPath('https://example.org/media/a.mp4'), {
      served: false,
      reason: 'not served by the Worker',
    });
    assert.deepEqual(classifyPath(`media/${'x'.repeat(150)}.mp4`), {
      served: false,
      reason: 'name too long for a media id',
    });
  });

  it('missing or blank paths are skipped', () => {
    for (const path of [null, undefined, '', '   '])
      assert.deepEqual(classifyPath(path), { served: false, reason: 'no file' });
  });
});

describe('stopReason', () => {
  it('never stops without limits', () => {
    assert.equal(stopReason({ started: 1_000_000, bytes: 1e15 }, {}), null);
  });

  it('stops once --limit videos have been started', () => {
    assert.equal(stopReason({ started: 2, bytes: 0 }, { limit: 3 }), null);
    assert.equal(stopReason({ started: 3, bytes: 0 }, { limit: 3 }), 'limit');
  });

  it('stops once the started sizes reach --max-gb, so the last video may go slightly over', () => {
    const limits = { maxBytes: 10e9 };
    assert.equal(stopReason({ started: 4, bytes: 9.9e9 }, limits), null);
    assert.equal(stopReason({ started: 5, bytes: 10e9 }, limits), 'max-gb');
    assert.equal(stopReason({ started: 5, bytes: 12e9 }, limits), 'max-gb');
  });

  it('reports the video limit first when both are reached', () => {
    assert.equal(stopReason({ started: 3, bytes: 1e12 }, { limit: 3, maxBytes: 1e9 }), 'limit');
  });
});
