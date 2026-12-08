'use client';

import { useEffect, useRef, type RefObject } from 'react';
import {
  CONTENT_SOURCE,
  EVENTS,
  THRESHOLDS,
  type ContentSource,
  type VideoPlaybackQualitySampleProps,
} from '@/lib/analytics-events';
import { VideoRebufferAccumulator } from '@/lib/analytics/video-rebuffer-accumulator';
import { flushEvents, trackEvent } from '@/lib/event-tracker';

type Options = {
  videoRef: RefObject<HTMLVideoElement | null>;
  contentId?: string | number | null;
  userId?: string | null;
  creatorId?: string | null;
  contentSource?: ContentSource;
};

/** Measures visible playback and actual rebuffering after the first rendered frame. */
export function useVideoRebufferTracking({
  videoRef,
  contentId,
  userId,
  creatorId,
  contentSource = CONTENT_SOURCE.DIRECT_LINK,
}: Options): void {
  const identityRef = useRef({ userId, creatorId, contentSource });
  identityRef.current = { userId, creatorId, contentSource };

  useEffect(() => {
    if (contentId === undefined || contentId === null || String(contentId) === '') return;
    if (typeof IntersectionObserver === 'undefined') return;

    const attach = (video: HTMLVideoElement) => {
      // A rendered frame is the only reliable boundary between startup and rebuffering.
      if (typeof video.requestVideoFrameCallback !== 'function') return () => {};

      const accumulator = new VideoRebufferAccumulator();
      const playbackId = globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`;
      let viewportRatio = 0;
      let playing = false;
      let buffering = false;
      let frameCallbackId: number | null = null;
      let frameVersion = 0;
      let snapshotSeq = 0;
      let lastSnapshot: string | null = null;

      const eligible = () =>
        document.visibilityState === 'visible' &&
        viewportRatio >= THRESHOLDS.QUALIFIED_VIEW_VIEWPORT_RATIO &&
        !video.paused &&
        !video.ended &&
        !video.seeking;

      const sync = () => {
        const state = !eligible() ? 'idle' : buffering ? 'rebuffering' : playing ? 'playing' : 'idle';
        accumulator.transition(state, performance.now());
      };

      const emitSnapshot = () => {
        const totals = accumulator.snapshot(performance.now());
        if (!totals) return;
        const key = `${totals.playbackMs}:${totals.rebufferMs}`;
        if (key === lastSnapshot) return;
        lastSnapshot = key;
        snapshotSeq += 1;
        trackEvent({
          event_name: EVENTS.VIDEO_PLAYBACK_QUALITY_SAMPLE,
          user_id: identityRef.current.userId,
          content_id: String(contentId),
          creator_id: identityRef.current.creatorId,
          properties: {
            playback_id: playbackId,
            playback_ms: totals.playbackMs,
            rebuffer_ms: totals.rebufferMs,
            snapshot_seq: snapshotSeq,
            content_source: identityRef.current.contentSource,
            metric_version: 1,
          } satisfies VideoPlaybackQualitySampleProps,
        });
      };

      const cancelFirstFrame = () => {
        frameVersion += 1;
        if (frameCallbackId !== null && typeof video.cancelVideoFrameCallback === 'function') {
          video.cancelVideoFrameCallback(frameCallbackId);
        }
        frameCallbackId = null;
      };
      const scheduleFirstFrame = () => {
        if (accumulator.hasFirstFrame || frameCallbackId !== null || video.paused || video.ended) return;
        const version = ++frameVersion;
        frameCallbackId = video.requestVideoFrameCallback((now) => {
          if (version !== frameVersion) return;
          frameCallbackId = null;
          if (video.paused || video.ended || video.seeking) return;
          accumulator.observeFirstFrame(now);
          sync();
        });
      };

      const onPlaying = () => {
        buffering = false;
        playing = true;
        scheduleFirstFrame();
        sync();
        emitSnapshot();
      };
      const onWaiting = () => {
        if (accumulator.hasFirstFrame && playing && !video.seeking) buffering = true;
        playing = false;
        sync();
        emitSnapshot();
      };
      const onIdle = () => {
        playing = false;
        buffering = false;
        sync();
        emitSnapshot();
        if (!accumulator.hasFirstFrame) cancelFirstFrame();
      };
      const onSeeked = () => {
        if (video.paused || video.ended || video.readyState < 3) return;
        playing = true;
        buffering = false;
        scheduleFirstFrame();
        sync();
      };
      const onVisibilityChange = () => {
        sync();
        if (document.visibilityState !== 'visible') {
          emitSnapshot();
          void flushEvents(true);
        } else if (playing) {
          scheduleFirstFrame();
        }
      };
      const onPageHide = () => {
        accumulator.transition('idle', performance.now());
        emitSnapshot();
        void flushEvents(true);
      };

      const observer = new IntersectionObserver(
        ([entry]) => {
          const wasVisible = viewportRatio >= THRESHOLDS.QUALIFIED_VIEW_VIEWPORT_RATIO;
          viewportRatio = entry?.intersectionRatio ?? 0;
          sync();
          if (wasVisible && viewportRatio < THRESHOLDS.QUALIFIED_VIEW_VIEWPORT_RATIO) emitSnapshot();
        },
        { threshold: [0, THRESHOLDS.QUALIFIED_VIEW_VIEWPORT_RATIO, 1] },
      );
      observer.observe(video);

      video.addEventListener('playing', onPlaying);
      video.addEventListener('waiting', onWaiting);
      video.addEventListener('seeked', onSeeked);
      for (const eventName of ['pause', 'ended', 'seeking', 'emptied']) video.addEventListener(eventName, onIdle);
      document.addEventListener('visibilitychange', onVisibilityChange);
      window.addEventListener('pagehide', onPageHide);
      const timer = window.setInterval(emitSnapshot, 30000);
      if (!video.paused && video.readyState >= 2) {
        playing = true;
        scheduleFirstFrame();
      }

      return () => {
        accumulator.transition('idle', performance.now());
        emitSnapshot();
        window.clearInterval(timer);
        cancelFirstFrame();
        observer.disconnect();
        video.removeEventListener('playing', onPlaying);
        video.removeEventListener('waiting', onWaiting);
        video.removeEventListener('seeked', onSeeked);
        for (const eventName of ['pause', 'ended', 'seeking', 'emptied']) video.removeEventListener(eventName, onIdle);
        document.removeEventListener('visibilitychange', onVisibilityChange);
        window.removeEventListener('pagehide', onPageHide);
      };
    };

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
  }, [videoRef, contentId]);
}
