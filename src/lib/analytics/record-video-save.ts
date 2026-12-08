import { randomUUID } from 'crypto';
import { DEVICE_TYPE, EVENTS, PLATFORM } from '@/lib/analytics-events';
import { sendEventImmediate } from '@/lib/event-producer';

/** A persisted Watch Later insertion is a save; duplicate POSTs never reach this function. */
export async function recordVideoSave(userId: string, videoId: number, userAgent: string | null): Promise<void> {
  try {
    const deviceType = /ipad|tablet/i.test(userAgent ?? '')
      ? DEVICE_TYPE.TABLET
      : /mobile|iphone|android/i.test(userAgent ?? '')
      ? DEVICE_TYPE.MOBILE
      : DEVICE_TYPE.DESKTOP;

    const accepted = await sendEventImmediate({
      event_id: randomUUID(),
      event_name: EVENTS.VIDEO_SAVED,
      user_id: userId,
      session_id: `server-${userId}`,
      device_type: deviceType,
      platform: PLATFORM.WEB,
      content_id: String(videoId),
      timestamp: new Date().toISOString(),
      properties: JSON.stringify({ object_type: 'video', object_id: String(videoId), metric_version: 1 }),
    });
    if (!accepted) console.error('[video-save] Analytics event was not accepted');
  } catch (error) {
    // Analytics must not turn a successful save into an API failure.
    console.error('[video-save] Analytics event unavailable:', error);
  }
}
