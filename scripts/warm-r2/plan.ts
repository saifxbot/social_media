import { isLibraryVideoPath, isTieredPath, libraryMediaId, mediaIdForPath } from '../../src/lib/media/tiering';

/*
 * The pure decisions of the R2 warm-up (main.ts): how far back to look, which Worker id a video
 * has and how it is registered, and when to stop starting copies. No network, no database.
 */

export type Kind = 'library' | 'uploads';

/** A `--since` value as the SQL interval to subtract from now, e.g. `6m` -> `6 months`. */
export function parseSince(value: string): { interval: string; label: string } {
  const match = /^([1-9]\d{0,3})([dm])$/.exec(value.trim());
  if (!match) throw new Error(`--since must look like 14d (days) or 6m (calendar months), got "${value}"`);
  const n = Number(match[1]);
  const unit = match[2] === 'd' ? 'day' : 'month';
  return { interval: `${n} ${unit}${n === 1 ? '' : 's'}`, label: value.trim() };
}

export type Classified =
  | {
      served: true;
      kind: Kind;
      /** The id the media Worker knows this video by. */
      workerId: string;
      /** `library`: registered with ?ifAbsent=1 in the library box. `media`: registered in the HostBrr box under its `media/` name. */
      registerAs: 'library' | 'media';
      path: string;
    }
  | { served: false; reason: string };

/**
 * What the app plays for a video is `videoFileName || originalFile`; this says whether the media
 * Worker serves that path and under which id. Library videos still on the public site and
 * library videos already hard-linked into the vault (`media/lib-<uuid>.mp4`) are the library kind;
 * other `media/` uploads are uploads. Anything else (e.g. a legacy `videos/...` file) is not
 * served by the Worker, so there is nothing to copy.
 */
export function classifyPath(played: string | null | undefined): Classified {
  const path = (played ?? '').trim();
  if (!path) return { served: false, reason: 'no file' };
  if (isLibraryVideoPath(path)) {
    return { served: true, kind: 'library', workerId: libraryMediaId(path), registerAs: 'library', path };
  }
  if (isTieredPath(path)) {
    try {
      const kind: Kind = path.startsWith('media/lib-') ? 'library' : 'uploads';
      return { served: true, kind, workerId: mediaIdForPath(path), registerAs: 'media', path };
    } catch {
      return { served: false, reason: 'name too long for a media id' };
    }
  }
  return { served: false, reason: 'not served by the Worker' };
}

export interface CopyLimits {
  /** Stop after this many videos have been started (undefined: no limit). */
  limit?: number;
  /** Stop once the sizes of the videos started add up to this many bytes (undefined: no limit). */
  maxBytes?: number;
}

export interface CopyTotals {
  started: number;
  bytes: number;
}

/**
 * Why no further copy may be started, or null. Checked before each copy, so the video that
 * reaches a limit is still copied and the run ends just past it (by one video's size at most).
 */
export function stopReason(totals: CopyTotals, limits: CopyLimits): 'limit' | 'max-gb' | null {
  if (limits.limit !== undefined && totals.started >= limits.limit) return 'limit';
  if (limits.maxBytes !== undefined && totals.bytes >= limits.maxBytes) return 'max-gb';
  return null;
}
