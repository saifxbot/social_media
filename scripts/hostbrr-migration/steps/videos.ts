import type { Context, Mappings } from '../context';
import { scopeClause } from '../context';
import { applyBatch, insertRows, reserveIds, streamQuery, type Column, type Db } from '../db';
import {
  aspectRatio,
  bestThumbnail,
  newSourceMetadata,
  planPathUpdate,
  planVideoUpdate,
  relativeStoragePath,
  snapshotOf,
  type PathUpdatePlan,
  type SourceVideo,
  type TargetVideo,
  type VideoUpdatePlan,
} from '../mapping';
import { probeAll } from '../playback';
import { libraryVaultPath } from '../../tier-hostbrr-videos/paths';

const SOURCE_SQL = `
  SELECT v.id, v.creator_id, v.channel_id, v.external_id, v.title, v.source_url, v.video_type,
         v.duration, v.published_at, v.created_at, v.updated_at, v.view_count, v.like_count,
         v.comment_count, v.source_metadata, v.original_language,
         a.storage_path, a.file_name, a.file_size, a.width, a.height, a.duration AS asset_duration
  FROM active_videos v
  JOIN assets a ON a.video_id = v.id AND a.status = 'STORED'
  WHERE v.external_id IS NOT NULL`;

const TARGET_COLUMNS = `
  v.id, v."uploaderId", v."channelId", v.title, v.duration, v.thumbnail, v.width, v.height,
  v."aspectRatio", v."fileSize"::text AS "fileSize", v."originalFileName", v."originalFile",
  v."videoFileName", v."sourceFileId", v."sourceMetadata",
  s.id AS "statsId", s.views, s.likes, s.comments`;

const BUNNY_URL_RE = /^https?:\/\/[^/]*(b-cdn\.net|bunnycdn\.com)\//i;

const VIDEO_INSERT_COLUMNS: Column[] = [
  { name: 'id' },
  { name: 'uploaderId' },
  { name: 'channelId' },
  { name: 'title' },
  { name: 'duration' },
  { name: 'status', cast: '"VideoStatus"' },
  { name: 'visibility', cast: '"VideoVisibility"' },
  { name: 'originalFile' },
  { name: 'videoFileName' },
  { name: 'originalFileName' },
  { name: 'thumbnail' },
  { name: 'fileSize', cast: 'bigint' },
  { name: 'mimeType' },
  { name: 'width' },
  { name: 'height' },
  { name: 'aspectRatio' },
  { name: 'category', cast: '"VideoCategory"' },
  { name: 'source', cast: '"VideoSource"' },
  { name: 'sourceFileId' },
  { name: 'importedAt', cast: 'timestamptz' },
  { name: 'createdAt', cast: 'timestamptz' },
  { name: 'sourceMetadata', cast: 'jsonb' },
];

const STATS_COLUMNS: Column[] = [
  { name: 'videoId' },
  { name: 'views' },
  { name: 'likes' },
  { name: 'comments' },
  { name: 'updatedAt', cast: 'timestamptz' },
];

/** Casts for Video columns planVideoUpdate may set. */
const UPDATE_CASTS: Record<string, string> = { fileSize: 'bigint', sourceMetadata: 'jsonb' };

interface Insert {
  src: SourceVideo;
  uploaderId: string;
  channelId: number | null;
  category: string;
}

interface Change {
  src: SourceVideo;
  target: TargetVideo;
  plan: VideoUpdatePlan | null;
  path: PathUpdatePlan | null;
  /** Bunny thumbnail URL -> stored path, only when the HostBrr copy answers. */
  thumbnail: { from: string; to: string } | null;
}

function tally(ctx: Context, changes: Change[], failed: Set<Change>): void {
  for (const c of changes) {
    if (failed.has(c)) continue;
    if (c.plan) ctx.report.bump('videos', c.plan.kind);
    if (ctx.steps.has('paths')) {
      if (c.path) {
        ctx.report.bump('paths', c.path.reason === 'moved' ? 'updatedMoved' : 'updatedNormalizedUrl');
        ctx.report.pathUpdate({ videoId: c.target.id, ...c.path, applied: ctx.apply });
      } else {
        ctx.report.bump('paths', 'alreadyCorrect');
      }
      if (c.thumbnail) {
        ctx.report.bump('paths', 'thumbnailUpdated');
        ctx.report.pathUpdate({ videoId: c.target.id, field: 'thumbnail', ...c.thumbnail, applied: ctx.apply });
      }
    }
  }
}

