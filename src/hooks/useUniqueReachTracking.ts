'use client';

import { useEffect, type RefObject } from 'react';
import { CONTENT_SOURCE, CONTENT_TYPE, THRESHOLDS, type ContentSource } from '@/lib/analytics-events';
import { buildContentExposureEvent, UniqueReachExposureGate } from '@/lib/analytics/unique-reach-exposure-gate';
import { trackEvent } from '@/lib/event-tracker';
import { recordFeedPostExposure } from '@/lib/analytics/feed-post-exposure';

type Options = {
  elementRef: RefObject<HTMLElement | null>;
  contentId?: string | number | null;
  contentType: typeof CONTENT_TYPE.POST | typeof CONTENT_TYPE.VIDEO;
  viewerId?: string | null;
  creatorId?: string | null;
  contentSource?: ContentSource;
  enabled?: boolean;
  onExposed?: (exposureId: string) => void;
};

/** Record a signed-in exposure after 1s continuously visible at >=50% viewport. */
export function useUniqueReachTracking({
  elementRef,
  contentId,
  contentType,
  viewerId,
  creatorId,
  contentSource = CONTENT_SOURCE.DIRECT_LINK,
  enabled = true,
  onExposed,
}: Options): void {
  useEffect(() => {
    if (!enabled || !viewerId || contentId === null || contentId === undefined || !String(contentId)) return;
    if (creatorId && viewerId === creatorId) return;
    if (typeof IntersectionObserver === 'undefined') return;

    const gate = new UniqueReachExposureGate();
    const exposureId = globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`;
    let viewportRatio = 0;
    let timeout: number | undefined;
    let attachmentTimer: number | undefined;
    let observer: IntersectionObserver | undefined;
    let attached = false;

    const evaluate = () => {
      if (timeout !== undefined) window.clearTimeout(timeout);
      timeout = undefined;
      const now = performance.now();
      const eligible =
        document.visibilityState === 'visible' && viewportRatio >= THRESHOLDS.UNIQUE_REACH_VIEWPORT_RATIO;
      if (gate.update(eligible, now)) {
        const event = buildContentExposureEvent({
          contentId,
          contentType,
          viewerId,
          creatorId,
          contentSource,
          exposureId,
        });
        if (event) {
          trackEvent(event);
          if (contentType === CONTENT_TYPE.POST && contentSource === CONTENT_SOURCE.HOMEPAGE_FEED) {
            recordFeedPostExposure(viewerId, contentId, exposureId);
          }
          onExposed?.(exposureId);
        }
        observer?.disconnect();
        return;
      }
      const remaining = gate.remainingMs(now);
      if (remaining !== null && eligible) timeout = window.setTimeout(evaluate, remaining);
    };

    const attach = () => {
      const element = elementRef.current;
      if (!element || attached) return;
      attached = true;
      observer = new IntersectionObserver(
        ([entry]) => {
          viewportRatio = entry?.intersectionRatio ?? 0;
          evaluate();
        },
        { threshold: [0, THRESHOLDS.UNIQUE_REACH_VIEWPORT_RATIO, 1] },
      );
      observer.observe(element);
      if (attachmentTimer !== undefined) window.clearInterval(attachmentTimer);
    };

    attach();
    if (!attached) attachmentTimer = window.setInterval(attach, 250);
    document.addEventListener('visibilitychange', evaluate);
    return () => {
      if (timeout !== undefined) window.clearTimeout(timeout);
      if (attachmentTimer !== undefined) window.clearInterval(attachmentTimer);
      document.removeEventListener('visibilitychange', evaluate);
      observer?.disconnect();
    };
  }, [elementRef, contentId, contentType, viewerId, creatorId, contentSource, enabled, onExposed]);
}
