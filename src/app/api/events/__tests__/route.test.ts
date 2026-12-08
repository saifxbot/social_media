import { NextRequest } from 'next/server';

jest.mock('@/lib/event-producer', () => ({
  sendEvent: jest.fn().mockResolvedValue(true),
  isProducerHealthy: jest.fn().mockResolvedValue(true),
}));
jest.mock('@/lib/rate-limit/withRateLimit', () => ({
  withRateLimit: (handler: (request: NextRequest) => Promise<Response>) => (request: NextRequest) => {
    if (request.headers.get('x-test-rate-limit') === '1') return new Response(null, { status: 429 });
    if (request.headers.get('x-test-error') === '1') throw new Error('rate limiter down');
    return handler(request);
  },
}));
jest.mock('@/lib/analytics/event-api-attempt', () => ({
  beginEventApiAttempt: jest.fn().mockResolvedValue(1n),
  completeEventApiAttempt: jest.fn().mockResolvedValue(undefined),
}));

const { POST } = require('../route') as typeof import('../route');
const { sendEvent } = require('@/lib/event-producer') as typeof import('@/lib/event-producer');
const { beginEventApiAttempt, completeEventApiAttempt } =
  require('@/lib/analytics/event-api-attempt') as typeof import('@/lib/analytics/event-api-attempt');

const send = sendEvent as jest.Mock;
const begin = beginEventApiAttempt as jest.Mock;
const complete = completeEventApiAttempt as jest.Mock;

describe('analytics event ingestion', () => {
  beforeEach(() => {
    send.mockClear();
    begin.mockReset().mockResolvedValue(1n);
    complete.mockReset().mockResolvedValue(undefined);
  });

  it('preserves event occurrence time and anonymous identity', async () => {
    const event = {
      event_id: 'f241d2b8-a421-4769-a919-2714571c967f',
      event_name: 'PageViewed',
      user_id: null,
      anonymous_id: 'd884c4e2-3974-4dd7-b574-2856b5ac6517',
      session_id: 'session-1',
      device_type: 'desktop',
      platform: 'web',
      timestamp: '2026-10-20T10:00:00.000Z',
      properties: '{}',
    };
    const request = new NextRequest('http://localhost/api/events', {
      method: 'POST',
      body: JSON.stringify(event),
      headers: { 'content-type': 'application/json' },
    });

    const response = await POST(request, {} as Parameters<typeof POST>[1]);
    expect(response.status).toBe(200);
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({
        timestamp: event.timestamp,
        anonymous_id: event.anonymous_id,
      }),
    );
    expect(begin).toHaveBeenCalledTimes(1);
    expect(complete).toHaveBeenCalledWith(1n, 200);
  });

  it('counts one batch POST even when it contains multiple events', async () => {
    const event = {
      event_id: 'f241d2b8-a421-4769-a919-2714571c967f',
      event_name: 'PageViewed',
      user_id: null,
      anonymous_id: 'd884c4e2-3974-4dd7-b574-2856b5ac6517',
      session_id: 'session-1',
      device_type: 'desktop',
      platform: 'web',
      timestamp: '2026-10-20T10:00:00.000Z',
      properties: '{}',
    };
    const request = new NextRequest('http://localhost/api/events', {
      method: 'POST',
      body: JSON.stringify({ events: [event, { ...event, event_id: 'ac69ef69-cd2b-4149-b479-2b3115f60a8a' }] }),
    });
    const response = await POST(request, {});
    expect(response.status).toBe(200);
    expect(send).toHaveBeenCalledTimes(2);
    expect(begin).toHaveBeenCalledTimes(1);
    expect(complete).toHaveBeenCalledTimes(1);
  });

  it('counts malformed JSON as a rejected request', async () => {
    const request = new NextRequest('http://localhost/api/events', { method: 'POST', body: '{bad' });
    const response = await POST(request, {});
    expect(response.status).toBe(400);
    expect(complete).toHaveBeenCalledWith(1n, 400);
    expect(send).not.toHaveBeenCalled();
  });

  it('treats a valid JSON null payload as a 400 rather than an unhandled 500', async () => {
    const request = new NextRequest('http://localhost/api/events', { method: 'POST', body: 'null' });
    expect((await POST(request, {})).status).toBe(400);
    expect(complete).toHaveBeenCalledWith(1n, 400);
  });

  it('counts a rate-limited POST in the denominator', async () => {
    const request = new NextRequest('http://localhost/api/events', {
      method: 'POST',
      headers: { 'x-test-rate-limit': '1' },
    });
    expect((await POST(request, {})).status).toBe(429);
    expect(complete).toHaveBeenCalledWith(1n, 429);
    expect(send).not.toHaveBeenCalled();
  });

  it('records an unexpected rate-limit failure as a 500 response', async () => {
    const errorLog = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      const request = new NextRequest('http://localhost/api/events', {
        method: 'POST',
        headers: { 'x-test-error': '1' },
      });
      expect((await POST(request, {})).status).toBe(500);
      expect(complete).toHaveBeenCalledWith(1n, 500);
    } finally {
      errorLog.mockRestore();
    }
  });

  it('does not accept an event when its received attempt cannot be recorded', async () => {
    const errorLog = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    begin.mockRejectedValueOnce(new Error('database unavailable'));
    try {
      const request = new NextRequest('http://localhost/api/events', { method: 'POST', body: '{}' });
      expect((await POST(request, {})).status).toBe(503);
      expect(complete).not.toHaveBeenCalled();
      expect(send).not.toHaveBeenCalled();
    } finally {
      errorLog.mockRestore();
    }
  });

  it('keeps the API response when completion fails, leaving an auditable unsettled row', async () => {
    const errorLog = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    complete.mockRejectedValueOnce(new Error('database unavailable'));
    try {
      const request = new NextRequest('http://localhost/api/events', { method: 'POST', body: '{}' });
      expect((await POST(request, {})).status).toBe(400);
      expect(complete).toHaveBeenCalledWith(1n, 400);
    } finally {
      errorLog.mockRestore();
    }
  });
});
