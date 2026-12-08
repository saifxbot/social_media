import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  aspectRatio,
  bestThumbnail,
  claimUnique,
  clampCount,
  handleBase,
  INT32_MAX,
  placeholderEmail,
  planPathUpdate,
  planVideoUpdate,
  postTypeFor,
  relativeStoragePath,
  snapshotOf,
  SYNC_KEY,
  type SourceVideo,
  type TargetVideo,
} from '../mapping';

const PATH = '25b72b62-b9f6-4808-902a-0424e5db9ba0/videos/5004d776-f77e-4ff3-9bfe-df92df0078a8/source.mp4';
const OPTS = { sourceDb: 'yt_ingestion_20261015', channelId: 7, syncedAt: '2026-10-17T00:00:00.000Z' };

function source(overrides: Partial<SourceVideo> = {}): SourceVideo {
  return {
    id: '5004d776-f77e-4ff3-9bfe-df92df0078a8',
    creator_id: '25b72b62-b9f6-4808-902a-0424e5db9ba0',
    channel_id: 'c1',
    external_id: 'abc123XYZ_-',
    title: 'Lecture 1',
    source_url: 'https://www.youtube.com/watch?v=abc123XYZ_-',
    video_type: 'video',
    duration: 600,
    published_at: new Date('2024-01-01T00:00:00Z'),
    created_at: new Date('2026-10-01T00:00:00Z'),
    updated_at: new Date('2026-10-02T00:00:00Z'),
    view_count: '1000',
    like_count: '50',
    comment_count: '5',
    source_metadata: {},
    original_language: 'ar',
    storage_path: PATH,
    file_name: 'source.mp4',
    file_size: '123456',
    width: 1280,
    height: 720,
    asset_duration: 601,
    ...overrides,
  };
}

function target(overrides: Partial<TargetVideo> = {}): TargetVideo {
  return {
    id: 1,
    uploaderId: 'u1',
    channelId: 7,
    title: 'Lecture 1',
    duration: 601,
    thumbnail: 'https://i.ytimg.com/vi/abc123XYZ_-/sddefault.jpg',
    width: 1280,
    height: 720,
    aspectRatio: '16:9',
    fileSize: '123456',
    originalFileName: 'source.mp4',
    originalFile: PATH,
    videoFileName: PATH,
    sourceFileId: 'abc123XYZ_-',
    sourceMetadata: { richMetadata: { title: 'Lecture 1' }, ytIngestionVideoId: 'old' },
    statsId: 10,
    views: 1000,
    likes: 50,
    comments: 5,
    ...overrides,
  };
}

/** A target that was already synced from `src` (as a previous run would leave it). */
function synced(src: SourceVideo, overrides: Partial<TargetVideo> = {}): TargetVideo {
  return target({
    sourceMetadata: {
      ytIngestionVideoId: src.id,
      ytCreatorId: src.creator_id,
      ytChannelId: src.channel_id,
      storage: 'hostbrr',
      [SYNC_KEY]: { ...snapshotOf(src, OPTS.sourceDb), syncedAt: 'earlier' },
    },
    ...overrides,
  });
}

describe('planVideoUpdate', () => {
  it('only baselines a legacy row whose values already match (first sync writes the snapshot)', () => {
    const plan = planVideoUpdate(target(), source(), OPTS);
    assert.equal(plan.kind, 'baselined');
    assert.deepEqual(plan.fields, {});
    assert.equal(plan.stats, null);
    assert.deepEqual(plan.sourceMetadata?.richMetadata, { title: 'Lecture 1' });
    assert.equal(plan.sourceMetadata?.storage, 'hostbrr');
  });

  it('is a no-op on a second run with the same source (idempotent)', () => {
    const src = source();
    assert.equal(planVideoUpdate(synced(src), src, OPTS).kind, 'skipped');
  });

  it('updates the title when the source changed it and Amanah still shows the imported title', () => {
    const plan = planVideoUpdate(target(), source({ title: 'Lecture 1 (remastered)' }), OPTS);
    assert.equal(plan.fields.title, 'Lecture 1 (remastered)');
    assert.equal(plan.kind, 'updated');
  });

  it('keeps a title edited in Amanah', () => {
    const src = source({ title: 'New upstream title' });
    const plan = planVideoUpdate(target({ title: 'Edited by admin' }), src, OPTS);
    assert.equal(plan.fields.title, undefined);
    assert.ok(plan.notes.includes('title-edited-in-amanah'));

    const prev = source();
    const plan2 = planVideoUpdate(synced(prev, { title: 'Edited by admin' }), prev, OPTS);
    assert.equal(plan2.fields.title, undefined);
  });

  it('never clears values the source does not have (description, null title)', () => {
    const plan = planVideoUpdate(target(), source({ title: null, duration: null, asset_duration: null }), OPTS);
    assert.deepEqual(plan.fields, {});
    assert.equal('description' in plan.fields, false);
  });

  it('fills empty file facts but does not overwrite differing ones without a snapshot', () => {
    const plan = planVideoUpdate(target({ duration: null, width: 640 }), source(), OPTS);
    assert.equal(plan.fields.duration, 601);
    assert.equal(plan.fields.width, undefined);
  });

  it('updates a file fact the source changed since the last sync', () => {
    const prev = source();
    const plan = planVideoUpdate(synced(prev), source({ file_size: '999999' }), OPTS);
    assert.equal(plan.fields.fileSize, '999999');
  });

  it('fills a missing thumbnail and channel, never replaces existing ones', () => {
    const plan = planVideoUpdate(target({ thumbnail: null, channelId: null }), source(), OPTS);
    assert.equal(plan.fields.thumbnail, 'https://i.ytimg.com/vi/abc123XYZ_-/hqdefault.jpg');
    assert.equal(plan.fields.channelId, 7);
    assert.equal(planVideoUpdate(target({ channelId: 3 }), source(), OPTS).fields.channelId, undefined);
  });

  it('keeps Amanah likes on top of imported stats: legacy rows take the max, synced rows add source growth', () => {
    const legacy = planVideoUpdate(target({ views: 1200, likes: 40 }), source(), OPTS);
    assert.deepEqual(legacy.stats, { views: 1200, likes: 50, comments: 5, create: false });

    const prev = source();
    const grown = planVideoUpdate(synced(prev, { likes: 53 }), source({ like_count: '60', view_count: '900' }), OPTS);
    // +10 upstream likes on top of Amanah's 53; upstream views dropping never subtracts.
    assert.deepEqual(grown.stats, { views: 1000, likes: 63, comments: 5, create: false });
  });

  it('creates stats when the video has none, clamped to int4', () => {
    const plan = planVideoUpdate(
      target({ statsId: null, views: null, likes: null, comments: null }),
      source({ view_count: '5500000000' }),
      OPTS,
    );
    assert.deepEqual(plan.stats, { views: INT32_MAX, likes: 50, comments: 5, create: true });
  });
});