/**
 * Existing Amanah videos for a batch, keyed by YouTube id (lowest id first). A source video whose
 * storage path is already used by a different YouTube video maps to null (a conflict to report).
 */
async function findExisting(ctx: Context, batch: SourceVideo[]): Promise<Map<string, TargetVideo[] | null>> {
  const byExt = new Map<string, TargetVideo[] | null>();
  const { rows } = await ctx.target.query<TargetVideo>(
    `SELECT ${TARGET_COLUMNS}
     FROM "Video" v LEFT JOIN "VideoStats" s ON s."videoId" = v.id
     WHERE v.source = 'YOUTUBE' AND v."sourceFileId" = ANY($1::text[])
     ORDER BY v.id`,
    [batch.map((s) => s.external_id)],
  );
  for (const row of rows) {
    const list = byExt.get(row.sourceFileId!) ?? [];
    list.push(row);
    byExt.set(row.sourceFileId!, list);
  }

  const unmatched = batch.filter((s) => !byExt.has(s.external_id));
  if (unmatched.length) {
    const byPath = await ctx.target.query<TargetVideo>(
      `SELECT ${TARGET_COLUMNS}
       FROM "Video" v LEFT JOIN "VideoStats" s ON s."videoId" = v.id
       WHERE v."originalFile" = ANY($1::text[])
       ORDER BY v.id`,
      [unmatched.flatMap((s) => [s.storage_path, libraryVaultPath(s.storage_path)].filter((p): p is string => !!p))],
    );
    for (const src of unmatched) {
      // The vault name is where scripts/tier-hostbrr-videos moved the file to.
      const hits = byPath.rows.filter(
        (r) => r.originalFile === src.storage_path || r.originalFile === libraryVaultPath(src.storage_path),
      );
      if (!hits.length) continue;
      byExt.set(src.external_id, hits.every((h) => !h.sourceFileId) ? hits : null);
    }
  }
  return byExt;
}

async function writeInserts(ctx: Context, items: Insert[]): Promise<void> {
  const ids = await reserveIds(ctx.target, 'Video', items.length);
  const now = new Date();
  await insertRows(
    ctx.target,
    'Video',
    VIDEO_INSERT_COLUMNS,
    items.map(({ src, uploaderId, channelId, category }, i) => [
      ids[i],
      uploaderId,
      channelId,
      src.title?.trim() || 'Untitled',
      src.asset_duration ?? src.duration ?? null,
      'READY',
      'PUBLIC',
      src.storage_path,
      src.storage_path,
      src.file_name,
      bestThumbnail(src.external_id, src.source_metadata),
      src.file_size != null ? String(src.file_size) : null,
      'video/mp4',
      src.width,
      src.height,
      aspectRatio(src.width, src.height),
      category,
      'YOUTUBE',
      src.external_id,
      now,
      src.published_at ?? src.created_at ?? now,
      JSON.stringify(newSourceMetadata(src, ctx.sourceDb, ctx.syncedAt)),
    ]),
  );
  await insertRows(
    ctx.target,
    'VideoStats',
    STATS_COLUMNS,
    items.map(({ src }, i) => {
      const snap = snapshotOf(src, ctx.sourceDb);
      return [ids[i], snap.views, snap.likes, snap.comments, now];
    }),
  );
}

/**
 * Points one video at a new file path. The same file is referenced by the video, its playback
 * name and the feed post's media. Also used by scripts/tier-hostbrr-videos.
 */
export async function writePathUpdate(db: Db, videoId: number, from: string, to: string): Promise<void> {
  await db.query(
    `UPDATE "Video"
     SET "originalFile" = $2,
         "videoFileName" = CASE WHEN "videoFileName" = $3 OR "videoFileName" = '' THEN $2 ELSE "videoFileName" END,
         "sourceMetadata" = jsonb_set(COALESCE("sourceMetadata", '{}'::jsonb), '{storagePath}', to_jsonb($2::text))
     WHERE id = $1`,
    [videoId, to, from],
  );
  await db.query(`UPDATE "VisualMedia" SET "fileName" = $1 WHERE "fileName" = $2 AND type = 'VIDEO'`, [to, from]);
}

