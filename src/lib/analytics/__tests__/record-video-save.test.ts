jest.mock('@/lib/event-producer', () => ({ sendEventImmediate: jest.fn() }));

import { sendEventImmediate } from '@/lib/event-producer';
import { recordVideoSave } from '@/lib/analytics/record-video-save';

const send = sendEventImmediate as jest.MockedFunction<typeof sendEventImmediate>;

describe('recordVideoSave', () => {
  beforeEach(() => send.mockReset());

  it('emits a versioned, user-attributed save event', async () => {
    send.mockResolvedValue(true);
    await recordVideoSave('user-1', 42, 'Mozilla/5.0 (iPhone)');
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0][0]).toMatchObject({
      event_name: 'VideoSaved',
      user_id: 'user-1',
      content_id: '42',
      device_type: 'mobile',
      platform: 'web',
    });
    expect(JSON.parse(send.mock.calls[0][0].properties!)).toEqual({
      object_type: 'video',
      object_id: '42',
      metric_version: 1,
    });
  });

  it('never fails a successful product save when analytics is unavailable', async () => {
    const log = jest.spyOn(console, 'error').mockImplementation(() => {});
    try {
      send.mockRejectedValueOnce(new Error('Kafka unavailable')).mockResolvedValueOnce(false);
      await expect(recordVideoSave('user-1', 42, null)).resolves.toBeUndefined();
      await expect(recordVideoSave('user-1', 42, null)).resolves.toBeUndefined();
    } finally {
      log.mockRestore();
    }
  });
});
