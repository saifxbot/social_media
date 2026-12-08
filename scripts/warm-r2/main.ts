/*
 * Copies every video published in a window to Cloudflare R2 ahead of time, instead of waiting for
 * viewers: once at launch (`--since 6m`) and every day (`--since 14d`) so new YouTube scrapes
 * reach R2 without a viewer. HostBrr keeps every master; this only asks the media Worker to copy.
 *
 *   npx tsx scripts/warm-r2/main.ts --since 6m                         # dry run: counts and GB, registers and copies nothing
 *   npx tsx scripts/warm-r2/main.ts --since 6m --apply --max-gb 1500   # one night's share of the launch copy
 *   npx tsx scripts/warm-r2/main.ts --since 14d --apply                # the daily run
 *
 * Options:
 *   --since <n>d|<n>m   videos created in the last n days / calendar months (required)
 *   --apply             register and copy (default is a dry run: reads only the database, no Worker calls)
 *   --kind <k>          all (default) | library (YouTube library) | uploads (user uploads)
 *   --limit <n>         stop starting copies after n videos
 *   --max-gb <n>        stop starting copies once the videos started add up to n GB
 *   --concurrency <n>   copies in flight at once (default 4)
 *   --batch-size <n>    rows per database fetch (default 500)
 *
 * Newest videos first. A video the Worker doesn't know is registered first (library videos with
 * ?ifAbsent=1); one already in R2 (hot or promoting) is skipped, so re-running is safe. A copy
 * is a manual promotion, which the Worker's daily caps don't limit: --limit and --max-gb are the
 * brake, so a launch warm-up can be spread over several nights. Each copy is followed until the
 * Worker says hot (done), cold with an error (failed) or 30 minutes pass (reported as still
 * copying; the Worker finishes it). Ctrl+C stops starting new work and writes the summary.
 *
 * Needs DATABASE_URL, MEDIA_BASE_URL, MEDIA_API_KEY and VIDEO_FILES_BASE_URL or BUNNY_CDN_BASE
 * (a file's size is read from there when the database has none), as in .env.example.
 * Output goes to scripts/.cache/warm-r2/<run>/ (results.jsonl, summary.json).
 */
import '../hostbrr-migration/env';
import fs from 'fs';
import path from 'path';
import { parseArgs } from 'util';
import { connect, maskUrl, streamQuery } from '../hostbrr-migration/db';
import { registerLibraryVideo, registerMedia } from '../../src/lib/media/mediaService';
import { mediaBaseUrl, tieredUrl } from '../../src/lib/media/tiering';
import { publicFileBase } from '../../src/lib/storage/bunnyCdn';
import {
  classifyPath,
  parseSince,
  stopReason,
  type Classified,
  type CopyLimits,
  type CopyTotals,
  type Kind,
} from './plan';

const USAGE = `Usage: npx tsx scripts/warm-r2/main.ts --since <n>d|<n>m [--apply] [--kind all|library|uploads]
         [--limit n] [--max-gb n] [--concurrency n] [--batch-size n] [--help]`;

const POLL_INTERVAL_MS = 5_000;
const COPY_TIMEOUT_MS = 30 * 60_000;
const REQUEST_TIMEOUT_MS = 15_000;
const RETRIES = 3;
/** Videos checked at once; only `--concurrency` of them are copying at any moment. */
const CHECK_CONCURRENCY = 16;
const PROGRESS_EVERY = 100;

function parse() {
  try {
    return parseArgs({
      options: {
        since: { type: 'string' },
        apply: { type: 'boolean', default: false },
        kind: { type: 'string', default: 'all' },
        limit: { type: 'string' },
        'max-gb': { type: 'string' },
        concurrency: { type: 'string', default: '4' },
        'batch-size': { type: 'string', default: '500' },
        help: { type: 'boolean', default: false },
      },
    }).values;
  } catch (err) {
    console.error(`${err instanceof Error ? err.message : err}\n${USAGE}`);
    return process.exit(1);
  }
}

function positiveInt(value: string, flag: string): number {
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1) throw new Error(`${flag} must be a positive integer`);
  return n;
}

interface Options {
  interval: string;
  since: string;
  apply: boolean;
  kind: 'all' | Kind;
  limits: CopyLimits;
  concurrency: number;
  batchSize: number;
}

