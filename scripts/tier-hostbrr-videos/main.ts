/*
 * Puts the imported YouTube library (and older uploads) under hot/cold tiering without copying a
 * byte. Each file is hard-linked on the HostBrr box from the public site into the vault as
 * media/<name>, registered with the media Worker with the video's original publish date, and the
 * database rows are repointed to the vault name. The public file stays (it is the same data under
 * a second name), so the old URL keeps working and the old name is a rollback.
 *
 *   --kind uploads  videos/<name>                       -> media/<name>            (default; as scripts/migrate-videos-to-hostbrr.ts)
 *   --kind library  <creator>/videos/<video>/source.mp4 -> media/lib-<video>.mp4   (superseded, see below)
 *
 * The library is no longer tiered in bulk: its videos are registered on their first watch and
 * the recent ones copied by scripts/warm-r2 (services/media-tiering/README.md). A bulk library
 * run registers hundreds of thousands of videos and exceeded Cloudflare's free-plan daily
 * limits; videos it already linked (media/lib-<video>.mp4) keep working.
 *
 *   npx tsx scripts/tier-hostbrr-videos/main.ts                     # dry run: read-only, lists what would be linked
 *   npx tsx scripts/tier-hostbrr-videos/main.ts --probe             # dry run, plus one throwaway link to prove hard links work
 *   npx tsx scripts/tier-hostbrr-videos/main.ts --apply --limit 50  # do it for 50 files
 *
 * Options:
 *   --apply              write (default is a dry run)
 *   --kind <k>           library | uploads
 *   --limit <n>          stop after n files (library) or videos (uploads)
 *   --video-id <n>       only this Video.id (repeatable)
 *   --after-id <n>       skip Video.id up to n (the last id printed by an earlier run)
 *   --batch-size <n>     videos per round (default 100)
 *   --concurrency <n>    files in flight at once (default 8)
 *   --probe              link one file to a throwaway name, check it, remove it
 *
 * Safe to re-run: files already linked are not linked again, rows already repointed are not
 * selected again. Steps run in the order link -> register -> database, so a crash leaves only
 * harmless state (an unreferenced link or registration stays cold). Never copies: if the server
 * refuses to hard-link, the run stops. Output goes to scripts/.cache/tier-hostbrr-videos/<run>/.
 * Needs DATABASE_URL, the HOSTBRR_* settings (including HOSTBRR_PUBLIC_DIR) and, with --apply,
 * MEDIA_BASE_URL and MEDIA_API_KEY, as in .env.example. See docs/HOSTBRR_INGESTION_MIGRATION.md.
 */
import '../hostbrr-migration/env';
import { randomBytes } from 'crypto';
import fs from 'fs';
import path from 'path';
import { parseArgs } from 'util';
import { connect, inTransaction, maskUrl, type Db } from '../hostbrr-migration/db';
import { writePathUpdate } from '../hostbrr-migration/steps/videos';
import { deleteTieredMedia, registerMedia } from '../../src/lib/media/mediaService';
import { classifyLink, LIBRARY_PREFIX_SQL_RE, libraryVaultPath, uploadVaultPath, type LinkState } from './paths';
import { LinkRefused, withVaultLinker, type VaultLinker } from './vault';

const LOCK_KEY = 'hostbrr-ingestion-migration';

const USAGE = `Usage: npx tsx scripts/tier-hostbrr-videos/main.ts [--apply] [--kind uploads|library] [--limit n]
         [--video-id n]... [--after-id n] [--batch-size n] [--concurrency n] [--probe] [--help]`;

function parse() {
  try {
    return parseArgs({
      options: {
        apply: { type: 'boolean', default: false },
        kind: { type: 'string', default: 'uploads' },
        limit: { type: 'string' },
        'video-id': { type: 'string', multiple: true },
        'after-id': { type: 'string', default: '0' },
        'batch-size': { type: 'string', default: '100' },
        concurrency: { type: 'string', default: '8' },
        probe: { type: 'boolean', default: false },
        help: { type: 'boolean', default: false },
      },
    }).values;
  } catch (err) {
    console.error(`${err instanceof Error ? err.message : err}\n${USAGE}`);
    process.exit(1);
  }
}