async function writeChange(ctx: Context, c: Change): Promise<void> {
  const { target, plan, path, thumbnail } = c;
  const set: Record<string, unknown> = { ...(plan?.fields ?? {}) };
  if (plan?.sourceMetadata) set.sourceMetadata = JSON.stringify(plan.sourceMetadata);
  if (thumbnail) set.thumbnail = thumbnail.to;

  const cols = Object.keys(set);
  if (cols.length) {
    await ctx.target.query(
      `UPDATE "Video" SET ${cols
        .map((col, i) => `"${col}" = $${i + 2}${UPDATE_CASTS[col] ? `::${UPDATE_CASTS[col]}` : ''}`)
        .join(', ')} WHERE id = $1`,
      [target.id, ...cols.map((col) => set[col])],
    );
  }

  if (plan?.stats) {
    const { views, likes, comments } = plan.stats;
    await ctx.target.query(
      `INSERT INTO "VideoStats" ("videoId", views, likes, comments, "updatedAt")
       VALUES ($1, $2, $3, $4, now())
       ON CONFLICT ("videoId") DO UPDATE
         SET views = EXCLUDED.views, likes = EXCLUDED.likes, comments = EXCLUDED.comments, "updatedAt" = now()`,
      [target.id, views, likes, comments],
    );
  }

  if (path) await writePathUpdate(ctx.target, target.id, path.from, path.to);
}

async function processBatch(
  ctx: Context,
  maps: Mappings,
  batch: SourceVideo[],
  categories: Map<number, string>,
  { doVideos, doPaths }: { doVideos: boolean; doPaths: boolean },
): Promise<void> {
  const { report } = ctx;
  const byExt = await findExisting(ctx, batch);

  const inserts: Insert[] = [];
  const changes: Change[] = [];
  const toProbe = new Set<string>();
  const thumbsToProbe = new Set<string>();

  for (const src of batch) {
    const rows = byExt.get(src.external_id);
    if (rows === null) {
      report.fail(
        'videos',
        { externalId: src.external_id, storagePath: src.storage_path },
        new Error('storage path is used by a different YouTube video in Amanah'),
      );
      continue;
    }

    if (rows?.length) {
      const target = rows[0];
      if (rows.length > 1) report.bump('videos', 'duplicatesAlreadyInAmanah', rows.length - 1);

      let plan: VideoUpdatePlan | null = null;
      if (doVideos) {
        const mappedChannel = src.channel_id ? maps.channels.get(src.channel_id) : undefined;
        plan = planVideoUpdate(target, src, {
          sourceDb: ctx.sourceDb,
          channelId: mappedChannel && mappedChannel > 0 ? mappedChannel : null,
          syncedAt: ctx.syncedAt,
        });
        for (const note of plan.notes) report.bump('videos', note);
        const expectedUser = maps.users.get(src.creator_id);
        if (expectedUser && !expectedUser.startsWith('planned:') && expectedUser !== target.uploaderId) {
          report.bump('videos', 'uploaderDiffersKept');
        }
        if (mappedChannel && mappedChannel > 0 && target.channelId != null && target.channelId !== mappedChannel) {
          report.bump('videos', 'channelDiffersKept');
        }
      }

      let path: PathUpdatePlan | null = null;
      let thumbnail: Change['thumbnail'] = null;
      if (doPaths) {
        path = planPathUpdate(target, src);
        if (path?.reason === 'moved') toProbe.add(path.to);
        if (target.thumbnail && BUNNY_URL_RE.test(target.thumbnail)) {
          const rel = relativeStoragePath(target.thumbnail);
          if (rel) {
            thumbnail = { from: target.thumbnail, to: rel };
            thumbsToProbe.add(rel);
          }
        }
      }
      changes.push({ src, target, plan, path, thumbnail });
      continue;
    }

    if (!doVideos) continue;
    const uploaderId = maps.users.get(src.creator_id);
    if (!uploaderId) {
      report.fail(
        'videos',
        { externalId: src.external_id, creatorId: src.creator_id },
        new Error('creator has no Amanah user'),
      );
      continue;
    }
    const mappedChannel = src.channel_id ? maps.channels.get(src.channel_id) ?? null : null;
    inserts.push({
      src,
      uploaderId,
      channelId: mappedChannel,
      category: (mappedChannel && categories.get(mappedChannel)) || 'ENTERTAINMENT',
    });
  }

  // Path changes that point at a new key, and Bunny thumbnails rewritten to their stored path,
  // are applied only when the app can fetch the new location.
  const probes = toProbe.size ? await probeAll([...toProbe], 'video') : new Map();
  const thumbProbes = thumbsToProbe.size ? await probeAll([...thumbsToProbe], 'image') : new Map();
  for (const c of changes) {
    if (c.path?.reason === 'moved' && !probes.get(c.path.to)?.ok) {
      report.bump('paths', 'unreachableNotApplied');
      report.pathUpdate({ videoId: c.target.id, ...c.path, applied: false, probe: probes.get(c.path.to) });
      c.path = null;
    }
    if (c.thumbnail && !thumbProbes.get(c.thumbnail.to)?.ok) {
      report.bump('paths', 'thumbnailUnreachableNotApplied');
      report.pathUpdate({ videoId: c.target.id, field: 'thumbnail', ...c.thumbnail, applied: false });
      c.thumbnail = null;
    }
  }

  if (!ctx.apply) {
    for (const ins of inserts) maps.plannedVideoIds.add(ins.src.external_id);
    report.bump('videos', 'inserted', inserts.length);
    tally(ctx, changes, new Set());
    return;
  }

  const failedInserts = new Set<Insert>();
  await applyBatch(
    ctx.target,
    inserts,
    (items) => writeInserts(ctx, items),
    (item, err) => {
      failedInserts.add(item);
      report.fail('videos', { externalId: item.src.external_id, storagePath: item.src.storage_path }, err);
    },
  );
  report.bump('videos', 'inserted', inserts.length - failedInserts.size);

  const pending = changes.filter((c) => c.path || c.thumbnail || (c.plan && c.plan.kind !== 'skipped'));
  const failedChanges = new Set<Change>();
  await applyBatch(
    ctx.target,
    pending,
    async (items) => {
      for (const c of items) {
        // eslint-disable-next-line no-await-in-loop
        await writeChange(ctx, c);
      }
    },
    (item, err) => {
      failedChanges.add(item);
      report.fail(item.path ? 'paths' : 'videos', { videoId: item.target.id, externalId: item.src.external_id }, err);
    },
  );
  tally(ctx, changes, failedChanges);
}

