/*
 * One-off move of the existing Bunny video library onto the HostBrr box, so every video's
 * master lives there (services/media-tiering). For each file stored on Bunny as
 * videos/<name>.<ext> — every rendition, plus the original of videos that have none —
 *   1. download it from the Bunny CDN,
 *   2. upload it to the vault as media/<name>.<ext> over SFTP,
 *   3. register it with the media Worker with the video's original publish date,
 *   4. repoint VideoTranscode, Video and VisualMedia rows to the new path in one transaction.
 * The Bunny files are left in place; delete them once you are happy with the result.
 *
 *   npx tsx scripts/migrate-videos-to-hostbrr.ts                       # dry run: list what would move
 *   npx tsx scripts/migrate-videos-to-hostbrr.ts --apply [--limit 100]
 *
 * Safe to re-run: rows already under media/ are not selected again.
 * Needs the same MEDIA_* and HOSTBRR_* settings as the app (see .env.example).
 */
import { config } from 'dotenv';
config({ path: '.env', quiet: true });
config({ path: '.env.local', quiet: true });

import { spawnSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { Readable } from 'stream';
import { pipeline } from 'stream/promises';
import type { ReadableStream as NodeReadableStream } from 'stream/web';
import { parseArgs } from 'util';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { hostbrrUpload } from '../src/lib/media/hostbrrStorage';
import { deleteTieredMedia, registerMedia } from '../src/lib/media/mediaService';
import { buildBunnyUrl } from '../src/lib/storage/bunnyCdn';

const { values } = parseArgs({
  options: {
    apply: { type: 'boolean', default: false },
    limit: { type: 'string' },
  },
});
const limit = values.limit ? Number(values.limit) : undefined;
if (limit !== undefined && !(Number.isInteger(limit) && limit > 0))
  throw new Error('--limit must be a positive number');

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

/** Plain file names (as media/ requires) with an extension the media Worker serves. */
const VIDEO_FILE = /^videos\/[A-Za-z0-9_-][A-Za-z0-9._-]*\.(mp4|m4v|mov|webm|mkv)$/i;

interface Move {
  from: string;
  to: string;
  publishedAt: Date;
  durationSec: number | null;
}

async function plan(): Promise<Move[]> {
  const [transcodes, originals] = await Promise.all([
    prisma.videoTranscode.findMany({
      where: { filePath: { startsWith: 'videos/' } },
      select: { filePath: true, video: { select: { createdAt: true, duration: true } } },
      orderBy: { id: 'asc' },
    }),
    // Videos with no renditions (e.g. Google Drive imports) play their original file.
    prisma.video.findMany({
      where: { originalFile: { startsWith: 'videos/' }, transcodes: { none: {} } },
      select: { originalFile: true, createdAt: true, duration: true },
      orderBy: { id: 'asc' },
    }),
  ]);
  const moves = new Map<string, Move>();
  const add = (from: string, publishedAt: Date, durationSec: number | null) => {
    if (!VIDEO_FILE.test(from) || moves.has(from)) return;
    moves.set(from, { from, to: `media/${from.slice('videos/'.length)}`, publishedAt, durationSec });
  };
  for (const t of transcodes) add(t.filePath, t.video.createdAt, t.video.duration);
  for (const v of originals) add(v.originalFile, v.createdAt, v.duration);
  const all = [...moves.values()];
  return limit ? all.slice(0, limit) : all;
}

/** Duration from the file itself when the database doesn't have it (needed for the bandwidth rule). */
function probeDuration(file: string): number | null {
  const res = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file], {
    encoding: 'utf8',
  });
  const seconds = Number.parseFloat(res.stdout ?? '');
  return Number.isFinite(seconds) && seconds > 0 ? seconds : null;
}

async function move(item: Move): Promise<number> {
  // A private folder per file, created fresh, so nobody else on the machine can swap the download.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'migrate-'));
  const tmp = path.join(dir, path.basename(item.to));
  try {
    const res = await fetch(buildBunnyUrl(item.from));
    if (!res.ok || !res.body) throw new Error(`Bunny answered ${res.status}`);
    await pipeline(
      Readable.fromWeb(res.body as unknown as NodeReadableStream),
      fs.createWriteStream(tmp, { flags: 'wx', mode: 0o600 }),
    );
    const { size } = fs.statSync(tmp);
    const announced = Number(res.headers.get('content-length'));
    if (announced && announced !== size) throw new Error(`download is ${size} bytes, Bunny announced ${announced}`);

    const [stored] = await hostbrrUpload([{ localPath: tmp, remotePath: item.to }]);
    if (stored !== size) throw new Error(`HostBrr has ${stored} bytes, expected ${size}`);
    await registerMedia(item.to, {
      sizeBytes: size,
      durationSec: item.durationSec ?? probeDuration(tmp),
      publishedAt: item.publishedAt,
    });
    const repointed = await prisma.$transaction([
      prisma.videoTranscode.updateMany({ where: { filePath: item.from }, data: { filePath: item.to } }),
      prisma.video.updateMany({ where: { originalFile: item.from }, data: { originalFile: item.to } }),
      prisma.video.updateMany({ where: { videoFileName: item.from }, data: { videoFileName: item.to } }),
      prisma.visualMedia.updateMany({ where: { fileName: item.from }, data: { fileName: item.to } }),
    ]);
    if (repointed.every(({ count }) => count === 0)) {
      // Everything that used the file was deleted while it was being copied: don't leave a copy behind.
      await deleteTieredMedia(item.to);
      throw new Error('no longer used by any video or post; removed the copy');
    }
    return size;
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

async function main() {
  const moves = await plan();
  console.log(`${moves.length} file(s) to move from Bunny to HostBrr${values.apply ? '' : ' (dry run; add --apply)'}`);
  if (!values.apply) {
    for (const m of moves) console.log(`  ${m.from} -> ${m.to}`);
    return;
  }

  const failed: string[] = [];
  let bytes = 0;
  for (const [i, m] of moves.entries()) {
    try {
      // One file at a time keeps memory, disk and SFTP use flat over a large library.
      // eslint-disable-next-line no-await-in-loop
      bytes += await move(m);
      console.log(`[${i + 1}/${moves.length}] moved ${m.from} -> ${m.to}`);
    } catch (err) {
      failed.push(m.from);
      console.error(`[${i + 1}/${moves.length}] FAILED ${m.from}: ${err instanceof Error ? err.message : err}`);
    }
  }
  console.log(
    `Moved ${moves.length - failed.length} file(s), ${(bytes / 1e9).toFixed(2)} GB; ${failed.length} failed.`,
  );
  if (failed.length > 0) process.exitCode = 1;
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