const args = parse();

function positiveInt(value: string, flag: string, allowZero = false): number {
  const n = Number(value);
  if (!Number.isInteger(n) || n < (allowZero ? 0 : 1))
    throw new Error(`${flag} must be a ${allowZero ? 'non-negative' : 'positive'} integer`);
  return n;
}

interface Options {
  apply: boolean;
  kind: 'library' | 'uploads';
  limit: number | undefined;
  videoIds: number[] | undefined;
  afterId: number;
  batchSize: number;
  concurrency: number;
  probe: boolean;
}

function options(): Options {
  const kind = args.kind;
  if (kind !== 'library' && kind !== 'uploads') throw new Error('--kind must be "library" or "uploads"');
  if (args.apply && args.probe) throw new Error('--probe is a dry-run check; run it without --apply');
  if (kind === 'library') {
    console.warn(
      'WARNING: --kind library is superseded. Library videos are registered on their first watch and the ' +
        'recent ones are copied by scripts/warm-r2; a bulk run registers every library video at once and can ' +
        "exhaust the media Worker's daily Cloudflare limits.",
    );
  }
  return {
    apply: args.apply === true,
    kind,
    limit: args.limit ? positiveInt(args.limit, '--limit') : undefined,
    videoIds: args['video-id']?.map((v) => positiveInt(v, '--video-id')),
    afterId: positiveInt(args['after-id'] ?? '0', '--after-id', true),
    batchSize: positiveInt(args['batch-size'] ?? '100', '--batch-size'),
    concurrency: positiveInt(args.concurrency ?? '8', '--concurrency'),
    probe: args.probe === true,
  };
}

/** Every setting the run needs, reported together before anything connects. */
function requireEnv(apply: boolean): string {
  const needed = [
    'DATABASE_URL',
    'HOSTBRR_SFTP_HOST',
    'HOSTBRR_SFTP_USER',
    'HOSTBRR_SFTP_HOST_FINGERPRINT',
    'HOSTBRR_VAULT_DIR',
    'HOSTBRR_PUBLIC_DIR',
    ...(apply ? ['MEDIA_API_KEY'] : []),
  ];
  const missing = needed.filter((name) => !process.env[name]);
  if (apply && !process.env.MEDIA_BASE_URL && !process.env.NEXT_PUBLIC_MEDIA_BASE_URL) {
    missing.push('MEDIA_BASE_URL');
  }
  if (!process.env.HOSTBRR_SFTP_PASSWORD && !process.env.HOSTBRR_SFTP_PRIVATE_KEY) {
    missing.push('HOSTBRR_SFTP_PASSWORD or HOSTBRR_SFTP_PRIVATE_KEY');
  }
  if (missing.length) throw new Error(`Missing settings (.env.local or .env): ${missing.join(', ')}`);
  return process.env.DATABASE_URL as string;
}

interface UnitFile {
  from: string;
  to: string;
}

/** What is switched together: one library file (all videos using it), or all of an upload's renditions. */
interface Unit {
  videoIds: number[];
  files: UnitFile[];
  createdAt: Date;
  durationSec: number | null;
  /** Video.fileSize, compared with the real size for library files (one file per video). */
  fileSize: string | null;
}

interface FileCheck extends UnitFile {
  publicSize: number | null;
  vaultSize: number | null;
  state: LinkState;
  sizeBytes: number | null;
  linked: boolean;
}

type UnitState = LinkState | 'unmappable';

interface Outcome {
  unit: Unit;
  checks: FileCheck[];
  state: UnitState;
  applied: boolean;
  registered: boolean;
  error: string | null;
}