function options(args: ReturnType<typeof parse>): Options {
  if (!args.since) throw new Error('--since is required, e.g. --since 6m or --since 14d');
  const { interval, label } = parseSince(args.since);
  const { kind } = args;
  if (kind !== 'all' && kind !== 'library' && kind !== 'uploads')
    throw new Error('--kind must be all, library or uploads');
  let maxBytes: number | undefined;
  if (args['max-gb'] !== undefined) {
    const gb = Number(args['max-gb']);
    if (!Number.isFinite(gb) || gb <= 0) throw new Error('--max-gb must be a positive number');
    maxBytes = gb * 1e9;
  }
  return {
    interval,
    since: label,
    apply: args.apply === true,
    kind,
    limits: { limit: args.limit ? positiveInt(args.limit, '--limit') : undefined, maxBytes },
    concurrency: positiveInt(args.concurrency ?? '4', '--concurrency'),
    batchSize: positiveInt(args['batch-size'] ?? '500', '--batch-size'),
  };
}

/** Every setting the run needs, reported together before anything connects. */
function requireEnv(): string {
  const missing = ['DATABASE_URL', 'MEDIA_API_KEY'].filter((name) => !process.env[name]);
  if (!mediaBaseUrl()) missing.push('MEDIA_BASE_URL');
  if (!process.env.VIDEO_FILES_BASE_URL && !process.env.BUNNY_CDN_BASE)
    missing.push('VIDEO_FILES_BASE_URL or BUNNY_CDN_BASE');
  if (missing.length) throw new Error(`Missing settings (.env.local or .env): ${missing.join(', ')}`);
  return process.env.DATABASE_URL as string;
}

const sleep = (ms: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });

let interrupted = false;
process.on('SIGINT', () => {
  if (interrupted) process.exit(130);
  interrupted = true;
  console.log('\nStopping: no new videos are started; writing the summary (Ctrl+C again to quit at once).');
});

// ---- media Worker ----

