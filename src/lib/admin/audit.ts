import prisma from '@/lib/prisma/prisma';

export interface AuditParams {
  adminId: string;
  action: string;
  targetType: string;
  targetId: string;
  reason: string;
  note?: string | null;
  previousState?: any;
  newState?: any;
  ipAddress?: string | null;
  userAgent?: string | null;
  requestId?: string | null;
  outcome?: 'SUCCESS' | 'DENIED' | 'FAILED';
}

function sanitizeState(data: any): string | null {
  if (data === undefined || data === null) return null;
  if (typeof data === 'string') {
    return data;
  }
  try {
    const clone = JSON.parse(JSON.stringify(data));
    const sensitiveKeys = ['password', 'hash', 'token', 'secret', 'mfaSecret', 'access_token', 'refresh_token'];
    
    const sanitizeObj = (obj: any) => {
      if (!obj || typeof obj !== 'object') return;
      for (const key of Object.keys(obj)) {
        if (sensitiveKeys.some((s) => key.toLowerCase().includes(s))) {
          obj[key] = '[REDACTED]';
        } else if (typeof obj[key] === 'object') {
          sanitizeObj(obj[key]);
        }
      }
    };

    sanitizeObj(clone);
    return JSON.stringify(clone);
  } catch (err) {
    return String(data);
  }
}

export async function createAuditEntry(params: AuditParams) {
  try {
    const auditRecord = await prisma.auditLog.create({
      data: {
        adminId: params.adminId,
        action: params.action,
        targetType: params.targetType,
        targetId: params.targetId,
        reason: params.reason,
        note: params.note || null,
        previousState: sanitizeState(params.previousState),
        newState: sanitizeState(params.newState),
        ipAddress: params.ipAddress || null,
        userAgent: params.userAgent || null,
        requestId: params.requestId || null,
        outcome: params.outcome || 'SUCCESS',
      },
    });
    return auditRecord;
  } catch (error) {
    console.error('Failed to create append-only audit record:', error);
    throw error;
  }
}