interface VideoRow {
  id: number;
  originalFile: string;
  duration: number | null;
  createdAt: Date;
  fileSize: string | null;
  transcodePaths: string[];
}

const videoFilter = (opts: Options, params: unknown[]): string =>
  opts.videoIds ? ` AND v.id = ANY($${params.push(opts.videoIds)}::int[])` : '';

/** Videos whose files this kind of run moves, after `lastId`, lowest id first. */
function selection(opts: Options, lastId: number): { where: string; params: unknown[] } {
  const params: unknown[] = [lastId];
  const filter = videoFilter(opts, params);
  if (opts.kind === 'library') {
    params.push(LIBRARY_PREFIX_SQL_RE);
    return { where: `v.id > $1 AND v."originalFile" ~* $${params.length}${filter}`, params };
  }
  // Renditions under videos/, and the original of videos that have none (as migrate-videos-to-hostbrr.ts).
  return {
    where: `v.id > $1${filter} AND (
      EXISTS (SELECT 1 FROM "VideoTranscode" t WHERE t."videoId" = v.id AND t."filePath" LIKE 'videos/%')
      OR (v."originalFile" LIKE 'videos/%' AND NOT EXISTS (SELECT 1 FROM "VideoTranscode" t WHERE t."videoId" = v.id)))`,
    params,
  };
}

async function countUnits(db: Db, opts: Options): Promise<number> {
  const { where, params } = selection(opts, opts.afterId);
  const what = opts.kind === 'library' ? 'count(DISTINCT v."originalFile")' : 'count(*)';
  const { rows } = await db.query<{ n: string }>(`SELECT ${what} AS n FROM "Video" v WHERE ${where}`, params);
  const total = Number(rows[0].n);
  return opts.limit ? Math.min(total, opts.limit) : total;
}

async function nextVideos(db: Db, opts: Options, lastId: number, size: number): Promise<VideoRow[]> {
  const { where, params } = selection(opts, lastId);
  params.push(size);
  const { rows } = await db.query<VideoRow>(
    `SELECT v.id, v."originalFile", v.duration, v."createdAt", v."fileSize"::text AS "fileSize",
            COALESCE((SELECT array_agg(t."filePath" ORDER BY t.id) FROM "VideoTranscode" t
                      WHERE t."videoId" = v.id AND t."filePath" LIKE 'videos/%'), '{}') AS "transcodePaths"
     FROM "Video" v WHERE ${where} ORDER BY v.id LIMIT $${params.length}`,
    params,
  );
  return rows;
}

/** Units for a page of videos; files with no vault name come back in `unmappable`. */
function toUnits(kind: Options['kind'], rows: VideoRow[]): { units: Unit[]; unmappable: Unit[] } {
  const units: Unit[] = [];
  const unmappable: Unit[] = [];
  const byFile = new Map<string, Unit>();
  for (const row of rows) {
    const sources =
      kind === 'library' ? [row.originalFile] : row.transcodePaths.length ? row.transcodePaths : [row.originalFile];
    const files: UnitFile[] = [];
    let ok = true;
    for (const from of sources) {
      const to = kind === 'library' ? libraryVaultPath(from) : uploadVaultPath(from);
      if (to) files.push({ from, to });
      else ok = false;
    }
    const unit: Unit = {
      videoIds: [row.id],
      files,
      createdAt: row.createdAt,
      durationSec: row.duration,
      fileSize: kind === 'library' ? row.fileSize : null,
    };
    if (!ok) {
      unmappable.push({ ...unit, files: sources.map((from) => ({ from, to: '' })) });
      continue;
    }
    const shared = kind === 'library' ? byFile.get(row.originalFile) : undefined;
    if (shared) {
      // The publish date is the earliest of the videos sharing the file (rows come in id order).
      shared.videoIds.push(row.id);
      if (row.createdAt < shared.createdAt) shared.createdAt = row.createdAt;
      shared.durationSec ??= row.duration;
      continue;
    }
    if (kind === 'library') byFile.set(row.originalFile, unit);
    units.push(unit);
  }
  return { units, unmappable };
}

