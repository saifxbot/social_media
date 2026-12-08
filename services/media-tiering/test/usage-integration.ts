/*
 * The app's media guards against the database, run by test/e2e-local.sh with the app's schema in
 * Postgres and the media Worker and SFTP server of the same run:
 *
 *   NODE_OPTIONS=--conditions=react-server npx tsx services/media-tiering/test/usage-integration.ts <video.mp4>
 *
 * The react-server condition resolves the `server-only` guards as Next does.
 */
import { hostbrrUpload } from '@/lib/media/hostbrrStorage';
import { deleteTieredMedia, registerMedia } from '@/lib/media/mediaService';
import { mediaBaseUrl, mediaIdForPath } from '@/lib/media/tiering';
import { deleteTieredMediaIfUnused } from '@/lib/media/tieredUsage';
import { deletePostWithMedia } from '@/lib/posts/deletePost';
import prisma from '@/lib/prisma/prisma';
import { deleteObject } from '@/lib/storage/deleteObject';
import { postFilesUsableBy } from '@/lib/storage/postFileGuards';

const source = process.argv[2];
if (!source) throw new Error('usage: usage-integration.ts <video.mp4>');
let failures = 0;

function check(what: string, actual: unknown, expected: unknown) {
  const ok = actual === expected;
  if (!ok) failures++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${what.padEnd(58)} ${ok ? String(actual) : `got "${String(actual)}", want "${String(expected)}"`}`);
}
/** HTTP status of the media Worker's registration of a file. */
async function registered(path: string): Promise<number> {
  const res = await fetch(`${mediaBaseUrl()}/api/videos/${mediaIdForPath(path)}`, {
    headers: { authorization: `Bearer ${process.env.MEDIA_API_KEY}` },
  });
  return res.status;
}
/** HTTP status of the file on the HostBrr box (an origin pull, as Bunny would make). */
async function onBox(path: string): Promise<number> {
  const res = await fetch(`${process.env.E2E_GATE}/${path}`, {
    method: 'HEAD',
    headers: { 'x-origin-verify': process.env.E2E_ORIGIN_SECRET ?? '' },
  });
  return res.status;
}
/** Uploads and registers a whole upload's renditions, as the transcoder does. */
async function storeUpload(base: string): Promise<string[]> {
  const paths = ['1080p', '720p', '480p'].map((label) => `media/${base}_${label}.mp4`);
  const sizes = await hostbrrUpload(paths.map((remotePath) => ({ localPath: source, remotePath })));
  await Promise.all(paths.map((p, i) => registerMedia(p, { sizeBytes: sizes[i], durationSec: 20, publishedAt: new Date('2020-01-01') })));
  return paths;
}
/** A post with this video, and the Video row toGetPost makes for it (720p and 480p renditions). */
async function postWithVideo(userId: string, base: string) {
  const file = `media/${base}_720p.mp4`;
  const post = await prisma.post.create({
    data: { userId, visualMedia: { create: [{ userId, fileName: file, type: 'VIDEO' }] } },
  });
  const video = await prisma.video.create({
    data: {
      uploaderId: userId,
      title: base,
      originalFile: file,
      videoFileName: file,
      postId: post.id,
      status: 'READY',
      transcodes: {
        create: [
          { quality: 'P720', filePath: file, status: 'READY' },
          { quality: 'P480', filePath: `media/${base}_480p.mp4`, status: 'READY' },
        ],
      },
    },
  });
  return { post, video };
}

async function main() {
  console.log('\n## 17. App: a post\'s files belong to its author, and only unused ones are deleted');
  const run = Date.now().toString(36);
  const [alice, mallory] = [`alice-${run}`, `mallory-${run}`];
  await prisma.user.createMany({ data: [{ id: alice }, { id: mallory }] });
  const base = `usage-${run}`;
  const [p1080, p720, p480] = await storeUpload(base);
  const { post } = await postWithVideo(alice, base);

  check('the author may attach their video again (editing the post)', await postFilesUsableBy(alice, [p720]), true);
  check('someone else may not attach it to theirs', await postFilesUsableBy(mallory, [p720]), false);
  check('nor another rendition of the same upload', await postFilesUsableBy(mallory, [p1080]), false);
  check('a fresh upload is usable', await postFilesUsableBy(mallory, [`media/${base}-new_720p.mp4`]), true);
  check('a malformed media/ path is refused', await postFilesUsableBy(alice, ['media/../serve.php']), false);
  const many = Array.from({ length: 11 }, (_, i) => `media/${base}-many${i}_720p.mp4`);
  check('more than 10 tiered files in one post are refused', await postFilesUsableBy(alice, many), false);
  await prisma.post.create({
    data: { userId: alice, visualMedia: { create: [{ userId: alice, fileName: `${base}-photo.jpg`, type: 'PHOTO' }] } },
  });
  check("another user's Bunny upload can't be attached", await postFilesUsableBy(mallory, [`posts/${base}-photo.jpg`]), false);

  // media/<base>_720p.webm has the same media id as the .mp4: deleting it must not unregister that.
  await deleteTieredMedia(`media/${base}_720p.webm`);
  check('deleting a file with the same media id keeps this one', await registered(p720), 200);
  check('a rendition of an upload still in use is kept', await deleteTieredMediaIfUnused(p1080), false);
  check('...on the box too', await onBox(p1080), 200);
  for (const path of ['videos/', 'videos', `thumbnails/${base}_thumb.jpg`, `avatars/${alice}.jpg`]) {
    await deleteObject(path); // would throw if it reached Bunny (no Bunny in this test)
  }
  check('a post never deletes a folder or another feature\'s file', 'refused', 'refused');

  await deletePostWithMedia(post.id);
  check('deleting the post deletes the video made for it', await prisma.video.count({ where: { postId: post.id } }), 0);
  check('...and the whole upload from the media Worker', (await Promise.all([p1080, p720, p480].map(registered))).join(' '), '404 404 404');
  check('...and from the box', (await Promise.all([p1080, p720, p480].map(onBox))).join(' '), '404 404 404');

  // One upload in two posts (an edit in progress): it goes with the last of them.
  const shared = `usage-${run}-shared`;
  const files = await storeUpload(shared);
  const first = await postWithVideo(alice, shared);
  const second = await prisma.post.create({
    data: { userId: alice, visualMedia: { create: [{ userId: alice, fileName: files[1], type: 'VIDEO' }] } },
  });
  await deletePostWithMedia(first.post.id);
  check('a file another post still uses is kept', await onBox(files[1]), 200);
  await deletePostWithMedia(second.id);
  check('...until that post goes too', await onBox(files[1]), 404);

  if (failures > 0) process.exitCode = 1;
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