/**
 * Videos come only from `active_videos` (the source's view of `videos` minus `skipped_videos`)
 * joined to their STORED asset; active videos without a stored file cannot be played and are
 * counted, not migrated. Matching key: Video.sourceFileId (the YouTube id) with source YOUTUBE,
 * falling back to Video.originalFile = storage_path. New videos are inserted with their stats;
 * existing ones get the changes planVideoUpdate allows (`videos` step) and path fixes
 * (`paths` step, reported separately).
 */
export async function migrateVideos(ctx: Context, maps: Mappings): Promise<void> {
  const { report } = ctx;
  const doVideos = ctx.steps.has('videos');
  const doPaths = ctx.steps.has('paths');

  const scopeParams: unknown[] = [];
  const scope = scopeClause(ctx, 'v.creator_id', scopeParams);
  const excluded = (
    await ctx.source.query<{ no_file: string; skipped: string }>(
      `SELECT
         (SELECT count(*) FROM active_videos v WHERE NOT EXISTS (
            SELECT 1 FROM assets a WHERE a.video_id = v.id AND a.status = 'STORED')${scope}) AS no_file,
         (SELECT count(*) FROM skipped_videos v WHERE true${scope}) AS skipped`,
      scopeParams,
    )
  ).rows[0];
  if (doVideos) {
    report.bump('videos', 'notMigratedNoStoredFile', Number(excluded.no_file));
    report.bump('videos', 'excludedSkippedVideos', Number(excluded.skipped));
  }

  // The source has no categories; new videos take their channel's most common category in
  // Amanah, else the schema default.
  const categories = new Map<number, string>(
    (
      await ctx.target.query<{ channelId: number; category: string }>(
        `SELECT "channelId", mode() WITHIN GROUP (ORDER BY category) AS category
         FROM "Video" WHERE "channelId" IS NOT NULL GROUP BY 1`,
      )
    ).rows.map((r) => [r.channelId, r.category]),
  );

  let seen = 0;
  const started = Date.now();
  const params: unknown[] = [];
  const sql = `${SOURCE_SQL}${scopeClause(ctx, 'v.creator_id', params)} ORDER BY v.id`;
  for await (const batch of streamQuery<SourceVideo>(ctx.source, sql, params, ctx.batchSize)) {
    // eslint-disable-next-line no-await-in-loop
    await processBatch(ctx, maps, batch, categories, { doVideos, doPaths });
    seen += batch.length;
    if ((seen / ctx.batchSize) % 25 === 0) {
      console.log(`  videos: ${seen} source rows processed (${Math.round((Date.now() - started) / 1000)}s)`);
    }
  }
  console.log(`  videos: ${seen} source rows processed in ${Math.round((Date.now() - started) / 1000)}s`);
  if (doVideos) report.printEntity('videos');
  if (doPaths) report.printEntity('paths');
}