/** Sizes and classification of each file of a unit (read-only on the box). */
async function inspect(linker: VaultLinker, unit: Unit): Promise<Outcome> {
  const checks: FileCheck[] = [];
  for (const file of unit.files) {
    // eslint-disable-next-line no-await-in-loop
    const [publicSize, vaultSize] = [await linker.publicSize(file.from), await linker.vaultSize(file.to)];
    const state = classifyLink(publicSize, vaultSize);
    checks.push({ ...file, publicSize, vaultSize, state, sizeBytes: vaultSize ?? publicSize, linked: false });
  }
  const states = checks.map((c) => c.state);
  const state: LinkState = states.includes('missing-source')
    ? 'missing-source'
    : states.includes('conflict')
    ? 'conflict'
    : states.includes('link')
    ? 'link'
    : 'already-linked';
  return { unit, checks, state, applied: false, registered: false, error: null };
}

function problem(opts: Options, check: FileCheck): string | null {
  if (check.state === 'missing-source') {
    return opts.kind === 'uploads'
      ? `${check.from} is not on the HostBrr public site; use scripts/migrate-videos-to-hostbrr.ts`
      : `${check.from} is not on the HostBrr public site`;
  }
  if (check.state === 'conflict') {
    return `${check.to} in the vault has ${check.vaultSize} bytes, ${check.from} has ${check.publicSize}`;
  }
  return null;
}

/** Runs `fn` over `items`, `size` at a time. `fn` must handle its own errors. */
async function pool<T>(items: T[], size: number, fn: (item: T) => Promise<void>, stop: () => boolean): Promise<void> {
  let next = 0;
  const worker = async () => {
    while (next < items.length && !stop()) {
      const item = items[next];
      next += 1;
      // eslint-disable-next-line no-await-in-loop
      await fn(item);
    }
  };
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, worker));
}

const errorText = (err: unknown): string => (err instanceof Error ? err.message : String(err));

class Counters {
  units = 0;
  filesToLink = 0;
  alreadyLinked = 0;
  missingSource = 0;
  conflict = 0;
  unmappable = 0;
  linked = 0;
  registered = 0;
  repointed = 0;
  failed = 0;
  sizeMismatch = 0;
  noDuration = 0;
}

/** Applies the link and registration steps of one batch's outcomes (phases A and B). */
async function linkAndRegister(opts: Options, outcomes: Outcome[], counters: Counters): Promise<LinkRefused | null> {
  let refused: LinkRefused | null = null;
  const stop = () => refused !== null;

  await withVaultLinker(async (linker) => {
    await pool(
      outcomes,
      opts.concurrency,
      async (o) => {
        try {
          const done = await inspect(linker, o.unit);
          Object.assign(o, done);
          const bad = o.checks.map((c) => problem(opts, c)).find((p) => p);
          if (bad) {
            o.error = bad;
            return;
          }
          for (const check of o.checks) {
            if (check.state === 'link') {
              // eslint-disable-next-line no-await-in-loop
              check.sizeBytes = await linker.link(check.from, check.to);
              check.linked = true;
              counters.linked += 1;
            } else counters.alreadyLinked += 1;
          }
          const [only] = o.checks;
          if (o.unit.fileSize != null && o.checks.length === 1 && only.sizeBytes !== Number(o.unit.fileSize)) {
            counters.sizeMismatch += 1;
            console.warn(
              `  warning: ${only.from} is ${only.sizeBytes} bytes on the box, Video.fileSize says ${o.unit.fileSize}`,
            );
          }
        } catch (err) {
          if (err instanceof LinkRefused) refused = err;
          o.error = errorText(err);
        }
      },
      stop,
    );
  });

  await pool(
    // Only units whose files were all checked and linked (a run that stopped early leaves some untouched).
    outcomes.filter((o) => !o.error && o.checks.length === o.unit.files.length && o.checks.length > 0),
    opts.concurrency,
    async (o) => {
      try {
        if (o.unit.durationSec == null) counters.noDuration += 1;
        for (const check of o.checks) {
          // eslint-disable-next-line no-await-in-loop
          await registerMedia(check.to, {
            sizeBytes: check.sizeBytes as number,
            durationSec: o.unit.durationSec,
            publishedAt: o.unit.createdAt,
          });
        }
        o.registered = true;
        counters.registered += 1;
      } catch (err) {
        o.error = errorText(err);
      }
    },
    () => false,
  );
  return refused;
}

