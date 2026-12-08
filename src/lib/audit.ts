import prisma from '@/lib/prisma/prisma';
import { createAuditLog } from './admin-db';

export { createAuditLog };

export function generateRequestId(): string {
  return crypto.randomUUID();
}

export function extractIPAddress(headers: Headers): string {
  const forwarded = headers.get('x-forwarded-for');
  if (forwarded) {
    return forwarded.split(',')[0]?.trim() || 'unknown';
  }
  return headers.get('x-real-ip') || headers.get('cf-connecting-ip') || 'unknown';
}

export interface AuditLogInput {
  adminId: string;
  action: string;
  targetType: string;
  targetId: string;
  reason: string;
  note?: string | null;
  previousState?: Record<string, any> | null;
  newState?: Record<string, any> | null;
  ipAddress?: string | null;
  userAgent?: string | null;
  requestId?: string | null;
  outcome?: 'SUCCESS' | 'FAILURE';
}

/**
 * Mask sensitive credentials/secrets before storing state in audit log
 */
function sanitizeState(state: Record<string, any> | null | undefined): string | null {
  if (!state) return null;
  const clone = { ...state };
  const sensitiveKeys = ['password', 'passwordHash', 'secret', 'mfaSecret', 'token', 'accessToken', 'refreshToken'];

  for (const key of Object.keys(clone)) {
    if (sensitiveKeys.some((s) => key.toLowerCase().includes(s.toLowerCase()))) {
      clone[key] = '[REDACTED]';
    }
  }
  return JSON.stringify(clone);
}

export async function logAuditEvent(input: AuditLogInput) {
  try {
    return await prisma.auditLog.create({
      data: {
        adminId: input.adminId,
        action: input.action,
        targetType: input.targetType,
        targetId: input.targetId,
        reason: input.reason,
        note: input.note || null,
        previousState: sanitizeState(input.previousState),
        newState: sanitizeState(input.newState),
        ipAddress: input.ipAddress || null,
        userAgent: input.userAgent || null,
        requestId: input.requestId || null,
        outcome: input.outcome || 'SUCCESS',
      },
    });
  } catch (err) {
    console.error('Failed to write audit log entry:', err);
    // Audit logging failure should not crash the request, but must be logged
    return null;
  }
}
