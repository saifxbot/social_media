'use client';

import { useCallback, useEffect, useRef, type RefObject } from 'react';
import {
  CONTENT_SOURCE,
  CONTENT_TYPE,
  EVENTS,
  THRESHOLDS,
  type ContentSource,
  type QualifiedViewProps,
  type QualifiedWatchTimeProps,
} from '@/lib/analytics-events';
import { QualifiedViewAccumulator, isQualifiedPlaybackActive } from '@/lib/analytics/qualified-view-accumulator';
import { WatchCompletionTracker } from '@/lib/analytics/watch-completion-tracker';
import { QualifiedWatchTimeReporter } from '@/lib/analytics/qualified-watch-time-reporter';
import { eventTracker, trackEvent } from '@/lib/event-tracker';
import { useVideoStartupTracking } from '@/hooks/useVideoStartupTracking';
import { useVideoRebufferTracking } from '@/hooks/useVideoRebufferTracking';
import { useUniqueReachTracking } from '@/hooks/useUniqueReachTracking';
import { reportSearchResultConsumed, SEARCH_CONSUMPTION_MS } from '@/lib/analytics/search-result-consumption';

type Options = {
  videoRef: RefObject<HTMLVideoElement | null>;
  contentId?: string | number | null;
  videoId?: number | null;
  userId?: string | null;
  creatorId?: string | null;
  contentSource?: ContentSource;
  onContentExposed?: (exposureId: string) => void;
};

