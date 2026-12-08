/*
 * Pure mapping and change-detection rules for the HostBrr ingestion migration. No database or
 * network access here, so every rule that decides what gets written is unit-tested
 * (__tests__/mapping.test.ts).
 */
import { libraryVaultPath } from '../tier-hostbrr-videos/paths';

export const INT32_MAX = 2147483647;

/** Where a migrated video's sync snapshot lives inside Video.sourceMetadata. */
export const SYNC_KEY = 'hostbrrSync';

/** The bio every imported creator account gets (kept identical to earlier imports). */
export const IMPORTED_BIO = 'Imported YouTube library (yt_ingestion)';

export function slugify(value: unknown, max = 24): string {
  const s = String(value ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, max);
  return s || 'channel';
}

/** First free value of `base`, `base<sep>1`, `base<sep>2`, … (compared case-insensitively); reserves it. */
export function claimUnique(base: string, used: Set<string>, sep = '_', maxLength = Infinity): string {
  let candidate = base.slice(0, maxLength);
  for (let n = 1; used.has(candidate.toLowerCase()); n += 1) {
    const suffix = `${sep}${n}`;
    candidate = `${base.slice(0, maxLength - suffix.length)}${suffix}`;
  }
  used.add(candidate.toLowerCase());
  return candidate;
}

/**
 * Placeholder login email for an imported creator account, same convention as earlier imports:
 * `<slug>@amanah.com`, then `<slug>-1@amanah.com`, … Reserves the result in `used`.
 */
export function placeholderEmail(name: string, used: Set<string>): string {
  const local = slugify(name);
  let email = `${local}@amanah.com`;
  for (let n = 1; used.has(email); n += 1) email = `${local}-${n}@amanah.com`;
  used.add(email);
  return email;
}