/** Repoints the rows of one unit in one transaction (phase C); returns how many rows changed. */
async function repoint(db: Db, opts: Options, unit: Unit): Promise<number> {
  let changed = 0;
  const update = async (sql: string, params: unknown[]) => {
    changed += (await db.query(sql, params)).rowCount ?? 0;
  };
  await inTransaction(db, async () => {
    if (opts.kind === 'library') {
      const [{ from, to }] = unit.files;
      for (const id of unit.videoIds) {
        // A video that changed or went away since the page was read is left alone.
        // eslint-disable-next-line no-await-in-loop
        const { rows } = await db.query<{ originalFile: string }>(
          `SELECT "originalFile" FROM "Video" WHERE id = $1 FOR UPDATE`,
          [id],
        );
        if (rows[0]?.originalFile !== from) continue;
        // eslint-disable-next-line no-await-in-loop
        await writePathUpdate(db, id, from, to);
        // The public name is kept for rollback: the vault name no longer carries the creator uuid.
        // eslint-disable-next-line no-await-in-loop
        await update(
          `UPDATE "Video" SET "sourceMetadata" = jsonb_set(COALESCE("sourceMetadata", '{}'::jsonb), '{hostbrrPublicPath}', to_jsonb($2::text))
           WHERE id = $1`,
          [id, from],
        );
      }
      await update(`UPDATE "VideoTranscode" SET "filePath" = $2 WHERE "filePath" = $1`, [from, to]);
    } else {
      for (const { from, to } of unit.files) {
        // The four places the file is named, as in scripts/migrate-videos-to-hostbrr.ts.
        // eslint-disable-next-line no-await-in-loop
        await update(`UPDATE "VideoTranscode" SET "filePath" = $2 WHERE "filePath" = $1`, [from, to]);
        // eslint-disable-next-line no-await-in-loop
        await update(`UPDATE "Video" SET "originalFile" = $2 WHERE "originalFile" = $1`, [from, to]);
        // eslint-disable-next-line no-await-in-loop
        await update(`UPDATE "Video" SET "videoFileName" = $2 WHERE "videoFileName" = $1`, [from, to]);
        // eslint-disable-next-line no-await-in-loop
        await update(`UPDATE "VisualMedia" SET "fileName" = $2 WHERE "fileName" = $1 AND type = 'VIDEO'`, [from, to]);
      }
    }
  });
  return changed;
}

/** Links one real file to a throwaway name, checks it and removes the name. */
async function probe(candidate: FileCheck): Promise<void> {
  const name = `media/lib-probe-${randomBytes(4).toString('hex')}.mp4`;
  console.log(`\nProbe: hard-linking ${candidate.from} -> ${name}`);
  await withVaultLinker(async (linker) => {
    try {
      const size = await linker.link(candidate.from, name);
      if (size !== candidate.publicSize)
        throw new Error(`the link has ${size} bytes, the file has ${candidate.publicSize}`);
      console.log('  PASS  hard links work between the public site and the vault');
    } catch (err) {
      if (!(err instanceof LinkRefused)) throw err;
      console.log(`  FAIL  ${err.message}`);
      console.log('        Different filesystems or hard links not allowed; nothing was copied.');
      process.exitCode = 1;
    } finally {
      await linker.unlinkVault(name).catch((err) => console.error(`  could not remove ${name}: ${errorText(err)}`));
    }
  });
}

