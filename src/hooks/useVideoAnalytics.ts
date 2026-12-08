'use client';

/**
 * hooks/useVideoAnalytics.ts
 *
 * Tracks:
 *  - VideoPlayStarted     — first play per video
 *  - VideoPlayPaused      — every pause
 *  - VideoProgressReached — milestones 25/50/75/100 (time-based, fires once each)
 *  - VideoSkipped         — explicit seek/skip actions or fast forward behavior
 *  - VideoBounced         — left before THRESHOLDS.VIDEO_BOUNCE_SEC (5s)
 *  - VideoAbandoned       — left between VIDEO_BOUNCE_SEC and VIDEO_ABANDON_SEC (30s)
 *  - VideoSeekRewound     — user dragged seeker backward (rewatch signal, not a skip)
 *
 * Callsite (VideoPlayer):
 *   onPlay:       analytics.onVideoStart(video.duration)
 *   onTimeUpdate: analytics.onTimeUpdate(video.currentTime, video.duration)
 *   onPause:      analytics.onVideoPause(video.currentTime, video.duration)
 *   onSeeking:    analytics.onSeekStart(video.currentTime)
 *   onSeeked:     analytics.onSeekEnd(video.currentTime, video.duration)
 *   onEnded:      analytics.onVideoLeft(video.currentTime, video.duration)
 *   unmount:      analytics.onVideoLeft(video.currentTime, video.duration)
 *   videoId change: analytics.reset()
 */

import { useRef, useCallback, useEffect } from 'react';
import { trackEvent } from '@/lib/event-tracker';
import {
  EVENTS,
  THRESHOLDS,
  CONTENT_SOURCE,
  type ContentSource,
  type ContentCategory,
  type VideoPlayStartedProps,
  type VideoPlayPausedProps,
  type VideoPlayResumedProps,
  type VideoProgressReachedProps,
  type VideoSkippedProps,
  type VideoSeekRewoundProps,
  type VideoFullscreenToggledProps,
  type VideoVolumeChangedProps,
  type VideoAbandonedProps,
  type VideoRewatchedProps,
  type VideoBouncedProps,
  type VideoMilestone,
} from '@/lib/analytics-events';

const MILESTONES = [25, 50, 75, 100] as const;

interface UseVideoAnalyticsOptions {
  videoId: string;
  userId?: string | null;
  creatorId?: string | null;
  contentSource?: ContentSource;
  contentCategory?: ContentCategory;
  isCreatorFollowed?: boolean;
  videoTitle?: string;
  creatorName?: string;
}