describe('planPathUpdate', () => {
  it('leaves a row that already stores the HostBrr key alone', () => {
    assert.equal(planPathUpdate({ originalFile: PATH }, { storage_path: PATH }), null);
  });

  it('normalizes an absolute Bunny URL of the same key', () => {
    assert.deepEqual(
      planPathUpdate({ originalFile: `https://amanahpullzonetwo.b-cdn.net/${PATH}` }, { storage_path: PATH }),
      {
        from: `https://amanahpullzonetwo.b-cdn.net/${PATH}`,
        to: PATH,
        reason: 'normalize-url',
      },
    );
  });

  it('flags a different key as moved (applied only after a reachability check)', () => {
    assert.equal(planPathUpdate({ originalFile: 'videos/old.mp4' }, { storage_path: PATH })?.reason, 'moved');
  });

  it('leaves a video that scripts/tier-hostbrr-videos moved to the vault alone', () => {
    assert.equal(
      planPathUpdate({ originalFile: 'media/lib-5004d776-f77e-4ff3-9bfe-df92df0078a8.mp4' }, { storage_path: PATH }),
      null,
    );
  });

  it('still moves a video that sits at an unrelated vault path', () => {
    assert.deepEqual(planPathUpdate({ originalFile: 'media/x.mp4' }, { storage_path: PATH }), {
      from: 'media/x.mp4',
      to: PATH,
      reason: 'moved',
    });
  });
});

describe('helpers', () => {
  it('relativeStoragePath', () => {
    assert.equal(relativeStoragePath(`https://x.b-cdn.net/${PATH}?v=1`), PATH);
    assert.equal(relativeStoragePath(`/${PATH}`), PATH);
    assert.equal(relativeStoragePath(null), null);
  });

  it('bestThumbnail prefers recorded thumbnails, then YouTube', () => {
    assert.equal(bestThumbnail('id', { thumbnail_url: 'https://i.ytimg.com/a.webp' }), 'https://i.ytimg.com/a.webp');
    assert.equal(bestThumbnail('id', { thumbnails: [{ url: 'a' }, { url: 'b' }] }), 'b');
    assert.equal(bestThumbnail('id', null), 'https://i.ytimg.com/vi/id/hqdefault.jpg');
  });

  it('claimUnique, placeholderEmail and handleBase never collide', () => {
    const used = new Set(['dr_x', 'dr_x_1']);
    assert.equal(claimUnique('dr_x', used), 'dr_x_2');
    const emails = new Set(['channel@amanah.com']);
    assert.equal(placeholderEmail('قناة', emails), 'channel-1@amanah.com');
    assert.equal(handleBase('https://www.youtube.com/@Yaqeen_Institute', 'x'), 'yaqeeninstitute');
    assert.equal(claimUnique('a'.repeat(40), new Set(), '', 30).length, 30);
  });

  it('aspectRatio, clampCount, postTypeFor', () => {
    assert.equal(aspectRatio(1280, 720), '16:9');
    assert.equal(aspectRatio(null, 720), null);
    assert.equal(clampCount('9999999999'), INT32_MAX);
    assert.equal(clampCount(null), 0);
    assert.equal(postTypeFor('short'), 'SHORT');
    assert.equal(postTypeFor('livestream'), 'VIDEO');
  });
});