async function main(): Promise<void> {
  if (args.help) {
    console.log(USAGE);
    return;
  }
  const opts = options();
  const databaseUrl = requireEnv(opts.apply);

  console.log(`Tiering the ${opts.kind} (${opts.apply ? 'APPLY' : 'dry run; add --apply to write'})`);
  console.log(`  database: ${maskUrl(databaseUrl)}`);
  const db = await connect(databaseUrl, { readOnly: !opts.apply });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const dir = path.resolve('scripts/.cache/tier-hostbrr-videos', `${stamp}-${opts.apply ? 'apply' : 'dry-run'}`);
  fs.mkdirSync(dir, { recursive: true });
  const results = fs.createWriteStream(path.join(dir, 'results.jsonl'));
  const counters = new Counters();
  const samples: string[] = [];
  let probeCandidate: FileCheck | null = null;
  let lastId = opts.afterId;
  let aborted: string | null = null;
  try {
    if (opts.apply) {
      const { rows } = await db.query<{ locked: boolean }>('SELECT pg_try_advisory_lock(hashtext($1)) AS locked', [
        LOCK_KEY,
      ]);
      if (!rows[0].locked) throw new Error('Another migration run holds the lock on the database');
    }
    const total = await countUnits(db, opts);
    console.log(
      `  ${total} ${opts.kind === 'library' ? 'file(s)' : 'video(s)'} selected (after Video.id ${opts.afterId})\n`,
    );

    const write = (o: Outcome) =>
      results.write(
        `${JSON.stringify({
          videoIds: o.unit.videoIds,
          files: o.checks.length
            ? o.checks.map(({ from, to, sizeBytes, state, linked }) => ({ from, to, sizeBytes, state, linked }))
            : o.unit.files,
          state: o.state,
          applied: o.applied,
          error: o.error,
        })}\n`,
      );

    while (counters.units + counters.unmappable < total) {
      // eslint-disable-next-line no-await-in-loop
      const rows = await nextVideos(db, opts, lastId, opts.batchSize);
      if (!rows.length) break;
      const { units: all, unmappable: skipped } = toUnits(opts.kind, rows);
      const room = total - counters.units - counters.unmappable;
      const units = all.slice(0, room);
      // A limit that cuts a page short resumes after the last video that was kept.
      lastId = units.length < all.length ? all[units.length].videoIds[0] - 1 : rows[rows.length - 1].id;
      counters.units += units.length;

      // (Those past the cut are met again on the next page.)
      for (const u of skipped.filter((x) => x.videoIds[0] <= lastId)) {
        counters.unmappable += 1;
        const o: Outcome = {
          unit: u,
          checks: [],
          state: 'unmappable',
          applied: false,
          registered: false,
          error: 'no vault name for this path',
        };
        write(o);
        console.warn(`  unmappable (skipped): Video ${u.videoIds[0]} ${u.files.map((f) => f.from).join(', ')}`);
      }

      const outcomes: Outcome[] = units.map((unit) => ({
        unit,
        checks: [],
        state: 'link',
        applied: false,
        registered: false,
        error: null,
      }));

      if (!opts.apply) {
        // eslint-disable-next-line no-await-in-loop
        await withVaultLinker((linker) =>
          pool(
            outcomes,
            opts.concurrency,
            async (o) => {
              try {
                Object.assign(o, await inspect(linker, o.unit));
              } catch (err) {
                o.error = errorText(err);
              }
            },
            () => false,
          ),
        );
        for (const o of outcomes) {
          if (o.unit.durationSec == null) counters.noDuration += 1;
          if (o.error) counters.failed += 1;
          else if (o.state === 'missing-source') counters.missingSource += 1;
          else if (o.state === 'conflict') counters.conflict += 1;
          for (const c of o.checks) {
            if (c.state === 'link') counters.filesToLink += 1;
            if (c.state === 'already-linked') counters.alreadyLinked += 1;
            probeCandidate ??= c.state === 'link' ? c : null;
            if (samples.length < 50) samples.push(`  ${c.from} -> ${c.to}  [${c.state}]`);
          }
          write(o);
        }
        console.log(
          `[${counters.units + counters.unmappable}/${total}] to link ${counters.filesToLink}, already ${
            counters.alreadyLinked
          }, missing ${counters.missingSource}, conflict ${counters.conflict}, last id ${lastId}`,
        );
        continue;
      }

      // eslint-disable-next-line no-await-in-loop
      const refused = await linkAndRegister(opts, outcomes, counters);
      for (const o of outcomes) {
        if (o.checks.some((c) => c.state === 'missing-source')) counters.missingSource += 1;
        if (o.checks.some((c) => c.state === 'conflict')) counters.conflict += 1;
      }

      // Phase C: one transaction per unit on the shared connection, so one after another.
      for (const o of outcomes) {
        if (o.error || !o.registered) continue;
        try {
          // eslint-disable-next-line no-await-in-loop
          const changed = await repoint(db, opts, o.unit);
          if (changed === 0) {
            // Everything that used the file was deleted meanwhile: remove the vault name and registration.
            // eslint-disable-next-line no-await-in-loop
            await deleteTieredMedia(o.checks.map((c) => c.to));
            o.error = 'no longer used by any video or post; removed the vault link and registration';
          } else {
            o.applied = true;
            counters.repointed += 1;
          }
        } catch (err) {
          o.error = errorText(err);
        }
      }
      for (const o of outcomes) {
        if (o.error) {
          counters.failed += 1;
          console.error(`  FAILED Video ${o.unit.videoIds.join(',')} ${o.unit.files[0]?.from}: ${o.error}`);
        }
        write(o);
      }
      console.log(
        `[${counters.units + counters.unmappable}/${total}] linked ${counters.linked}, already ${
          counters.alreadyLinked
        }, registered ${counters.registered}, repointed ${counters.repointed}, failed ${
          counters.failed
        }, last id ${lastId} (--after-id to skip past)`,
      );
      if (refused) {
        aborted = `The server refused to hard-link: ${refused.message}. Nothing was copied; stopping.`;
        break;
      }
    }

    if (!opts.apply) {
      for (const line of samples) console.log(line);
      if (counters.units > samples.length) console.log(`  ... and more in ${path.join(dir, 'results.jsonl')}`);
    }
    if (opts.probe) {
      if (probeCandidate) await probe(probeCandidate);
      else console.log('\nProbe: no file in state "link" to try (everything is already linked or missing).');
    }
  } finally {
    const summary = { mode: opts.apply ? 'apply' : 'dry-run', kind: opts.kind, lastId, aborted, ...counters };
    fs.writeFileSync(path.join(dir, 'summary.json'), `${JSON.stringify(summary, null, 2)}\n`);
    await new Promise<void>((resolve) => {
      results.end(resolve);
    });
    await db.end().catch(() => undefined);
    console.log(`\nSummary: ${JSON.stringify(summary)}`);
    console.log(`Results: ${dir}/results.jsonl`);
  }
  if (counters.noDuration) {
    console.log(`Note: ${counters.noDuration} video(s) have no duration; the bandwidth rule cannot apply to them.`);
  }
  if (aborted) {
    console.error(aborted);
    process.exitCode = 1;
  } else if (opts.apply && counters.failed > 0) {
    console.error(`${counters.failed} item(s) failed; see results.jsonl. Re-run to retry them.`);
    process.exitCode = 1;
  }
}

main()
  .catch((err) => {
    console.error(errorText(err));
    process.exitCode = 1;
  })
  // The app's media health check (imported through mediaService) may hold timers open.
  .finally(() => setTimeout(() => process.exit(), 100).unref());
