type Listener = () => void;

describe('session-instance action tracking', () => {
  const listeners: Record<string, Listener> = {};
  let tracker: typeof import('@/lib/event-tracker').eventTracker;

  beforeEach(() => {
    jest.resetModules();
    jest.useFakeTimers();
    for (const key of Object.keys(listeners)) delete listeners[key];
    const storage = () => {
      const values = new Map<string, string>();
      return {
        getItem: (key: string) => values.get(key) ?? null,
        setItem: (key: string, value: string) => values.set(key, value),
      };
    };
    Object.assign(global, {
      window: {
        innerWidth: 1200,
        addEventListener: (name: string, listener: Listener) => {
          listeners[name] = listener;
        },
        removeEventListener: jest.fn(),
        setInterval,
        setTimeout,
      },
      document: {
        visibilityState: 'visible',
        addEventListener: (name: string, listener: Listener) => {
          listeners[name] = listener;
        },
        removeEventListener: jest.fn(),
      },
      sessionStorage: storage(),
      localStorage: storage(),
    });
    tracker = require('@/lib/event-tracker').eventTracker;
    tracker.initSessionLifecycle();
  });

  afterEach(() => {
    tracker.destroy();
    jest.clearAllTimers();
    jest.useRealTimers();
  });

  it('tags a confirmed action with its own started session, not the tab-wide session ID', () => {
    const queue = () =>
      (tracker as unknown as { queue: Array<{ event_name: string; properties: Record<string, string> }> }).queue;
    tracker.trackConfirmedAction('like');
    expect(queue()).toHaveLength(0);

    listeners.pointerdown();
    const firstId = queue()[0].properties.session_instance_id;
    expect(firstId).toBeTruthy();
    tracker.trackConfirmedAction('comment');
    expect(queue().at(-1)).toMatchObject({
      event_name: 'MeaningfulActionConfirmed',
      properties: { action_type: 'comment', session_instance_id: firstId },
    });

    (tracker as unknown as { stopSession: (reason: 'navigation_away') => void }).stopSession('navigation_away');
    expect(queue().at(-1)).toMatchObject({ event_name: 'SessionEnded', properties: { session_instance_id: firstId } });
    tracker.trackConfirmedAction('like');
    listeners.pointerdown();
    const secondStart = [...queue()].reverse().find((event) => event.event_name === 'SessionStarted');
    expect(secondStart?.properties.session_instance_id).toBeTruthy();
    expect(secondStart?.properties.session_instance_id).not.toBe(firstId);
  });

  it('attributes confirmed actions to the current signed-in user and clears stale identity', () => {
    const queue = () => (tracker as unknown as { queue: Array<{ event_name: string; user_id?: string | null }> }).queue;
    listeners.pointerdown();
    tracker.setAuthenticatedUserId('user-one');
    tracker.trackConfirmedAction('like');
    expect(queue().at(-1)).toMatchObject({ event_name: 'MeaningfulActionConfirmed', user_id: 'user-one' });

    tracker.setAuthenticatedUserId(null);
    tracker.trackConfirmedAction('comment');
    expect(queue().at(-1)).toMatchObject({ event_name: 'MeaningfulActionConfirmed', user_id: null });

    tracker.setAuthenticatedUserId('user-two');
    tracker.trackConfirmedAction('follow');
    expect(queue().at(-1)).toMatchObject({ event_name: 'MeaningfulActionConfirmed', user_id: 'user-two' });
  });

  it('measures the first confirmed action even when playback follows later', () => {
    const queue = () =>
      (tracker as unknown as { queue: Array<{ event_name: string; properties: Record<string, unknown> }> }).queue;
    jest.setSystemTime(new Date('2026-11-13T10:00:00.000Z'));
    listeners.pointerdown();
    jest.setSystemTime(new Date('2026-11-13T10:00:02.500Z'));
    tracker.trackConfirmedAction('like');
    jest.setSystemTime(new Date('2026-11-13T10:00:04.500Z'));
    tracker.track({ event_name: 'VideoPlayStarted' });
    (tracker as unknown as { stopSession: (reason: 'navigation_away') => void }).stopSession('navigation_away');
    expect(queue().at(-1)).toMatchObject({
      event_name: 'SessionEnded',
      properties: { time_to_first_action_sec: 2, ttfma_metric_version: 2 },
    });
  });

  it('retains a zero-second first action and leaves sessions without actions unmeasured', () => {
    const queue = () =>
      (tracker as unknown as { queue: Array<{ event_name: string; properties: Record<string, unknown> }> }).queue;
    jest.setSystemTime(new Date('2026-11-13T10:00:00.000Z'));
    listeners.pointerdown();
    tracker.trackConfirmedAction('comment');
    (tracker as unknown as { stopSession: (reason: 'navigation_away') => void }).stopSession('navigation_away');
    expect(queue().at(-1)).toMatchObject({
      event_name: 'SessionEnded',
      properties: { time_to_first_action_sec: 0 },
    });
    jest.setSystemTime(new Date('2026-11-13T10:01:00.000Z'));
    listeners.pointerdown();
    (tracker as unknown as { stopSession: (reason: 'navigation_away') => void }).stopSession('navigation_away');
    expect(queue().at(-1)).toMatchObject({
      event_name: 'SessionEnded',
      properties: { time_to_first_action_sec: null },
    });
  });
});