function decodeURIComponentSafe(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/** Channel handle from the YouTube URL (`…/@handle`), else from the channel name. */
export function handleBase(sourceUrl: string | null, name: string): string {
  const fromUrl = String(sourceUrl ?? '').match(/@([^/?#]+)/);
  const base = fromUrl?.[1] ? slugify(decodeURIComponentSafe(fromUrl[1])).replace(/_/g, '') : slugify(name);
  return (base || 'channel').slice(0, 28);
}

export function aspectRatio(width: number | null, height: number | null): string | null {
  if (!width || !height) return null;
  const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
  const g = gcd(width, height);
  return `${width / g}:${height / g}`;
}

/** Counts from the source are bigint (YouTube views go past 2^31); VideoStats columns are int4. */
export function clampCount(value: unknown): number {
  const n = Number(value ?? 0);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.min(Math.floor(n), INT32_MAX);
}

export function postTypeFor(videoType: string | null | undefined): 'SHORT' | 'VIDEO' {
  return videoType === 'short' ? 'SHORT' : 'VIDEO';
}

type Json = Record<string, unknown>;

function asObject(value: unknown): Json {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Json) : {};
}

/** Thumbnail from what the scraper recorded, else YouTube's own still. Never a storage path. */
export function bestThumbnail(externalId: string, sourceMetadata: unknown): string {
  const meta = asObject(sourceMetadata);
  if (typeof meta.thumbnail_url === 'string' && meta.thumbnail_url) return meta.thumbnail_url;
  if (typeof meta.thumbnail === 'string' && meta.thumbnail) return meta.thumbnail;
  const thumbs = Array.isArray(meta.thumbnails) ? meta.thumbnails : [];
  for (let i = thumbs.length - 1; i >= 0; i -= 1) {
    const { url } = asObject(thumbs[i]);
    if (typeof url === 'string' && url) return url;
  }
  return `https://i.ytimg.com/vi/${externalId}/hqdefault.jpg`;
}

/**
 * The stored-path form of a value: absolute URLs (e.g. an old Bunny pull-zone URL) become their
 * path without the leading slash, so they can be compared with `assets.storage_path`.
 */
export function relativeStoragePath(value: string | null | undefined): string | null {
  if (!value) return null;
  if (/^https?:\/\//i.test(value)) {
    try {
      return decodeURIComponent(new URL(value).pathname).replace(/^\/+/, '') || null;
    } catch {
      return null;
    }
  }
  return value.replace(/^\/+/, '') || null;
}

/** One `active_videos` row joined to its STORED asset. */
export interface SourceVideo {
  id: string;
  creator_id: string;
  channel_id: string | null;
  external_id: string;
  title: string | null;
  source_url: string | null;
  video_type: string | null;
  duration: number | null;
  published_at: Date | null;
  created_at: Date | null;
  updated_at: Date | null;
  view_count: string | number | null;
  like_count: string | number | null;
  comment_count: string | number | null;
  source_metadata: unknown;
  original_language: string | null;
  storage_path: string;
  file_name: string | null;
  file_size: string | number | null;
  width: number | null;
  height: number | null;
  asset_duration: number | null;
}

/** The Amanah Video row (plus its VideoStats) a source video matched. */
export interface TargetVideo {
  id: number;
  uploaderId: string;
  channelId: number | null;
  title: string;
  duration: number | null;
  thumbnail: string | null;
  width: number | null;
  height: number | null;
  aspectRatio: string | null;
  fileSize: string | null;
  originalFileName: string | null;
  originalFile: string;
  videoFileName: string;
  sourceFileId: string | null;
  sourceMetadata: unknown;
  statsId: number | null;
  views: number | null;
  likes: number | null;
  comments: number | null;
}

/** What the source said about a video the last time it was synced (stored in sourceMetadata). */
export interface SyncSnapshot {
  sourceDb: string;
  sourceUpdatedAt: string | null;
  title: string | null;
  duration: number | null;
  width: number | null;
  height: number | null;
  fileSize: string | null;
  originalFileName: string | null;
  views: number;
  likes: number;
  comments: number;
  storagePath: string;
}

export function snapshotOf(src: SourceVideo, sourceDb: string): SyncSnapshot {
  return {
    sourceDb,
    sourceUpdatedAt: src.updated_at ? new Date(src.updated_at).toISOString() : null,
    title: src.title?.trim() || null,
    duration: src.asset_duration ?? src.duration ?? null,
    width: src.width ?? null,
    height: src.height ?? null,
    fileSize: src.file_size != null ? String(src.file_size) : null,
    originalFileName: src.file_name ?? null,
    views: clampCount(src.view_count),
    likes: clampCount(src.like_count),
    comments: clampCount(src.comment_count),
    storagePath: src.storage_path,
  };
}

function sameSnapshot(a: SyncSnapshot | null, b: SyncSnapshot): boolean {
  if (!a) return false;
  return (Object.keys(b) as (keyof SyncSnapshot)[]).every((k) => a[k] === b[k]);
}

export function readSnapshot(sourceMetadata: unknown): SyncSnapshot | null {
  const snap = asObject(sourceMetadata)[SYNC_KEY];
  return snap && typeof snap === 'object' ? (snap as SyncSnapshot) : null;
}

/** sourceMetadata for a newly inserted video. */
export function newSourceMetadata(src: SourceVideo, sourceDb: string, syncedAt: string): Json {
  return {
    ytIngestionVideoId: src.id,
    ytCreatorId: src.creator_id,
    ytChannelId: src.channel_id,
    videoType: src.video_type,
    sourceUrl: src.source_url,
    storagePath: src.storage_path,
    storage: 'hostbrr',
    originalLanguage: src.original_language || null,
    [SYNC_KEY]: { ...snapshotOf(src, sourceDb), syncedAt },
  };
}

export interface VideoUpdatePlan {
  /** Column -> new value, for Video columns that change. */
  fields: Record<string, unknown>;
  /** New VideoStats values, when they change (create when the video has no stats row). */
  stats: { views: number; likes: number; comments: number; create: boolean } | null;
  /** Full replacement sourceMetadata, when it changes. */
  sourceMetadata: Json | null;
  /** Rows with only a sourceMetadata change are "baselined", not "updated". */
  kind: 'updated' | 'baselined' | 'skipped';
  /** Informational: why a source change was not applied. */
  notes: string[];
}

const TECHNICAL_FIELDS = ['duration', 'width', 'height', 'fileSize', 'originalFileName'] as const;

/**
 * Decide what to change on an existing Video from the current source row.
 *
 * "Did the source change?" is answered against the snapshot written at the last sync, never by
 * comparing source and Amanah directly: Amanah values may come from earlier, richer metadata or
 * from edits made in Amanah, and neither may be overwritten. Rules:
 *  - title: changed in the source since the last sync AND still the imported value in Amanah.
 *    Rows synced before snapshots existed use the title the earlier import recorded
 *    (sourceMetadata.richMetadata.title) as the imported value.
 *  - file facts (duration, size, dimensions, file name): filled when empty; otherwise only
 *    changed when the source changed since the last sync and Amanah still has the old value.
 *  - thumbnail / channel: only filled when empty. Description and category are never touched
 *    (the source has neither).
 *  - stats: Amanah adds its own likes/views on top of the imported numbers, so the source
 *    growth since the last sync is added (never subtracted). Without a snapshot, the larger of
 *    the two values is kept.
 *  - path columns are handled by planPathUpdate, never here.
 */
export function planVideoUpdate(
  target: TargetVideo,
  src: SourceVideo,
  opts: { sourceDb: string; channelId: number | null; syncedAt: string },
): VideoUpdatePlan {
  const fields: Record<string, unknown> = {};
  const notes: string[] = [];
  const prevMeta = asObject(target.sourceMetadata);
  const prev = readSnapshot(target.sourceMetadata);
  const next = snapshotOf(src, opts.sourceDb);

  // Title
  if (next.title && next.title !== target.title) {
    const richTitle = asObject(prevMeta.richMetadata).title;
    const importedTitle = prev ? prev.title : typeof richTitle === 'string' ? richTitle : null;
    if (prev && prev.title === next.title) {
      notes.push('title-edited-in-amanah');
    } else if (importedTitle !== null && target.title === importedTitle) {
      fields.title = next.title;
    } else {
      notes.push('title-edited-in-amanah');
    }
  }

  // File facts
  const current: Record<(typeof TECHNICAL_FIELDS)[number], unknown> = {
    duration: target.duration,
    width: target.width,
    height: target.height,
    fileSize: target.fileSize,
    originalFileName: target.originalFileName,
  };
  for (const key of TECHNICAL_FIELDS) {
    const value = next[key];
    if (value == null || value === current[key]) continue;
    if (current[key] == null) fields[key] = value;
    else if (prev && prev[key] !== value && current[key] === prev[key]) fields[key] = value;
  }
  if ('width' in fields || 'height' in fields || target.aspectRatio == null) {
    const ratio = aspectRatio(
      (fields.width as number | undefined) ?? target.width,
      (fields.height as number | undefined) ?? target.height,
    );
    if (ratio && ratio !== target.aspectRatio) fields.aspectRatio = ratio;
  }

  if (!target.thumbnail) fields.thumbnail = bestThumbnail(src.external_id, src.source_metadata);
  if (target.channelId == null && opts.channelId != null) fields.channelId = opts.channelId;
  if (!target.sourceFileId) fields.sourceFileId = src.external_id;

  // Stats
  let stats: VideoUpdatePlan['stats'] = null;
  if (target.statsId == null) {
    stats = { views: next.views, likes: next.likes, comments: next.comments, create: true };
  } else {
    const grow = (cur: number | null, key: 'views' | 'likes' | 'comments') => {
      const have = cur ?? 0;
      if (!prev) return Math.max(have, next[key]);
      return Math.min(have + Math.max(0, next[key] - (prev[key] ?? 0)), INT32_MAX);
    };
    const s = {
      views: grow(target.views, 'views'),
      likes: grow(target.likes, 'likes'),
      comments: grow(target.comments, 'comments'),
    };
    if (s.views !== target.views || s.likes !== target.likes || s.comments !== target.comments) {
      stats = { ...s, create: false };
    }
  }

  // sourceMetadata: refresh the ingestion ids (the recovery rebuild regenerated channel ids)
  // and the snapshot; everything else in it (richMetadata, …) is kept.
  const idsChanged =
    prevMeta.ytIngestionVideoId !== src.id ||
    prevMeta.ytCreatorId !== src.creator_id ||
    prevMeta.ytChannelId !== src.channel_id ||
    prevMeta.storage !== 'hostbrr';
  let sourceMetadata: Json | null = null;
  if (idsChanged || !sameSnapshot(prev, next)) {
    sourceMetadata = {
      ...prevMeta,
      ytIngestionVideoId: src.id,
      ytCreatorId: src.creator_id,
      ytChannelId: src.channel_id,
      videoType: src.video_type ?? prevMeta.videoType ?? null,
      sourceUrl: prevMeta.sourceUrl ?? src.source_url,
      storage: 'hostbrr',
      [SYNC_KEY]: { ...next, syncedAt: opts.syncedAt },
    };
  }

  const changed = Object.keys(fields).length > 0 || stats !== null;
  return {
    fields,
    stats,
    sourceMetadata,
    kind: changed ? 'updated' : sourceMetadata ? 'baselined' : 'skipped',
    notes,
  };
}

export interface PathUpdatePlan {
  from: string;
  to: string;
  /** `normalize-url`: same file stored as an absolute URL; `moved`: the source points at a new key. */
  reason: 'normalize-url' | 'moved';
}

/**
 * The HostBrr path a matched video should have. The library is served from the HostBrr public
 * site under the same relative keys as `assets.storage_path`, so a correct row stores exactly
 * that key. Rows that already do are left alone (no blind rewrites); the caller must check a
 * `moved` key is reachable before applying it.
 */
export function planPathUpdate(
  target: Pick<TargetVideo, 'originalFile'>,
  src: Pick<SourceVideo, 'storage_path'>,
): PathUpdatePlan | null {
  if (target.originalFile === src.storage_path) return null;
  // Tiered by scripts/tier-hostbrr-videos: the vault holds a hard link of the same file.
  if (target.originalFile === libraryVaultPath(src.storage_path)) return null;
  const relative = relativeStoragePath(target.originalFile);
  return {
    from: target.originalFile,
    to: src.storage_path,
    reason: relative === src.storage_path ? 'normalize-url' : 'moved',
  };
}
