type Listener = () => void;

describe('uncaught client exception tracking', () => {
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
    jest.spyOn(tracker, 'flush').mockResolvedValue(undefined);
    tracker.initSessionLifecycle();
  });

  afterEach(() => {
    tracker.destroy();
    jest.clearAllTimers();
    jest.useRealTimers();
  });

  it('records one crash per active session without sending error text or stack', () => {
    const queue = () =>
      (tracker as unknown as { queue: Array<{ event_name: string; properties: Record<string, unknown> }> }).queue;
    listeners.error();
    expect(queue()).toHaveLength(0);
    listeners.pointerdown();
    const instanceId = queue()[0].properties.session_instance_id;
    listeners.error();
    listeners.unhandledrejection();
    const crashes = queue().filter((event) => event.event_name === 'SessionCrashRecorded');
    expect(crashes).toHaveLength(1);
    expect(crashes[0].properties).toEqual({
      metric_version: 1,
      error_kind: 'uncaught_error',
      session_instance_id: instanceId,
    });
    expect(tracker.flush).toHaveBeenCalled();
  });

  it('resets crash deduplication for the next session', () => {
    const queue = () => (tracker as unknown as { queue: Array<{ event_name: string }> }).queue;
    listeners.pointerdown();
    listeners.unhandledrejection();
    (tracker as unknown as { stopSession: (reason: 'navigation_away') => void }).stopSession('navigation_away');
    listeners.pointerdown();
    listeners.error();
    expect(queue().filter((event) => event.event_name === 'SessionCrashRecorded')).toHaveLength(2);
  });
});
