import { videoFilesBaseUrl } from '@/lib/storage/videoFiles';
import { registerLibraryVideo } from './mediaService';
import { libraryMediaId } from './tiering';

/*
 * First-watch registration of the imported YouTube library (server side only).
 *
 * The 860k library videos are not registered with the media Worker in advance: that would write
 * hundreds of thousands of rows for videos nobody watches. Instead, the first view report of a
 * video the Worker doesn't know registers it, with the size, duration and publish date from our
 * database, and the report is sent again. From then on it follows the same rules as every other
 * video: 3 viewers in 7 days copy it to R2.
 *
 * A video is registered once:
 * - its Worker id is derived from its path (`yt-<video uuid>`), so it has only one possible id;
 * - the Worker inserts only when that id is new (`?ifAbsent=1`), so a second registration,
 *   even at the same moment from another server, writes nothing and changes nothing;
 * - a Redis claim per video (10 minutes) lets only one request at a time try at all, so a video
 *   opened by many viewers at once costs one registration, not one per viewer.
 */

/** How long one attempt holds the claim: also how long a video missing from our database is not looked up again. */
const CLAIM_SECONDS = 600;
/** After a failed attempt (Worker or network error), retry after this long. */
const RETRY_SECONDS = 60;

export interface LibraryVideoRecord {
  fileSize: bigint | number | null;
  duration: number | null;
  createdAt: Date;
}

export interface LibraryRegistrationDeps {
  /** Takes the claim for `key` for `seconds` if nobody holds it; false if someone does (or Redis is down). */
  claim(key: string, seconds: number): Promise<boolean>;
  /** Shortens a held claim so a failed attempt is retried after `seconds`. */
  retryAfter(key: string, seconds: number): Promise<void>;
  /** The video stored at this path (Video.originalFile or Video.videoFileName, both indexed). */
  findVideo(path: string): Promise<LibraryVideoRecord | null>;
  /** Size in bytes of the file on HostBrr (the video files hostname), when the database has none. */
  fileSize(path: string): Promise<number | null>;
  register: typeof registerLibraryVideo;
}

const defaultDeps: LibraryRegistrationDeps = {
  async claim(key, seconds) {
    try {
      const { getRedisQueue } = await import('@/lib/redis/redisQueue');
      return (await getRedisQueue().set(key, '1', 'EX', seconds, 'NX')) === 'OK';
    } catch {
      return false; // no Redis, no registration: never risk registering twice
    }
  },
  async retryAfter(key, seconds) {
    try {
      const { getRedisQueue } = await import('@/lib/redis/redisQueue');
      await getRedisQueue().expire(key, seconds);
    } catch {
      // the claim simply runs its full time
    }
  },
  async findVideo(path) {
    const { prisma } = await import('@/lib/prisma');
    return prisma.video.findFirst({
      where: { OR: [{ originalFile: path }, { videoFileName: path }] },
      select: { fileSize: true, duration: true, createdAt: true },
      orderBy: { id: 'asc' },
    });
  },
  async fileSize(path) {
    const base = videoFilesBaseUrl() || (process.env.BUNNY_CDN_BASE || '').replace(/\/+$/, '');
    if (!base) return null;
    try {
      const res = await fetch(`${base}/${path}`, { method: 'HEAD', signal: AbortSignal.timeout(5_000) });
      const length = Number(res.headers.get('content-length'));
      return res.ok && Number.isSafeInteger(length) && length > 0 ? length : null;
    } catch {
      return null;
    }
  },
  register: registerLibraryVideo,
};

/**
 * Registers a library video with the media Worker if it isn't yet; returns whether it is
 * registered now. Never throws.
 */
export async function ensureLibraryVideoRegistered(
  path: string,
  deps: LibraryRegistrationDeps = defaultDeps,
): Promise<boolean> {
  let id: string;
  try {
    id = libraryMediaId(path);
  } catch {
    return false;
  }
  const key = `media:library-register:${id}`;
  if (!(await deps.claim(key, CLAIM_SECONDS))) return false; // another request is on it, or did it moments ago

  try {
    const video = await deps.findVideo(path);
    if (!video) return false; // not one of our videos: the claim keeps it from being looked up again for a while

    const stored = video.fileSize === null ? 0 : Number(video.fileSize);
    const sizeBytes = stored > 0 ? stored : await deps.fileSize(path);
    if (!sizeBytes) {
      await deps.retryAfter(key, RETRY_SECONDS);
      return false;
    }

    const registered = await deps.register(path, {
      sizeBytes,
      durationSec: video.duration,
      publishedAt: video.createdAt,
    });
    if (!registered) await deps.retryAfter(key, RETRY_SECONDS);
    return registered;
  } catch (err) {
    console.warn(`[media] first-watch registration of ${path} failed:`, err instanceof Error ? err.message : err);
    await deps.retryAfter(key, RETRY_SECONDS);
    return false;
  }
}