export function useVideoAnalytics({
  videoId,
  userId,
  creatorId,
  contentSource = CONTENT_SOURCE.DIRECT_LINK,
  contentCategory,
  isCreatorFollowed = false,
  videoTitle,
  creatorName,
}: UseVideoAnalyticsOptions) {
  const hasStartedRef = useRef(false);
  const hasLeftRef = useRef(false);
  const isPreviouslyWatchedRef = useRef(false);
  const pendingRewatchRef = useRef<{
    from: number;
    to: number;
    rewound_sec: number;
  } | null>(null);
  const rewatchCountRef = useRef(0);
  const milestonesHit = useRef<Set<VideoMilestone>>(new Set());
  const maxReachedSec = useRef(0);
  const seekStartTimeRef = useRef<number>(0);
  const REWATCH_CONFIRM_SEC = 5; // must watch at least this many seconds after rewind to count as a rewatch

  // Check on mount if this video was previously watched by this user
  useEffect(() => {
    if (!userId || !videoId) return;
    (async () => {
      try {
        const res = await fetch(`/api/videos/${videoId}/watch-status?userId=${userId}`);
        const data = await res.json();
        isPreviouslyWatchedRef.current = data?.previously_watched ?? false;
      } catch (e) {
        // swallow - non-critical
      }
    })();
  }, [videoId, userId]);

  // ── Shared video props ────────────────────────────────────────────────────
  const buildBase = useCallback(
    (duration: number) => {
      const clampedWatched = duration > 0 ? Math.min(maxReachedSec.current, duration) : 0;
      const watchPercent = duration > 0 ? Math.min(100, Math.round((clampedWatched / duration) * 100)) : 0;
      const roundedDuration = duration > 0 ? Math.max(1, Math.round(duration)) : 0;
      const roundedWatched = Math.max(0, Math.round(clampedWatched));

      return {
        video_duration_sec: roundedDuration,
        watched_sec: roundedWatched,
        watch_duration_sec: roundedWatched,
        watch_percent: watchPercent,
        completion_percent: watchPercent,
        content_source: contentSource,
        content_category: contentCategory,
        is_creator_followed: isCreatorFollowed,
        video_title: videoTitle,
        creator_name: creatorName,
      };
    },
    [contentSource, contentCategory, isCreatorFollowed, videoTitle, creatorName],
  );

  // ── VideoPlayStarted / VideoPlayResumed — fires on play and resume ───────
  const onVideoStart = useCallback(
    (duration: number) => {
      if (!hasStartedRef.current) {
        hasStartedRef.current = true;

        trackEvent({
          event_name: EVENTS.VIDEO_PLAY_STARTED,
          user_id: userId,
          content_id: videoId,
          creator_id: creatorId,
          properties: {
            video_duration_sec: duration > 0 ? Math.max(1, Math.round(duration)) : 0,
            watched_sec: 0,
            watch_duration_sec: 0,
            watch_percent: 0,
            completion_percent: 0,
            content_source: contentSource,
            content_category: contentCategory,
            is_creator_followed: isCreatorFollowed,
            video_title: videoTitle,
            creator_name: creatorName,
          } satisfies VideoPlayStartedProps,
        });

        // Emit rewatch event if this video was previously watched
        if (isPreviouslyWatchedRef.current) {
          rewatchCountRef.current += 1;
          trackEvent({
            event_name: EVENTS.VIDEO_REWATCHED,
            user_id: userId,
            content_id: videoId,
            creator_id: creatorId,
            properties: {
              video_duration_sec: duration > 0 ? Math.max(1, Math.round(duration)) : 0,
              watched_sec: 0,
              watch_duration_sec: 0,
              watch_percent: 0,
              completion_percent: 0,
              rewatch_count: rewatchCountRef.current,
              rewatched_sec: 0,
              content_source: contentSource,
              content_category: contentCategory,
              is_creator_followed: isCreatorFollowed,
              video_title: videoTitle,
              creator_name: creatorName,
            } satisfies VideoRewatchedProps,
          });

          // Persist rewatch in DB and broadcast UI update
          (async () => {
            try {
              const res = await fetch(`/api/videos/${videoId}/rewatch`, { method: 'POST' });
              const data = await res.json();
              const rewatchCount = data?.rewatchCount ?? null;
              if (typeof window !== 'undefined') {
                window.dispatchEvent(
                  new CustomEvent('video:rewatch', { detail: { videoId: Number(videoId), rewatchCount } }),
                );
              }
            } catch (e) {
              // swallow - non-critical
            }
          })();
        }

        return;
      }

      trackEvent({
        event_name: EVENTS.VIDEO_PLAY_RESUMED,
        user_id: userId,
        content_id: videoId,
        creator_id: creatorId,
        properties: {
          ...buildBase(duration),
        } satisfies VideoPlayResumedProps,
      });
    },
    [videoId, userId, creatorId, contentSource, contentCategory, isCreatorFollowed, videoTitle, creatorName, buildBase],
  );

  // ── VideoProgressReached — fires once per milestone ───────────────────────
  const onTimeUpdate = useCallback(
    (currentTime: number, duration: number) => {
      if (!duration) return;

      // Track furthest point — prevents re-fire on seek back
      if (currentTime > maxReachedSec.current) {
        maxReachedSec.current = currentTime;
      }

      const percentReached = (maxReachedSec.current / duration) * 100;

      for (const milestone of MILESTONES) {
        if (percentReached >= milestone && !milestonesHit.current.has(milestone)) {
          milestonesHit.current.add(milestone);

          trackEvent({
            event_name: EVENTS.VIDEO_PROGRESS_REACHED,
            user_id: userId,
            content_id: videoId,
            creator_id: creatorId,
            properties: {
              ...buildBase(duration),
              milestone,
            } satisfies VideoProgressReachedProps,
          });
        }
      }

      // Confirm pending rewatch: if user watches at least REWATCH_CONFIRM_SEC after a backward seek
      if (pendingRewatchRef.current) {
        const p = pendingRewatchRef.current;
        if (currentTime - p.to >= REWATCH_CONFIRM_SEC) {
          rewatchCountRef.current += 1;
          trackEvent({
            event_name: EVENTS.VIDEO_REWATCHED,
            user_id: userId,
            content_id: videoId,
            creator_id: creatorId,
            properties: {
              ...buildBase(duration),
              rewatch_count: rewatchCountRef.current,
              rewatched_sec: Math.round(p.rewound_sec),
              rewatched_from_sec: Math.floor(p.from),
              rewatched_to_sec: Math.floor(p.to),
            } satisfies VideoRewatchedProps,
          });
          // Persist aggregate rewatch in DB and broadcast UI update
          (async () => {
            try {
              const res = await fetch(`/api/videos/${videoId}/rewatch`, { method: 'POST' });
              const data = await res.json();
              const rewatchCount = data?.rewatchCount ?? null;
              if (typeof window !== 'undefined') {
                window.dispatchEvent(
                  new CustomEvent('video:rewatch', { detail: { videoId: Number(videoId), rewatchCount } }),
                );
              }
            } catch (e) {
              // swallow - non-critical
            }
          })();
          pendingRewatchRef.current = null;
        }
      }
    },
    [videoId, userId, creatorId, buildBase],
  );

  // ── VideoPlayPaused ───────────────────────────────────────────────────────
  const onVideoPause = useCallback(
    (currentTime: number, duration: number) => {
      if (!hasStartedRef.current) return;

      trackEvent({
        event_name: EVENTS.VIDEO_PLAY_PAUSED,
        user_id: userId,
        content_id: videoId,
        creator_id: creatorId,
        properties: {
          ...buildBase(duration),
        } satisfies VideoPlayPausedProps,
      });
    },
    [videoId, userId, creatorId, buildBase],
  );

  // ── Fullscreen toggle — capture native and custom fullscreen state ───────
  const onFullscreenChange = useCallback(
    (fullscreen: boolean, currentTime: number, duration: number) => {
      if (!hasStartedRef.current) return;

      trackEvent({
        event_name: EVENTS.VIDEO_FULLSCREEN_TOGGLED,
        user_id: userId,
        content_id: videoId,
        creator_id: creatorId,
        properties: {
          ...buildBase(duration),
          fullscreen,
        } satisfies VideoFullscreenToggledProps,
      });
    },
    [videoId, userId, creatorId, buildBase],
  );

  // ── Volume change — capture user volume adjustments
  const onVolumeChange = useCallback(
    (volume: number, currentTime: number, duration: number) => {
      if (!hasStartedRef.current) return;

      trackEvent({
        event_name: EVENTS.VIDEO_VOLUME_CHANGED,
        user_id: userId,
        content_id: videoId,
        creator_id: creatorId,
        properties: {
          ...buildBase(duration),
          volume_level: Math.round(volume * 100),
        } satisfies VideoVolumeChangedProps,
      });
    },
    [videoId, userId, creatorId, buildBase],
  );

  // ── Seek tracking — record position before seek begins ───────────────────
  const onSeekStart = useCallback((currentTime: number) => {
    seekStartTimeRef.current = currentTime;
  }, []);

  // ── onSeekEnd — dispatches different events based on seek direction ───────
  //   Forward seek > VIDEO_SKIP_SEC  → VideoSkipped   (user intentionally skipping content)
  //   Backward seek                  → VideoSeekRewound (rewatch signal, never a skip)
  //   Forward seek ≤ VIDEO_SKIP_SEC  → ignored        (tiny nudge, not meaningful)
  const onSeekEnd = useCallback(
    (newTime: number, duration: number) => {
      const from = seekStartTimeRef.current;
      const delta = newTime - from;

      if (delta < 0) {
        // Backward seek — rewatch signal
        pendingRewatchRef.current = { from, to: newTime, rewound_sec: Math.abs(delta) };
        const clampedWatched = duration > 0 ? Math.min(maxReachedSec.current, duration) : 0;
        const watchPercent = duration > 0 ? Math.min(100, Math.round((clampedWatched / duration) * 100)) : 0;
        trackEvent({
          event_name: EVENTS.VIDEO_SEEK_REWOUND,
          user_id: userId,
          content_id: videoId,
          creator_id: creatorId,
          properties: {
            from_time_sec: Math.floor(from),
            to_time_sec: Math.floor(newTime),
            rewound_sec: Math.floor(Math.abs(delta)),
            watched_sec: Math.round(clampedWatched),
            watch_duration_sec: Math.round(clampedWatched),
            watch_percent: watchPercent,
            completion_percent: watchPercent,
            video_duration_sec: duration > 0 ? Math.max(1, Math.round(duration)) : 0,
            content_source: contentSource,
            content_category: contentCategory,
            video_title: videoTitle,
            creator_name: creatorName,
          } satisfies VideoSeekRewoundProps,
        });
        return;
      }

      if (delta > THRESHOLDS.VIDEO_SKIP_SEC) {
        // Forward seek beyond threshold — intentional content skip
        const clampedWatched = Math.min(maxReachedSec.current, duration);
        const watchPercent = duration > 0 ? Math.min(100, Math.round((clampedWatched / duration) * 100)) : 0;
        trackEvent({
          event_name: EVENTS.VIDEO_SKIPPED,
          user_id: userId,
          content_id: videoId,
          creator_id: creatorId,
          properties: {
            from_time_sec: Math.floor(from),
            to_time_sec: Math.floor(newTime),
            skipped_sec: Math.floor(delta),
            watched_sec: Math.round(clampedWatched),
            watch_duration_sec: Math.round(clampedWatched),
            watch_percent: watchPercent,
            completion_percent: watchPercent,
            video_duration_sec: Math.max(1, Math.round(duration)),
            content_source: contentSource,
            content_category: contentCategory,
            video_title: videoTitle,
            creator_name: creatorName,
          } satisfies VideoSkippedProps,
        });
      }
      // else: tiny forward nudge — not meaningful, ignore
    },
    [videoId, userId, creatorId, contentSource, contentCategory, videoTitle, creatorName],
  );

  // ── VideoSkipped (programmatic) — explicit skip button / chapter jump ─────
  const onSkip = useCallback(
    (from: number, to: number, duration: number) => {
      const clampedWatched = duration > 0 ? Math.min(maxReachedSec.current, duration) : 0;
      const watchPercent = duration > 0 ? Math.min(100, Math.round((clampedWatched / duration) * 100)) : 0;

      trackEvent({
        event_name: EVENTS.VIDEO_SKIPPED,
        user_id: userId,
        content_id: videoId,
        creator_id: creatorId,
        properties: {
          from_time_sec: Math.floor(from),
          to_time_sec: Math.floor(to),
          skipped_sec: Math.floor(to - from),
          watched_sec: Math.round(clampedWatched),
          watch_duration_sec: Math.round(clampedWatched),
          watch_percent: watchPercent,
          completion_percent: watchPercent,
          video_duration_sec: duration > 0 ? Math.max(1, Math.round(duration)) : 0,
          content_source: contentSource,
          content_category: contentCategory,
          video_title: videoTitle,
          creator_name: creatorName,
        } satisfies VideoSkippedProps,
      });
    },
    [videoId, userId, creatorId, contentSource, contentCategory, videoTitle, creatorName],
  );

  // ── VideoBounced / VideoAbandoned — call on unmount or videoId change ─────
  // < THRESHOLDS.VIDEO_BOUNCE_SEC  → VideoBounced  (immediate drop-off)
  // < THRESHOLDS.VIDEO_ABANDON_SEC → VideoAbandoned (content didn't hook after initial exposure)
  // ≥ 25% milestone already hit    → nothing (already captured by progress events)
  const onVideoLeft = useCallback(
    (currentTime: number, duration: number) => {
      if (!hasStartedRef.current || hasLeftRef.current) return;
      if (milestonesHit.current.has(25)) return;
      hasLeftRef.current = true;

      const watched = maxReachedSec.current;
      const clampedWatched = duration > 0 ? Math.min(watched, duration) : 0;
      const watchPercent = duration > 0 ? Math.min(100, Math.round((clampedWatched / duration) * 100)) : 0;

      if (watched < THRESHOLDS.VIDEO_BOUNCE_SEC) {
        trackEvent({
          event_name: EVENTS.VIDEO_BOUNCED,
          user_id: userId,
          content_id: videoId,
          creator_id: creatorId,
          properties: {
            video_duration_sec: duration > 0 ? Math.max(1, Math.round(duration)) : 0,
            watched_sec: Math.round(clampedWatched),
            watch_duration_sec: Math.round(clampedWatched),
            watch_percent: watchPercent,
            completion_percent: watchPercent,
            content_source: contentSource,
            content_category: contentCategory,
            is_creator_followed: isCreatorFollowed,
            video_title: videoTitle,
            creator_name: creatorName,
          } satisfies VideoBouncedProps,
        });
      } else if (watched < THRESHOLDS.VIDEO_ABANDON_SEC) {
        trackEvent({
          event_name: EVENTS.VIDEO_ABANDONED,
          user_id: userId,
          content_id: videoId,
          creator_id: creatorId,
          properties: {
            watched_sec: Math.round(clampedWatched),
            watch_duration_sec: Math.round(clampedWatched),
            watch_percent: watchPercent,
            completion_percent: watchPercent,
            video_duration_sec: duration > 0 ? Math.max(1, Math.round(duration)) : 0,
            content_source: contentSource,
            content_category: contentCategory,
            video_title: videoTitle,
            creator_name: creatorName,
          } satisfies VideoAbandonedProps,
        });
      }
    },
    [videoId, userId, creatorId, contentSource, contentCategory, isCreatorFollowed, videoTitle, creatorName],
  );

  // ── Reset — call when videoId changes ────────────────────────────────────
  const reset = useCallback(() => {
    hasStartedRef.current = false;
    hasLeftRef.current = false;
    milestonesHit.current = new Set();
    maxReachedSec.current = 0;
  }, []);

  return {
    onVideoStart,
    onTimeUpdate,
    onVideoPause,
    onVideoLeft,
    reset,
    onSeekStart,
    onSeekEnd,
    onSkip,
    onFullscreenChange,
    onVolumeChange,
  };
}
