import { fallbackLibraryUrl, libraryFallbackBaseUrl } from '@/lib/storage/libraryFallback';
import { fallbackMediaUrl, mediaBaseUrl, tieredPathFromUrl } from './tiering';

/*
 * Browser side of video tiering, installed once for the whole app (TieredMediaWatcher), so
 * every player is covered without changes to it. It listens on the document in the capture
 * phase, where media events of all <video> elements pass.
 *
 * - Failover: a video whose media-domain or imported-library URL fails to load (Cloudflare
 *   unreachable for this viewer) switches to the same file on the matching Bunny zone and
 *   resumes where it was.
 * - Views: for tiered videos it reports the seconds actually watched (playing, not paused,
 *   seeking or buffering) to /api/media/views, the same measurement as
 *   services/media-tiering/clients/view-beacon.js. The media Worker turns that into
 *   meaningful views and HostBrr bandwidth, and promotes videos to R2.
 */

export const REPORT_ENDPOINT = '/api/media/views';
/** Nothing is reported for less than this (scrolling past a video)... */
export const FIRST_REPORT_SECONDS = 2;

/**
 * ...then every 10 s for the first minute, so the meaningful-view threshold (at most 30 s)
 * is seen promptly, then every minute. Pausing, finishing or leaving the page reports too.
 */
export function reportDue(watchedSeconds: number, reportedSeconds: number): boolean {
  if (watchedSeconds < FIRST_REPORT_SECONDS) return false;
  if (reportedSeconds === 0) return true;
  return watchedSeconds - reportedSeconds >= (reportedSeconds < 60 ? 10 : 60);
}

interface Playback {
  src: string;
  watchedMs: number;
  /** performance.now() of the last tick while playing, null while not advancing. */
  last: number | null;
  reportedSeconds: number;
}

/** Installs the listeners; returns a function that removes them. */
export function watchTieredMedia(doc: Document): () => void {
  if (!mediaBaseUrl() && !libraryFallbackBaseUrl()) return () => {};
  const win = doc.defaultView;
  const playbacks = new WeakMap<HTMLVideoElement, Playback>();
  // Videos with unreported watching, so leaving the page can report them.
  const active = new Set<HTMLVideoElement>();

  const send = (playback: Playback) => {
    const watchedSeconds = Math.floor(playback.watchedMs / 100) / 10;
    if (watchedSeconds < FIRST_REPORT_SECONDS || watchedSeconds <= playback.reportedSeconds) return;
    // eslint-disable-next-line no-param-reassign -- the playback's own bookkeeping
    playback.reportedSeconds = watchedSeconds;
    // A text/plain beacon, like view-beacon.js: every browser sends it, also while the page unloads.
    const body = JSON.stringify({ src: playback.src, watchedSeconds });
    let queued = false;
    try {
      queued = win?.navigator.sendBeacon?.(REPORT_ENDPOINT, body) ?? false;
    } catch {
      queued = false;
    }
    if (!queued) fetch(REPORT_ENDPOINT, { method: 'POST', body, keepalive: true }).catch(() => undefined);
  };

  /** The tracked playback of a tiered video; a new one when its source changed. */
  const playbackOf = (video: HTMLVideoElement): Playback | null => {
    const src = video.currentSrc;
    const current = playbacks.get(video);
    if (current?.src === src) return current;
    if (current) send(current);
    if (!tieredPathFromUrl(src)) {
      playbacks.delete(video);
      active.delete(video);
      return null;
    }
    const playback: Playback = { src, watchedMs: 0, last: null, reportedSeconds: 0 };
    playbacks.set(video, playback);
    return playback;
  };

  const flush = (video: HTMLVideoElement) => {
    const playback = playbacks.get(video);
    if (playback) {
      playback.last = null;
      send(playback);
    }
    active.delete(video);
  };

  const onTick = (video: HTMLVideoElement) => {
    const playback = playbackOf(video);
    if (!playback) return;
    const now = performance.now();
    if (playback.last !== null && !video.paused && !video.seeking) {
      const delta = now - playback.last;
      // timeupdate fires every ~250 ms; a long gap means the tab was asleep.
      if (delta < 1500) playback.watchedMs += delta;
    }
    playback.last = now;
    active.add(video);
    if (reportDue(playback.watchedMs / 1000, playback.reportedSeconds)) send(playback);
    // A player removed from the page mid-video sends no pause event we can see.
    for (const other of active) if (!other.isConnected) flush(other);
  };

  const failover = (event: Event) => {
    const { target } = event;
    let video: HTMLVideoElement | null = null;
    if (target instanceof HTMLVideoElement) video = target;
    else if (target instanceof HTMLSourceElement && target.parentElement instanceof HTMLVideoElement) {
      video = target.parentElement;
    }
    if (!video) return;
    const src = video.currentSrc || (target as HTMLVideoElement | HTMLSourceElement).src;
    const next = fallbackMediaUrl(src) ?? fallbackLibraryUrl(src);
    if (!next) return; // only media-domain / library URLs; a failing fallback URL maps to null, so no loop
    const at = video.currentTime;
    const resume = active.has(video) || video.autoplay;
    video.src = next;
    video.load();
    if (at > 0) {
      const element = video;
      element.addEventListener(
        'loadedmetadata',
        () => {
          element.currentTime = at;
        },
        { once: true },
      );
    }
    if (resume) video.play().catch(() => undefined);
  };

  const onMedia = (event: Event) => {
    const video = event.target;
    if (!(video instanceof HTMLVideoElement)) return;
    switch (event.type) {
      case 'timeupdate':
        onTick(video);
        break;
      case 'waiting':
      case 'seeking': {
        const playback = playbacks.get(video);
        if (playback) playback.last = null;
        break;
      }
      default: // pause, ended, emptied (source replaced or removed)
        flush(video);
    }
  };
  const flushAll = () => [...active].forEach(flush);
  const onVisibility = () => {
    if (doc.visibilityState === 'hidden') flushAll();
  };

  const mediaEvents = ['timeupdate', 'waiting', 'seeking', 'pause', 'ended', 'emptied'];
  mediaEvents.forEach((type) => doc.addEventListener(type, onMedia, true));
  doc.addEventListener('error', failover, true);
  doc.addEventListener('visibilitychange', onVisibility);
  win?.addEventListener('pagehide', flushAll);
  return () => {
    flushAll();
    mediaEvents.forEach((type) => doc.removeEventListener(type, onMedia, true));
    doc.removeEventListener('error', failover, true);
    doc.removeEventListener('visibilitychange', onVisibility);
    win?.removeEventListener('pagehide', flushAll);
  };
}
