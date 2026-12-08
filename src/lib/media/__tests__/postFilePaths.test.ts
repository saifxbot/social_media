import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isTieredPath, renditionFamily } from '@/lib/media/tiering';
import { deletableBunnyPaths, relatedStoredPaths } from '@/lib/storage/postFilePaths';

test('tiered paths are video files directly under media/', () => {
  assert.equal(isTieredPath('media/1700-ab12_clip_720p.mp4'), true);
  assert.equal(isTieredPath('media/drive-import.MOV'), true);
  // Another type under media/ isn't tiered, so it never maps to a video's media id.
  assert.equal(isTieredPath('media/1700-ab12_clip_720p.png'), false);
  assert.equal(isTieredPath('media/1700-ab12_clip_720p'), false);
  assert.equal(isTieredPath('media/.hidden.mp4'), false);
});

test("a video's renditions are kept and deleted together", () => {
  assert.deepEqual(renditionFamily('media/1700-ab12_clip_480p.mp4'), [
    'media/1700-ab12_clip_1080p.mp4',
    'media/1700-ab12_clip_720p.mp4',
    'media/1700-ab12_clip_480p.mp4',
    'media/1700-ab12_clip_360p.mp4',
  ]);
  // A migrated original has no siblings.
  assert.deepEqual(renditionFamily('media/drive-import.mp4'), ['media/drive-import.mp4']);
  assert.deepEqual(relatedStoredPaths('videos/1700_clip_720p.mp4'), [
    'videos/1700_clip_1080p.mp4',
    'videos/1700_clip_720p.mp4',
    'videos/1700_clip_480p.mp4',
    'videos/1700_clip_360p.mp4',
  ]);
  // A post upload is stored either bare or under posts/: both name the same file.
  assert.deepEqual(relatedStoredPaths('1700-uuid.jpg'), ['1700-uuid.jpg', 'posts/1700-uuid.jpg']);
  assert.deepEqual(relatedStoredPaths('posts/1700-uuid.jpg'), ['1700-uuid.jpg', 'posts/1700-uuid.jpg']);
});

test('a deleted post only deletes its own kind of files on Bunny', () => {
  assert.deepEqual(deletableBunnyPaths('1700-uuid.jpg'), ['posts/1700-uuid.jpg']);
  assert.deepEqual(deletableBunnyPaths('posts/1700-uuid.mp4'), ['posts/1700-uuid.mp4']);
  assert.equal(deletableBunnyPaths('videos/1700_clip_720p.mp4')?.length, 4);
  // Never a folder (Bunny deletes folders recursively) or another feature's files.
  for (const path of ['videos/', 'videos', 'posts/', 'posts', '', 'thumbnails/1700_thumb.jpg', 'avatars/u1.jpg']) {
    assert.equal(deletableBunnyPaths(path), null, path);
  }
  for (const path of ['videos/../posts/x.jpg', 'posts/a/b.jpg', 'posts/.htaccess', '../x.jpg', 'videos/x.mp4']) {
    assert.equal(deletableBunnyPaths(path), null, path);
  }
});
