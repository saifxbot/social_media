import 'server-only';
import prisma from '@/lib/prisma/prisma';
// import { UserAgent } from 'next/server';

// No real single browsing session realistically lasts longer than this.
// Without a cap, a background tab that keeps sending heartbeats (e.g. the
// user leaves it open for days) extends `duration` indefinitely every time
// trackSession() is called, producing multi-day "sessions" that badly skew
// any average-session-duration metric.
const MAX_SESSION_DURATION_SEC = 4 * 60 * 60; // 4 hours

/**
 * Parse device type from user agent
 */
export function getDeviceType(userAgent: string): string {
  const ua = userAgent.toLowerCase();
  if (/(tablet|ipad|playbook|silk)|(android(?!.*mobi))/i.test(ua)) {
    return 'tablet';
  }
  if (/Mobile|Android|iP(hone|od)|IEMobile|BlackBerry|Kindle|Silk-Accelerated|(hpw|web)OS|Opera M(obi|ini)/.test(ua)) {
    return 'mobile';
  }
  return 'desktop';
}

/**
 * Parse browser from user agent
 */
export function getBrowser(userAgent: string): string {
  const ua = userAgent;
  if (ua.includes('Firefox/')) return 'Firefox';
  if (ua.includes('Edg/')) return 'Edge';
  if (ua.includes('Chrome/')) return 'Chrome';
  if (ua.includes('Safari/')) return 'Safari';
  if (ua.includes('Opera/')) return 'Opera';
  return 'Other';
}

/**
 * Parse OS from user agent
 */
export function getOS(userAgent: string): string {
  const ua = userAgent;
  if (ua.includes('Windows')) return 'Windows';
  if (ua.includes('Mac OS')) return 'macOS';
  if (ua.includes('Linux')) return 'Linux';
  if (ua.includes('Android')) return 'Android';
  if (ua.includes('iOS') || ua.includes('iPhone') || ua.includes('iPad')) return 'iOS';
  return 'Other';
}

/**
 * Create or update a user session
 */
export async function trackSession(params: {
  userId: string;
  sessionId?: string;
  userAgent?: string;
  entryPage?: string;
  referrer?: string;
}) {
  const { userId, sessionId, userAgent, entryPage, referrer } = params;

  // If sessionId provided, try to find and update existing session
  if (sessionId) {
    const existing = await prisma.userSession.findUnique({
      where: { id: sessionId },
    });

    if (existing) {
      // Update page views and set endTime
      const rawDuration = Math.floor((new Date().getTime() - existing.startTime.getTime()) / 1000);
      await prisma.userSession.update({
        where: { id: sessionId },
        data: {
          pageViews: { increment: 1 },
          endTime: new Date(),
          duration: Math.min(rawDuration, MAX_SESSION_DURATION_SEC),
        },
      });
      return sessionId;
    }
  }

  // Create new session
  const deviceType = userAgent ? getDeviceType(userAgent) : undefined;
  const browser = userAgent ? getBrowser(userAgent) : undefined;
  const os = userAgent ? getOS(userAgent) : undefined;

  const session = await prisma.userSession.create({
    data: {
      userId,
      deviceType,
      browser,
      os,
      entryPage,
      referrer,
      pageViews: 1,
    },
  });

  return session.id;
}

/**
 * End a user session
 */
export async function endSession(sessionId: string, exitPage?: string) {
  const session = await prisma.userSession.findUnique({
    where: { id: sessionId },
  });

  if (!session) return;

  const rawDuration = Math.floor((new Date().getTime() - session.startTime.getTime()) / 1000);
  const duration = Math.min(rawDuration, MAX_SESSION_DURATION_SEC);

  await prisma.userSession.update({
    where: { id: sessionId },
    data: {
      endTime: new Date(),
      exitPage,
      duration,
    },
  });
}