/** Counts active wall-clock playback only while the video and browser tab are visible. */
export function useQualifiedViewTracking({
  videoRef,
  contentId,
  videoId,
  userId,
  creatorId,
  contentSource = CONTENT_SOURCE.DIRECT_LINK,
  onContentExposed,
}: Options): void {
  useVideoStartupTracking({ videoRef, contentId, userId, creatorId, contentSource });
  useVideoRebufferTracking({ videoRef, contentId, userId, creatorId, contentSource });
  const exposureIdRef = useRef<string | null>(null);
  const onContentExposedRef = useRef(onContentExposed);
  onContentExposedRef.current = onContentExposed;
  const captureExposure = useCallback((exposureId: string) => {
    exposureIdRef.current = exposureId;
    onContentExposedRef.current?.(exposureId);
  }, []);
  useEffect(() => {
    exposureIdRef.current = null;
  }, [contentId, userId, contentSource]);
  useUniqueReachTracking({
    elementRef: videoRef,
    contentId,
    contentType: CONTENT_TYPE.VIDEO,
    viewerId: userId,
    creatorId,
    contentSource,
    onExposed: captureExposure,
  });
  const identityRef = useRef({ userId, creatorId, contentSource });
  identityRef.current = { userId, creatorId, contentSource };
  useEffect(() => {
    if (contentId === undefined || contentId === null || String(contentId) === '') return;
    if (typeof IntersectionObserver === 'undefined') return;

    const attach = (video: HTMLVideoElement) => {
      const accumulator = new QualifiedViewAccumulator();
      const watchReporter = new QualifiedWatchTimeReporter();
      const completion = new WatchCompletionTracker(
        () => globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`,
      );
      const emitPlayback = (
        eventName: typeof EVENTS.VIDEO_PLAYBACK_STARTED | typeof EVENTS.VIDEO_PLAYBACK_COMPLETED,
        id: string,
        method?: 'threshold' | 'ended',
      ) => {
        trackEvent({
          event_name: eventName,
          user_id: identityRef.current.userId,
          content_id: String(videoId ?? contentId),
          creator_id: identityRef.current.creatorId,
          properties: {
            playback_id: id,
            content_source: identityRef.current.contentSource,
            metric_version: 1,
            ...(method ? { completion_method: method } : {}),
          },
        });
      };
      const onPlay = () => {
        const id = completion.start();
        if (id) emitPlayback(EVENTS.VIDEO_PLAYBACK_STARTED, id);
      };
      const onProgress = () => {
        const id = completion.progress(video.currentTime, video.duration, video.seeking);
        if (id) emitPlayback(EVENTS.VIDEO_PLAYBACK_COMPLETED, id, 'threshold');
      };
      const onEnded = () => {
        const id = completion.end();
        if (id) emitPlayback(EVENTS.VIDEO_PLAYBACK_COMPLETED, id, 'ended');
      };
      const playbackId = globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`;
      let viewportRatio = 0;
      let lastTick = performance.now();
      let wasActive = false;
      let buffering = false;
      let searchConsumptionReported = false;
      const isActive = () =>
        !buffering &&
        isQualifiedPlaybackActive({
          tabVisible: document.visibilityState === 'visible',
          viewportRatio,
          paused: video.paused,
          ended: video.ended,
          seeking: video.seeking,
          readyState: video.readyState,
        });
      const resetSampling = () => {
        lastTick = performance.now();
        wasActive = isActive();
      };
      const reportWatchTime = (force: boolean) => {
        const watchedMs = accumulator.watchedMs;
        if (!identityRef.current.userId || !watchReporter.shouldReport(watchedMs, force)) return;
        trackEvent({
          event_name: EVENTS.QUALIFIED_WATCH_TIME,
          user_id: identityRef.current.userId,
          content_id: String(contentId),
          creator_id: identityRef.current.creatorId,
          properties: {
            playback_id: playbackId,
            ...(exposureIdRef.current ? { exposure_id: exposureIdRef.current } : {}),
            active_watch_ms: watchedMs,
            required_watch_ms: THRESHOLDS.QUALIFIED_VIEW_MS,
            min_viewport_ratio: THRESHOLDS.QUALIFIED_VIEW_VIEWPORT_RATIO,
            content_source: identityRef.current.contentSource,
            metric_version: 1,
          } satisfies QualifiedWatchTimeProps,
        });
      };
      const stopSampling = () => {
        reportWatchTime(true);
        buffering = true;
        resetSampling();
      };
      const resumeSampling = () => {
        buffering = false;
        resetSampling();
      };
      const observer = new IntersectionObserver(
        ([entry]) => {
          reportWatchTime(true);
          viewportRatio = entry?.intersectionRatio ?? 0;
          resetSampling();
        },
        { threshold: [0, THRESHOLDS.QUALIFIED_VIEW_VIEWPORT_RATIO, 1] },
      );
      observer.observe(video);

      const timer = window.setInterval(() => {
        const now = performance.now();
        const active = isActive();
        if (accumulator.tick(now - lastTick, active && wasActive)) {
          trackEvent({
            event_name: EVENTS.QUALIFIED_VIEW,
            user_id: identityRef.current.userId,
            content_id: String(contentId),
            creator_id: identityRef.current.creatorId,
            properties: {
              playback_id: playbackId,
              ...(exposureIdRef.current ? { exposure_id: exposureIdRef.current } : {}),
              active_watch_ms: accumulator.watchedMs,
              required_watch_ms: THRESHOLDS.QUALIFIED_VIEW_MS,
              min_viewport_ratio: THRESHOLDS.QUALIFIED_VIEW_VIEWPORT_RATIO,
              content_source: identityRef.current.contentSource,
              metric_version: 1,
            } satisfies QualifiedViewProps,
          });
          if (identityRef.current.userId && Number.isSafeInteger(videoId) && (videoId ?? 0) > 0) {
            void fetch('/api/analytics/follower-conversion/eligible-view', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ videoId, playbackId }),
              keepalive: true,
            }).catch(() => {
              // The qualified view remains valid; the verified non-follower sample is unavailable.
            });
          }
        }
        if (!searchConsumptionReported && accumulator.watchedMs >= SEARCH_CONSUMPTION_MS) {
          searchConsumptionReported = reportSearchResultConsumed({
            userId: identityRef.current.userId,
            resultType: 'video',
            resultContentId: String(videoId ?? contentId),
            activeConsumptionMs: accumulator.watchedMs,
          });
        }
        reportWatchTime(false);
        wasActive = active;
        lastTick = now;
      }, 250);

      video.addEventListener('play', onPlay);
      video.addEventListener('timeupdate', onProgress);
      video.addEventListener('ended', onEnded);
      const onEmptied = () => completion.reset();
      video.addEventListener('emptied', onEmptied);
      if (!video.paused && !video.ended) onPlay();
      for (const eventName of ['waiting', 'seeking']) video.addEventListener(eventName, stopSampling);
      for (const eventName of ['play', 'playing', 'seeked']) video.addEventListener(eventName, resumeSampling);
      const pauseSampling = () => {
        reportWatchTime(true);
        resetSampling();
      };
      for (const eventName of ['pause', 'ended']) video.addEventListener(eventName, pauseSampling);
      const onVisibilityChange = () => {
        pauseSampling();
        if (document.visibilityState === 'hidden') void eventTracker.flush(true);
      };
      const onPageHide = () => {
        reportWatchTime(true);
        void eventTracker.flush(true);
      };
      document.addEventListener('visibilitychange', onVisibilityChange);
      window.addEventListener('pagehide', onPageHide);

      return () => {
        reportWatchTime(true);
        window.clearInterval(timer);
        video.removeEventListener('play', onPlay);
        video.removeEventListener('timeupdate', onProgress);
        video.removeEventListener('ended', onEnded);
        video.removeEventListener('emptied', onEmptied);
        observer.disconnect();
        for (const eventName of ['waiting', 'seeking']) video.removeEventListener(eventName, stopSampling);
        for (const eventName of ['play', 'playing', 'seeked']) video.removeEventListener(eventName, resumeSampling);
        for (const eventName of ['pause', 'ended']) video.removeEventListener(eventName, pauseSampling);
        document.removeEventListener('visibilitychange', onVisibilityChange);
        window.removeEventListener('pagehide', onPageHide);
      };
    };

    // A policy gate may mount its <video> only after the viewer confirms/reveals it.
    // Poll only until that first mount, so ordinary feed cards have no extra timer.
    let detach: (() => void) | undefined;
    let attachmentTimer: number | undefined;
    const attachWhenReady = () => {
      const video = videoRef.current;
      if (!video) return;
      detach = attach(video);
      if (attachmentTimer !== undefined) window.clearInterval(attachmentTimer);
    };
    attachWhenReady();
    if (!detach) attachmentTimer = window.setInterval(attachWhenReady, 250);
    return () => {
      if (attachmentTimer !== undefined) window.clearInterval(attachmentTimer);
      detach?.();
    };
  }, [videoRef, contentId, videoId]);
}
