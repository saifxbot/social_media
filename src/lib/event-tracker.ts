'use client';

/**
 * lib/event-tracker.ts
 *
 * Responsibilities:
 *  - Attach session context (session_id, device_type, platform) automatically
 *  - Batch events and flush on timer / unload / batch full
 *  - Serialize properties to JSON string at send time
 *
 * Schema validation lives in analytics-events.ts (WireEventSchema).
 * This file just builds the wire shape and sends it.
 */

import type { EventName, WireEvent } from './analytics-events';
import { DEVICE_TYPE, EVENTS, PLATFORM, THRESHOLDS } from './analytics-events';

// ─── Safe UUID generator ──────────────────────────────────────────────────────
function generateUUID(): string {
  // crypto.randomUUID() requires a secure context (HTTPS).
  // Fall back to a RFC-4122 v4 compliant UUID when it's unavailable.
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }

  // Fallback: manual v4 UUID via crypto.getRandomValues or Math.random
  const getRandomValues = (buf: Uint8Array): Uint8Array => {
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
      return crypto.getRandomValues(buf);
    }
    // Last resort — not cryptographically secure, but fine for event IDs
    const result = new Uint8Array(buf.length);
    for (let i = 0; i < result.length; i += 1) result[i] = Math.random() * 256;
    return result;
  };

  const bytes = getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] % 16) + 0x40; // version 4
  bytes[8] = (bytes[8] % 64) + 0x80; // variant bits

  return Array.from(bytes)
    .map((b, i) =>
      [4, 6, 8, 10].includes(i) ? `-${b.toString(16).padStart(2, '0')}` : b.toString(16).padStart(2, '0'),
    )
    .join('');
}

// ─── What callers pass to trackEvent() ───────────────────────────────────────
// Properties stay as a typed object until just before the network call.
export type TrackInput = {
  event_name: EventName;
  user_id?: string | null;
  content_id?: string | null;
  creator_id?: string | null;
  ad_id?: string | null;
  experiment_id?: string | null;
  variant_id?: string | null;
  properties?: Record<string, unknown>;
};

// ─── Pure helpers ─────────────────────────────────────────────────────────────

function getTimeOfDayBucket(timestampMs: number): 'morning' | 'afternoon' | 'evening' | 'night' {
  const hour = new Date(timestampMs).getHours();
  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 17) return 'afternoon';
  if (hour >= 17 && hour < 22) return 'evening';
  return 'night';
}