/** A call to the Worker: 15 s timeout, 3 retries with backoff on network errors, 5xx and 429. */
async function workerCall(apiPath: string, init: RequestInit = {}): Promise<Response> {
  for (let attempt = 0; ; attempt += 1) {
    try {
      // eslint-disable-next-line no-await-in-loop
      const res = await fetch(`${mediaBaseUrl()}${apiPath}`, {
        ...init,
        headers: { authorization: `Bearer ${process.env.MEDIA_API_KEY}`, 'content-type': 'application/json' },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      if ((res.status >= 500 || res.status === 429) && attempt < RETRIES) {
        // eslint-disable-next-line no-await-in-loop
        await res.body?.cancel().catch(() => undefined);
      } else {
        return res;
      }
    } catch (err) {
      if (attempt >= RETRIES) throw err;
    }
    // eslint-disable-next-line no-await-in-loop
    await sleep(1_000 * 2 ** attempt);
  }
}

interface WorkerVideo {
  tier: 'cold' | 'promoting' | 'hot' | 'demoting';
  sizeBytes: number;
  lastError: string | null;
}

/** The Worker's record of a video, or null when it doesn't know it. */
async function getVideo(id: string): Promise<WorkerVideo | null> {
  const res = await workerCall(`/api/videos/${id}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Worker answered ${res.status} for ${id}`);
  return (await res.json()) as WorkerVideo;
}

/** Retries a registration a few times: it is the one Worker call the app's own client doesn't retry. */
async function withRetries<T>(fn: () => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt += 1) {
    try {
      // eslint-disable-next-line no-await-in-loop
      return await fn();
    } catch (err) {
      if (attempt >= RETRIES) throw err;
      // eslint-disable-next-line no-await-in-loop
      await sleep(1_000 * 2 ** attempt);
    }
  }
}

/** Size of a file from its Content-Length (redirects followed, as the Worker redirects to HostBrr), or null. */
async function headSize(url: string | null): Promise<number | null> {
  if (!url) return null;
  try {
    const res = await fetch(url, {
      method: 'HEAD',
      redirect: 'follow',
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    const length = Number(res.headers.get('content-length'));
    return res.ok && Number.isSafeInteger(length) && length > 0 ? length : null;
  } catch {
    return null;
  }
}

// ---- candidates ----

interface Row {
  id: number;
  originalFile: string | null;
  videoFileName: string | null;
  fileSize: string | null;
  duration: number | null;
  createdAt: Date;
}

interface Candidate {
  videoId: number;
  kind: Kind;
  workerId: string;
  registerAs: 'library' | 'media';
  path: string;
  fileSize: number;
  duration: number | null;
  createdAt: Date;
}

interface Selection {
  candidates: Candidate[];
  rows: number;
  notServed: Map<string, number>;
  duplicates: number;
  filteredOut: number;
}

const SELECT_SQL = `SELECT id, "originalFile", "videoFileName", "fileSize"::text AS "fileSize", duration, "createdAt"
  FROM "Video"
  WHERE "createdAt" >= now() - $1::interval AND status = 'READY' AND visibility = 'PUBLIC' AND "moderationStatus" = 'ACTIVE'
  ORDER BY "createdAt" DESC, id DESC`;

/**
 * Reads the window newest first (read-only) and keeps the videos the Worker serves. The cursor
 * lives in one transaction, so everything is collected first and the slow Worker work follows.
 * Videos sharing one file are listed once.
 */
async function select(databaseUrl: string, opts: Options): Promise<Selection> {
  const db = await connect(databaseUrl, { readOnly: true });
  const result: Selection = { candidates: [], rows: 0, notServed: new Map(), duplicates: 0, filteredOut: 0 };
  const seen = new Set<string>();
  try {
    for await (const batch of streamQuery<Row>(db, SELECT_SQL, [opts.interval], opts.batchSize)) {
      for (const row of batch) {
        result.rows += 1;
        const played: Classified = classifyPath(row.videoFileName || row.originalFile);
        if (!played.served) {
          result.notServed.set(played.reason, (result.notServed.get(played.reason) ?? 0) + 1);
        } else if (opts.kind !== 'all' && played.kind !== opts.kind) {
          result.filteredOut += 1;
        } else if (seen.has(played.workerId)) {
          result.duplicates += 1;
        } else {
          seen.add(played.workerId);
          result.candidates.push({
            videoId: row.id,
            kind: played.kind,
            workerId: played.workerId,
            registerAs: played.registerAs,
            path: played.path,
            fileSize: Number(row.fileSize ?? 0),
            duration: row.duration,
            createdAt: row.createdAt,
          });
        }
      }
    }
  } finally {
    await db.end();
  }
  return result;
}

// ---- one video ----

type Action = 'already-in-r2' | 'promote' | 'register+promote' | 'copy-unless-in-r2';
type Outcome = 'skipped' | 'planned' | 'done' | 'still copying' | 'failed' | 'not started';

interface ResultRow {
  id: string;
  path: string;
  kind: Kind;
  action: Action | 'none';
  sizeBytes: number | null;
  result: Outcome;
  error: string | null;
}

/** `size` places that tasks take one at a time; a task waits for a free one. */
function createSlots(size: number) {
  let free = size;
  const waiting: Array<() => void> = [];
  return {
    async acquire(): Promise<void> {
      if (free > 0) {
        free -= 1;
        return;
      }
      await new Promise<void>((resolve) => {
        waiting.push(resolve);
      });
    },
    release(): void {
      const next = waiting.shift();
      if (next) next();
      else free += 1;
    },
  };
}

/** The file's size for a video the Worker doesn't know: the database's, else the file itself. */
async function registrationSize(c: Candidate): Promise<number | null> {
  if (c.fileSize > 0) return c.fileSize;
  return headSize(c.registerAs === 'library' ? `${publicFileBase(c.path)}/${c.path}` : tieredUrl(c.path));
}

async function register(c: Candidate, sizeBytes: number): Promise<void> {
  const file = { sizeBytes, durationSec: c.duration, publishedAt: c.createdAt };
  await withRetries(async () => {
    if (c.registerAs === 'library') {
      if (!(await registerLibraryVideo(c.path, file))) throw new Error('Worker refused the library registration');
    } else {
      await registerMedia(c.path, file);
    }
  });
}

/** Asks for the copy, then follows it. 'still copying' means the Worker carries on without us. */
async function copyToR2(id: string): Promise<{ result: Outcome; error: string | null }> {
  const res = await workerCall(`/api/videos/${id}/promote`, { method: 'POST' });
  if (!res.ok) return { result: 'failed', error: `promote answered ${res.status}` };
  let video = (await res.json()) as WorkerVideo;
  const deadline = Date.now() + COPY_TIMEOUT_MS;
  for (;;) {
    if (video.tier === 'hot') return { result: 'done', error: null };
    if (video.tier === 'cold') {
      return { result: 'failed', error: video.lastError ?? 'the Worker did not start the copy' };
    }
    if (interrupted || Date.now() >= deadline) return { result: 'still copying', error: null };
    // eslint-disable-next-line no-await-in-loop
    await sleep(POLL_INTERVAL_MS);
    // eslint-disable-next-line no-await-in-loop
    const next = await getVideo(id);
    if (!next) return { result: 'failed', error: 'the Worker no longer knows this video' };
    video = next;
  }
}

class Run {
  readonly slots: ReturnType<typeof createSlots>;

  readonly totals: CopyTotals = { started: 0, bytes: 0 };

  /** Set once a limit is reached: no further video is checked. */
  stopped: 'limit' | 'max-gb' | null = null;

  constructor(readonly opts: Options) {
    this.slots = createSlots(opts.concurrency);
  }

  /**
   * Counts a copy as started, or says why none may be. No waiting in between, so videos checked
   * at the same time can't overshoot a limit.
   */
  tryStart(sizeBytes: number): 'limit' | 'max-gb' | 'interrupted' | null {
    this.stopped ||= stopReason(this.totals, this.opts.limits);
    if (this.stopped || interrupted) return this.stopped ?? 'interrupted';
    this.totals.started += 1;
    this.totals.bytes += sizeBytes;
    return null;
  }
}

async function handle(run: Run, c: Candidate): Promise<ResultRow> {
  const row = (
    action: ResultRow['action'],
    sizeBytes: number | null,
    result: Outcome,
    error: string | null = null,
  ): ResultRow => ({
    id: c.workerId,
    path: c.path,
    kind: c.kind,
    action,
    sizeBytes,
    result,
    error,
  });
  // A dry run reads only the database: checking 80,000 videos with the Worker would use most of
  // the free plan's 100,000 requests a day and could stop playback. Videos already in R2 are
  // therefore counted as planned too, and sizes the database lacks stay unknown.
  if (!run.opts.apply) {
    const size = c.fileSize > 0 ? c.fileSize : null;
    const refused = run.tryStart(size ?? 0);
    if (refused) return row('copy-unless-in-r2', size, 'not started', refused);
    return row('copy-unless-in-r2', size, 'planned', size === null ? 'size not in the database' : null);
  }

  let known: WorkerVideo | null;
  try {
    known = await getVideo(c.workerId);
  } catch (err) {
    return row('none', null, 'failed', err instanceof Error ? err.message : String(err));
  }
  if (known && (known.tier === 'hot' || known.tier === 'promoting'))
    return row('already-in-r2', known.sizeBytes, 'skipped');

  const action: Action = known ? 'promote' : 'register+promote';
  let sizeBytes: number | null = null;
  let holdsSlot = false;
  try {
    sizeBytes = known?.sizeBytes ?? (await registrationSize(c));
    if (!sizeBytes)
      return row(action, null, 'failed', 'size unknown (not in the database, and the file did not answer)');

    await run.slots.acquire();
    holdsSlot = true;
    const refused = run.tryStart(sizeBytes);
    if (refused) return row(action, sizeBytes, 'not started', refused);

    if (!known) await register(c, sizeBytes);
    const { result, error } = await copyToR2(c.workerId);
    return row(action, sizeBytes, result, error);
  } catch (err) {
    return row(action, sizeBytes, 'failed', err instanceof Error ? err.message : String(err));
  } finally {
    if (holdsSlot) run.slots.release();
  }
}

// ---- run ----

const gb = (bytes: number) => (bytes / 1e9).toFixed(1);

async function main() {
  const args = parse();
  if (args.help) {
    console.log(USAGE);
    return;
  }
  const opts = options(args);
  const databaseUrl = requireEnv();

  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const dir = path.resolve('scripts/.cache/warm-r2', `${stamp}-${opts.apply ? 'apply' : 'dry-run'}`);
  console.log(
    `${opts.apply ? 'APPLY' : 'Dry run'}: videos from the last ${opts.since}, kind ${opts.kind}, database ${maskUrl(
      databaseUrl,
    )}`,
  );

  const selected = await select(databaseUrl, opts);
  console.log(
    `${selected.rows} videos in the window: ${selected.candidates.length} to check, ${selected.duplicates} sharing a file, ` +
      `${[...selected.notServed.values()].reduce((a, b) => a + b, 0)} not served by the Worker${
        selected.filteredOut ? `, ${selected.filteredOut} of another kind` : ''
      }`,
  );

  fs.mkdirSync(dir, { recursive: true });
  const results = fs.createWriteStream(path.join(dir, 'results.jsonl'));
  const run = new Run(opts);
  type Bucket = Map<string, { videos: number; bytes: number }>;
  const byKind: Bucket = new Map();
  const byAction: Bucket = new Map();
  const byResult = new Map<string, number>();
  const add = (bucket: Bucket, key: string, bytes: number) => {
    const entry = bucket.get(key) ?? { videos: 0, bytes: 0 };
    entry.videos += 1;
    entry.bytes += bytes;
    bucket.set(key, entry);
  };

  let processed = 0;
  let next = 0;
  const worker = async () => {
    while (!interrupted && !run.stopped && next < selected.candidates.length) {
      const candidate = selected.candidates[next];
      next += 1;
      // eslint-disable-next-line no-await-in-loop
      const row = await handle(run, candidate);
      results.write(`${JSON.stringify(row)}\n`);
      byResult.set(row.result, (byResult.get(row.result) ?? 0) + 1);
      // Planned and started copies are what the run would move; skips and failures are only counted.
      if (row.result === 'planned' || row.result === 'done' || row.result === 'still copying') {
        add(byKind, row.kind, row.sizeBytes ?? 0);
        add(byAction, row.action, row.sizeBytes ?? 0);
      }
      processed += 1;
      if (processed % PROGRESS_EVERY === 0) {
        console.log(
          `  ${processed}/${selected.candidates.length} checked, ${run.totals.started} ${
            opts.apply ? 'started' : 'planned'
          } (${gb(run.totals.bytes)} GB)`,
        );
      }
    }
  };
  await Promise.all(Array.from({ length: CHECK_CONCURRENCY }, worker));
  await new Promise<void>((resolve) => {
    results.end(resolve);
  });

  const summary = {
    mode: opts.apply ? 'apply' : 'dry-run',
    since: opts.since,
    kind: opts.kind,
    limits: opts.limits,
    videosInWindow: selected.rows,
    checked: processed,
    notChecked: selected.candidates.length - processed,
    stoppedBecause: run.stopped ?? (interrupted ? 'interrupted' : null),
    sharedFile: selected.duplicates,
    notServed: Object.fromEntries(selected.notServed),
    copies: { videos: run.totals.started, gb: Number(gb(run.totals.bytes)) },
    byKind: Object.fromEntries(byKind),
    byAction: Object.fromEntries(byAction),
    byResult: Object.fromEntries(byResult),
  };
  fs.writeFileSync(path.join(dir, 'summary.json'), `${JSON.stringify(summary, null, 2)}\n`);

  console.log(`\n${opts.apply ? 'Started' : 'Would start'} ${run.totals.started} copies, ${gb(run.totals.bytes)} GB`);
  for (const [kind, v] of byKind) console.log(`  ${kind}: ${v.videos} videos, ${gb(v.bytes)} GB`);
  for (const [action, v] of byAction) console.log(`  ${action}: ${v.videos} videos, ${gb(v.bytes)} GB`);
  console.log(`Results: ${JSON.stringify(Object.fromEntries(byResult))}`);
  if (summary.stoppedBecause)
    console.log(`Stopped early (${summary.stoppedBecause}): ${summary.notChecked} videos were not checked.`);
  console.log(`Details: ${dir}`);
  if (!opts.apply) console.log('Dry run: no video was registered or copied. Add --apply to copy.');
}

main().catch((err) => {
  console.error(`\nERROR: ${err instanceof Error ? err.message : err}`);
  process.exit(1);
});
