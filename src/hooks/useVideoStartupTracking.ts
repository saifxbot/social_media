'use client';

import { useEffect, useRef, type RefObject } from 'react';
import { CONTENT_SOURCE, EVENTS, type ContentSource, type VideoFirstFrameRenderedProps } from '@/lib/analytics-events';
import { VideoStartupAttempt } from '@/lib/analytics/video-startup-attempt';
import { trackEvent } from '@/lib/event-tracker';

type Options = {
  videoRef: RefObject<HTMLVideoElement | null>;
  contentId?: string | number | null;
  userId?: string | null;
  creatorId?: string | null;
  contentSource?: ContentSource;
};

/** Measures the first native play event to the first rendered frame, not loading or seek/resume time. */
export function useVideoStartupTracking({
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

    const attach = (video: HTMLVideoElement) => {
      // Unsupported browsers are excluded rather than reporting an approximate first-frame time.
      if (typeof video.requestVideoFrameCallback !== 'function') return () => {};

      const attempt = new VideoStartupAttempt();
      const playbackId = globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`;
      let frameCallbackId: number | null = null;
      let attemptVersion = 0;

      const cancel = () => {
        attemptVersion += 1;
        if (frameCallbackId !== null && typeof video.cancelVideoFrameCallback === 'function') {
          video.cancelVideoFrameCallback(frameCallbackId);
        }
        frameCallbackId = null;
        attempt.cancel();
      };
      const onVisibilityChange = () => {
        if (document.visibilityState !== 'visible') cancel();
      };
      const onPlay = () => {
        if (document.visibilityState !== 'visible' || !attempt.start(performance.now())) return;
        const version = ++attemptVersion;
        frameCallbackId = video.requestVideoFrameCallback((now) => {
          if (version !== attemptVersion) return;
          frameCallbackId = null;
          if (video.paused || video.ended || document.visibilityState !== 'visible') {
            attempt.cancel();
            return;
          }
          const startupMs = attempt.complete(now);
          if (startupMs === null) return;
          trackEvent({
            event_name: EVENTS.VIDEO_FIRST_FRAME_RENDERED,
            user_id: identityRef.current.userId,
            content_id: String(contentId),
            creator_id: identityRef.current.creatorId,
            properties: {
              playback_id: playbackId,
              startup_ms: startupMs,
              content_source: identityRef.current.contentSource,
              timing_start: 'play_event',
              metric_version: 1,
            } satisfies VideoFirstFrameRenderedProps,
          });
        });
      };

      video.addEventListener('play', onPlay);
      for (const eventName of ['pause', 'ended', 'emptied']) video.addEventListener(eventName, cancel);
      document.addEventListener('visibilitychange', onVisibilityChange);

      return () => {
        cancel();
        video.removeEventListener('play', onPlay);
        for (const eventName of ['pause', 'ended', 'emptied']) video.removeEventListener(eventName, cancel);
        document.removeEventListener('visibilitychange', onVisibilityChange);
      };
    };

    // A policy gate can mount the video after the surrounding component.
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