function getOrCreateSessionId(): string {
  if (typeof window === 'undefined') return 'ssr';
  const key = 'analytics_session_id';
  const existing = sessionStorage.getItem(key);
  if (existing) return existing;
  const id = `${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
  sessionStorage.setItem(key, id);
  return id;
}

function getOrCreateAnonymousId(): string | null {
  if (typeof window === 'undefined') return null;
  const key = 'analytics_anonymous_id';
  const existing = localStorage.getItem(key);
  if (existing) return existing;
  const id = generateUUID();
  localStorage.setItem(key, id);
  return id;
}

function getDeviceType(): WireEvent['device_type'] {
  if (typeof window === 'undefined') return DEVICE_TYPE.DESKTOP;
  const w = window.innerWidth;
  if (w < 768) return DEVICE_TYPE.MOBILE;
  if (w < 1024) return DEVICE_TYPE.TABLET;
  return DEVICE_TYPE.DESKTOP;
}

// ─────────────────────────────────────────────────────────────────────────────

class EventTracker {
  private static instance: EventTracker;

  private queue: Array<TrackInput & { timestamp: string }> = [];

  private readonly batchSize = 10;

  private readonly maxBatchWaitMs = 2000;

  private batchTimeout: ReturnType<typeof setTimeout> | null = null;

  private sessionId: string;

  private isOnline = true;

  private lifecycleInitialized = false;

  private signupDateMs: number | null = null;

  private authenticatedUserId: string | null = null;

  private sessionStarted = false;

  private crashRecordedForSession = false;

  private activeSessionInstanceId: string | null = null;

  private sessionStartTimeMs: number | null = null;

  private activeDurationMs = 0;

  private pauseCount = 0;

  private firstActionTimestampMs: number | null = null;

  private contentCountSeen = 0;

  private contentCountEngaged = 0;

  private heartbeatTimer: number | null = null;

  private inactivityTimeout: number | null = null;

  private visibleSinceLastStart = false;

  private sessionNumberLifetime = 0;

  private lastSessionEndMs: number | null = null;

  private readonly sessionLifetimeKey = 'analytics_session_lifetime';

  private readonly sessionLastEndKey = 'analytics_last_session_end';

  private readonly scrollOptions: AddEventListenerOptions = { passive: true };

  private readonly onOnline = () => {
    this.isOnline = true;
    this.flush();
  };

  private readonly onOffline = () => {
    this.isOnline = false;
  };

  private readonly onVisibilityChange = () => this.handleVisibilityChange();

  private readonly onPointerDown = () => this.handleUserInteraction();

  private readonly onScroll = () => this.handleUserInteraction();

  private readonly onWindowError = (_event: ErrorEvent) => this.recordSessionCrash('uncaught_error');

  private readonly onUnhandledRejection = (_event: PromiseRejectionEvent) =>
    this.recordSessionCrash('unhandled_rejection');

  private readonly onBeforeUnload = () => {
    this.stopSession('tab_closed');
    this.flush(true);
  };

  private readonly onPageHide = () => {
    this.stopSession('navigation_away');
    this.flush(true);
  };

  private constructor() {
    this.sessionId = getOrCreateSessionId();
    if (typeof window === 'undefined') return;
    this.loadSessionMetadata();
  }

  public initSessionLifecycle(): void {
    if (typeof window === 'undefined' || this.lifecycleInitialized) return;
    this.lifecycleInitialized = true;
    this.visibleSinceLastStart = document.visibilityState === 'visible';

    window.addEventListener('online', this.onOnline);
    window.addEventListener('offline', this.onOffline);
    window.addEventListener('beforeunload', this.onBeforeUnload);
    window.addEventListener('pagehide', this.onPageHide);
    window.addEventListener('error', this.onWindowError);
    window.addEventListener('unhandledrejection', this.onUnhandledRejection);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    document.addEventListener('pointerdown', this.onPointerDown);
    document.addEventListener('scroll', this.onScroll, this.scrollOptions);
  }

  public destroy(): void {
    if (typeof window === 'undefined') return;

    if (this.sessionStarted) {
      this.stopSession('navigation_away');
    }

    this.stopHeartbeat();
    if (this.inactivityTimeout) {
      clearTimeout(this.inactivityTimeout);
      this.inactivityTimeout = null;
    }

    window.removeEventListener('online', this.onOnline);
    window.removeEventListener('offline', this.onOffline);
    window.removeEventListener('beforeunload', this.onBeforeUnload);
    window.removeEventListener('pagehide', this.onPageHide);
    window.removeEventListener('error', this.onWindowError);
    window.removeEventListener('unhandledrejection', this.onUnhandledRejection);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    document.removeEventListener('pointerdown', this.onPointerDown);
    document.removeEventListener('scroll', this.onScroll, this.scrollOptions);

    this.lifecycleInitialized = false;
    this.visibleSinceLastStart = false;
    this.sessionStarted = false;
    this.crashRecordedForSession = false;
    this.activeSessionInstanceId = null;
    this.sessionStartTimeMs = null;
    this.activeDurationMs = 0;
    this.pauseCount = 0;
    this.firstActionTimestampMs = null;
    this.contentCountSeen = 0;
    this.contentCountEngaged = 0;
  }

  public setUserContext(signupDate: Date | string | null): void {
    if (!signupDate) return;
    try {
      const ms = new Date(signupDate).getTime();
      if (!Number.isNaN(ms)) this.signupDateMs = ms;
    } catch {
      // ignore invalid date
    }
  }

  public setAuthenticatedUserId(userId: string | null | undefined): void {
    this.authenticatedUserId = userId?.trim() || null;
  }

  public incrementContentSeen(): void {
    if (!this.sessionStarted) return;
    this.contentCountSeen += 1;
  }

  private loadSessionMetadata(): void {
    try {
      const lifetime = localStorage.getItem(this.sessionLifetimeKey);
      this.sessionNumberLifetime = lifetime ? Number(lifetime) : 0;
      const lastEnd = localStorage.getItem(this.sessionLastEndKey);
      this.lastSessionEndMs = lastEnd ? Number(lastEnd) : null;
    } catch {
      this.sessionNumberLifetime = 0;
      this.lastSessionEndMs = null;
    }
  }

  private persistSessionMetadata(): void {
    try {
      localStorage.setItem(this.sessionLifetimeKey, String(this.sessionNumberLifetime));
      if (this.lastSessionEndMs !== null) {
        localStorage.setItem(this.sessionLastEndKey, String(this.lastSessionEndMs));
      }
    } catch {
      // ignore localStorage issues
    }
  }

  private handleVisibilityChange(): void {
    const visible = document.visibilityState === 'visible';

    if (visible) {
      this.visibleSinceLastStart = true;
      if (this.inactivityTimeout) {
        clearTimeout(this.inactivityTimeout);
        this.inactivityTimeout = null;
      }
      if (this.sessionStarted) {
        this.startHeartbeat();
      }
      return;
    }

    if (this.sessionStarted) {
      this.pauseCount += 1;
      this.stopHeartbeat();
      this.inactivityTimeout = window.setTimeout(
        () => this.stopSession('inactivity_timeout'),
        1000 * 60 * THRESHOLDS.SESSION_INACTIVITY_MIN,
      );
    }
  }

  private handleUserInteraction(): void {
    if (!this.visibleSinceLastStart || this.sessionStarted) return;
    this.startSession();
  }

  private startSession(): void {
    if (this.sessionStarted) return;

    this.sessionStarted = true;
    this.crashRecordedForSession = false;
    this.activeSessionInstanceId = generateUUID();
    this.sessionStartTimeMs = Date.now();
    this.sessionNumberLifetime += 1;
    this.firstActionTimestampMs = null;
    this.activeDurationMs = 0;
    this.pauseCount = 0;
    this.contentCountSeen = 0;
    this.contentCountEngaged = 0;
    this.startHeartbeat();

    this.track({
      event_name: EVENTS.SESSION_STARTED,
      properties: this.computeSessionStartedProps(),
    });
  }

  private startHeartbeat(): void {
    if (this.heartbeatTimer) return;
    this.heartbeatTimer = window.setInterval(() => this.tickHeartbeat(), 30000);
  }

  private recordSessionCrash(errorKind: 'uncaught_error' | 'unhandled_rejection'): void {
    if (!this.sessionStarted || !this.activeSessionInstanceId || this.crashRecordedForSession) return;
    this.crashRecordedForSession = true;
    this.track({
      event_name: EVENTS.SESSION_CRASH_RECORDED,
      user_id: this.authenticatedUserId,
      properties: { metric_version: 1, error_kind: errorKind },
    });
    void this.flush();
  }

  private stopHeartbeat(): void {
    if (!this.heartbeatTimer) return;
    clearInterval(this.heartbeatTimer);
    this.heartbeatTimer = null;
  }

  private tickHeartbeat(): void {
    if (!this.sessionStarted) return;
    this.activeDurationMs += 30000;
    this.track({ event_name: EVENTS.SESSION_HEARTBEAT, properties: {} });
  }

  private stopSession(exitType: 'tab_closed' | 'inactivity_timeout' | 'navigation_away'): void {
    if (!this.sessionStarted) return;

    this.sessionStarted = false;
    if (this.inactivityTimeout) {
      clearTimeout(this.inactivityTimeout);
      this.inactivityTimeout = null;
    }
    this.stopHeartbeat();

    this.track({
      event_name: EVENTS.SESSION_ENDED,
      properties: this.computeSessionEndedProps(exitType),
    });
    this.activeSessionInstanceId = null;

    this.lastSessionEndMs = Date.now();
    this.persistSessionMetadata();
  }

  private computeSessionStartedProps(): Record<string, unknown> {
    const now = Date.now();
    const daysSinceSignup = this.signupDateMs ? Math.floor((now - this.signupDateMs) / 86400000) : null;
    const daysSinceLastSession =
      this.lastSessionEndMs !== null ? Math.floor((now - this.lastSessionEndMs) / 86400000) : null;
    return {
      time_of_day_bucket: getTimeOfDayBucket(now),
      days_since_signup: daysSinceSignup,
      days_since_last_session: daysSinceLastSession,
      is_first_session: this.sessionNumberLifetime === 1,
      session_number_lifetime: this.sessionNumberLifetime,
    };
  }

  private computeSessionEndedProps(
    exitType: 'tab_closed' | 'inactivity_timeout' | 'navigation_away',
  ): Record<string, unknown> {
    const durationSec = this.sessionStartTimeMs ? Math.floor((Date.now() - this.sessionStartTimeMs) / 1000) : 0;
    const firstActionTime =
      this.firstActionTimestampMs !== null && this.sessionStartTimeMs !== null
        ? Math.max(0, Math.floor((this.firstActionTimestampMs - this.sessionStartTimeMs) / 1000))
        : null;
    const seen = this.contentCountSeen;
    const engaged = this.contentCountEngaged;
    return {
      duration_sec: durationSec,
      active_duration_sec: Math.floor(this.activeDurationMs / 1000),
      pause_count: this.pauseCount,
      time_to_first_action_sec: firstActionTime,
      ttfma_metric_version: 2,
      content_count_seen: seen,
      content_count_engaged: engaged,
      engagement_rate: seen > 0 ? Math.min(1, engaged / seen) : 0,
      exit_type: exitType,
    };
  }

  static getInstance(): EventTracker {
    if (!EventTracker.instance) EventTracker.instance = new EventTracker();
    return EventTracker.instance;
  }

  private startTimer(): void {
    if (this.batchTimeout) return;
    this.batchTimeout = setTimeout(() => this.flush(), this.maxBatchWaitMs);
  }

  private clearTimer(): void {
    if (this.batchTimeout) {
      clearTimeout(this.batchTimeout);
      this.batchTimeout = null;
    }
  }

  private async send(events: Array<TrackInput & { timestamp: string }>, useBeacon = false): Promise<void> {
    if (events.length === 0) return;

    // Build wire format here — one place, just before the network call
    const wire: WireEvent[] = events.map((e) => ({
      event_id: generateUUID(),
      event_name: e.event_name,
      user_id: e.user_id ?? null,
      anonymous_id: getOrCreateAnonymousId(),
      session_id: this.sessionId,
      device_type: getDeviceType(),
      platform: PLATFORM.WEB,
      content_id: e.content_id ?? null,
      creator_id: e.creator_id ?? null,
      ad_id: e.ad_id ?? null,
      experiment_id: e.experiment_id ?? null,
      variant_id: e.variant_id ?? null,
      timestamp: e.timestamp,
      properties: e.properties ? JSON.stringify(e.properties) : undefined,
    }));

    const body = JSON.stringify({ events: wire });

    try {
      if (useBeacon && navigator.sendBeacon) {
        navigator.sendBeacon('/api/events', new Blob([body], { type: 'application/json' }));
      } else {
        const res = await fetch('/api/events', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body,
          keepalive: true,
        });
        if (!res.ok) console.error('[Analytics] Send failed:', await res.text());
      }
    } catch (err) {
      console.log('[Error] [Analytics] Network error:', err);
    }
  }

  track(event: TrackInput): void {
    if (event.event_name === EVENTS.VIDEO_PLAY_STARTED && this.sessionStarted) {
      this.contentCountEngaged += 1;
    }
    if (
      this.sessionStarted &&
      this.firstActionTimestampMs === null &&
      (event.event_name === EVENTS.VIDEO_PLAY_STARTED || event.event_name === EVENTS.MEANINGFUL_ACTION_CONFIRMED)
    ) {
      this.firstActionTimestampMs = Date.now();
    }

    const properties = this.activeSessionInstanceId
      ? { ...event.properties, session_instance_id: this.activeSessionInstanceId }
      : event.properties;
    this.queue.push({ ...event, properties, timestamp: new Date().toISOString() });
    this.startTimer();
    if (this.queue.length >= this.batchSize || !this.isOnline) this.flush();
  }

  async flush(useBeacon = false): Promise<void> {
    if (this.queue.length === 0) return;
    const batch = this.queue.splice(0);
    this.clearTimer();
    await this.send(batch, useBeacon);
  }

  getSessionId(): string {
    return this.sessionId;
  }

  trackConfirmedAction(actionType: 'like' | 'comment' | 'follow' | 'subscribe' | 'friend_request'): void {
    // A response arriving after session end must not be attributed to another session.
    if (!this.sessionStarted || !this.activeSessionInstanceId) return;
    this.track({
      event_name: EVENTS.MEANINGFUL_ACTION_CONFIRMED,
      user_id: this.authenticatedUserId,
      properties: { action_type: actionType },
    });
  }
}

// ─── Exports ──────────────────────────────────────────────────────────────────

export const eventTracker = EventTracker.getInstance();
export const trackEvent = (event: TrackInput) => eventTracker.track(event);
export const flushEvents = (useBeacon = false) => eventTracker.flush(useBeacon);
export const trackConfirmedAction = (actionType: 'like' | 'comment' | 'follow' | 'subscribe' | 'friend_request') =>
  eventTracker.trackConfirmedAction(actionType);
