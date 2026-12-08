/**
 * Reports playback to the media Worker:
 *   - one "meaningful view" once the viewer has really watched (threshold from the playback API);
 *   - when the playback API asks for it (`progressIntervalSeconds`, only for videos streamed from
 *     HostBrr), the seconds watched so far every that many seconds and when playback pauses, ends
 *     or the page is hidden. The Worker turns that into an estimate of HostBrr bandwidth, which
 *     can promote a video that few people watch at length.
 *
 * Counts wall-clock time the video is actually playing (pauses, buffering and seeking don't
 * count). Scrolling past a video sends nothing.
 *
 * Usage, with `playback` = the JSON from GET /api/playback/:id (proxied by your backend, which
 * holds the API key):
 *
 *   video.src = playback.url;
 *   const stop = trackMeaningfulView(video, {
 *     endpoint: "https://media.example-media.net/api/views",
 *     token: playback.viewToken,
 *     afterSeconds: playback.meaningfulAfterSeconds,
 *     progressEverySeconds: playback.progressIntervalSeconds,
 *   });
 *   // call stop() if the player is torn down early
 *
 * @param {HTMLMediaElement} video
 * @param {{ endpoint: string, token: string | null, afterSeconds: number | null,
 *           progressEverySeconds?: number | null }} options
 * @returns {() => void} detaches the listeners
 */
export function trackMeaningfulView(video, { endpoint, token, afterSeconds, progressEverySeconds = null }) {
  // Fallback playbacks (Cloudflare down) have no token: nothing to report.
  if (!token || !afterSeconds) return () => {};

  let watchedMs = 0;
  let last = null;
  let meaningful = false;
  let reportedSeconds = 0;

  const send = () => {
    const watchedSeconds = Math.floor(watchedMs / 100) / 10;
    if (watchedSeconds <= reportedSeconds) return;
    reportedSeconds = watchedSeconds;
    const body = JSON.stringify({ token, watchedSeconds });
    // sendBeacon posts text/plain, which needs no CORS preflight and survives page unloads.
    if (!(navigator.sendBeacon && navigator.sendBeacon(endpoint, body))) {
      fetch(endpoint, { method: "POST", body, keepalive: true }).catch(() => {});
    }
  };

  const onTick = () => {
    const now = performance.now();
    if (last !== null && !video.paused && !video.seeking) {
      const delta = now - last;
      // timeupdate fires every ~250 ms; a long gap means the tab was asleep.
      if (delta < 1500) watchedMs += delta;
    }
    last = now;
    const seconds = watchedMs / 1000;
    if (!meaningful) {
      if (seconds < afterSeconds) return;
      meaningful = true;
      send();
      if (!progressEverySeconds) detach();
    } else if (seconds - reportedSeconds >= progressEverySeconds) {
      send();
    }
  };
  const onStall = () => {
    last = null;
  };
  // Pausing, finishing or leaving the page is a good moment to report progress.
  const flush = () => {
    last = null;
    if (meaningful && progressEverySeconds) send();
  };
  const onVisibility = () => {
    if (document.visibilityState === "hidden") flush();
  };

  const videoEvents = { timeupdate: onTick, waiting: onStall, seeking: onStall, pause: flush, ended: flush };
  const detach = () => {
    for (const [name, fn] of Object.entries(videoEvents)) video.removeEventListener(name, fn);
    document.removeEventListener("visibilitychange", onVisibility);
    window.removeEventListener("pagehide", flush);
  };
  for (const [name, fn] of Object.entries(videoEvents)) video.addEventListener(name, fn);
  document.addEventListener("visibilitychange", onVisibility);
  window.addEventListener("pagehide", flush);
  return () => {
    flush();
    detach();
  };
}
