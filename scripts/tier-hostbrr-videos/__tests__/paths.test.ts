import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { isTieredPath, mediaIdForPath, renditionFamily } from '../../../src/lib/media/tiering';
import { classifyLink, libraryVaultPath, uploadVaultPath } from '../paths';

const CREATOR = '25b72b62-b9f6-4808-902a-0424e5db9ba0';
const VIDEO = '5004d776-f77e-4ff3-9bfe-df92df0078a8';

describe('libraryVaultPath', () => {
  it('maps source.mp4 to a flat lib- name', () => {
    assert.equal(libraryVaultPath(`${CREATOR}/videos/${VIDEO}/source.mp4`), `media/lib-${VIDEO}.mp4`);
  });

  it('keeps any other stem', () => {
    assert.equal(libraryVaultPath(`${CREATOR}/videos/${VIDEO}/audio-only.webm`), `media/lib-${VIDEO}-audio-only.webm`);
  });

  it('lower-cases the uuid and the extension', () => {
    assert.equal(
      libraryVaultPath(`${CREATOR.toUpperCase()}/videos/${VIDEO.toUpperCase()}/source.MP4`),
      `media/lib-${VIDEO}.mp4`,
    );
  });

  it('rejects anything that is not a library video file', () => {
    const bad = [
      `${CREATOR}/videos/${VIDEO}/../source.mp4`,
      `${CREATOR}/videos/${VIDEO}/..mp4`,
      `${CREATOR}/videos/${VIDEO}/source_720p.mp4`,
      `${CREATOR}/videos/${VIDEO}/so.urce.mp4`,
      `${CREATOR}/videos/${VIDEO}/source.pdf`,
      `${CREATOR}/videos/${VIDEO}/source.php`,
      `${CREATOR}/videos/${VIDEO}/source`,
      `${CREATOR}/videos/not-a-uuid/source.mp4`,
      `creator/videos/${VIDEO}/source.mp4`,
      `${CREATOR}/videos/${VIDEO}/sub/source.mp4`,
      `${CREATOR}/thumbnails/${VIDEO}/source.mp4`,
      `/${CREATOR}/videos/${VIDEO}/source.mp4`,
      `https://x.b-cdn.net/${CREATOR}/videos/${VIDEO}/source.mp4`,
      `media/lib-${VIDEO}.mp4`,
      `videos/1700-abc.mp4`,
      '',
    ];
    for (const p of bad) assert.equal(libraryVaultPath(p), null, p);
  });

  it('gives names the app and the Worker accept, each its own rendition family', () => {
    for (const stem of ['source', 'a', 'x-y-z', 'A1']) {
      const out = libraryVaultPath(`${CREATOR}/videos/${VIDEO}/${stem}.mp4`);
      assert.ok(out, stem);
      assert.ok(isTieredPath(out), out);
      assert.ok(mediaIdForPath(out).startsWith('lib-'), out);
      assert.deepEqual(renditionFamily(out), [out]);
    }
  });

  it('refuses a stem that makes the name too long', () => {
    assert.equal(libraryVaultPath(`${CREATOR}/videos/${VIDEO}/${'a'.repeat(300)}.mp4`), null);
  });
});

describe('uploadVaultPath', () => {
  it('swaps the folder and keeps the rendition suffix', () => {
    assert.equal(uploadVaultPath('videos/1700-abc_720p.mp4'), 'media/1700-abc_720p.mp4');
    assert.equal(uploadVaultPath('videos/1700-abc.mov'), 'media/1700-abc.mov');
  });

  it('rejects nested paths, traversal, hidden files and other types', () => {
    for (const p of [
      'videos/a/b.mp4',
      'videos/../x.mp4',
      'videos/.hidden.mp4',
      'videos/a.jpg',
      'videos/a.php',
      'media/a.mp4',
      'posts/a.mp4',
      'videos/',
      '',
    ]) {
      assert.equal(uploadVaultPath(p), null, p);
    }
  });

  it('keeps the whole rendition family together', () => {
    const out = uploadVaultPath('videos/1700-abc_720p.mp4');
    assert.ok(out);
    assert.equal(renditionFamily(out).length, 4);
    assert.ok(renditionFamily(out).includes('media/1700-abc_480p.mp4'));
  });
});

describe('classifyLink', () => {
  it('links when only the public file exists', () => {
    assert.equal(classifyLink(100, null), 'link');
  });

  it('has nothing to do when the vault already has the same size (resume)', () => {
    assert.equal(classifyLink(100, 100), 'already-linked');
  });

  it('refuses a vault file of another size', () => {
    assert.equal(classifyLink(100, 99), 'conflict');
  });

  it('reports a source that is nowhere', () => {
    assert.equal(classifyLink(null, null), 'missing-source');
  });

  it('lets a vault file continue when the public name is gone', () => {
    assert.equal(classifyLink(null, 100), 'already-linked');
  });
});
