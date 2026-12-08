import bcrypt from 'bcryptjs';
import { prisma } from './prisma';
import { AdminRole, AdminStatus } from '@prisma/client';
import type { AdminUser, AdminUserSession, AdminAuditLog } from '@prisma/client';

// Role permissions configuration
export interface RolePermission {
  role: string;
  permissions: string[];
}

const ROLE_PERMISSIONS: RolePermission[] = [
  {
    role: 'SUPER_ADMIN',
    permissions: [
      'admins.view',
      'admins.create',
      'admins.edit',
      'admins.disable',
      'admins.manage',
      'users.view',
      'users.search',
      'users.suspend',
      'users.ban',
      'users.restore',
      'users.export',
      'users.delete_permanent',
      'content.view',
      'content.remove',
      'content.restore',
      'reports.view',
      'reports.resolve',
      'reports.escalate',
      'sessions.view',
      'sessions.revoke',
      'audit.view',
      'audit.export',
      'settings.view',
      'settings.edit',
      'feature_flags.view',
      'feature_flags.edit',
      'media.view',
      'media.retry',
      'roles.manage',
      'analytics.view',
    ],
  },
  {
    role: 'MODERATOR',
    permissions: [
      'users.view',
      'users.search',
      'users.suspend',
      'users.restore',
      'content.view',
      'content.remove',
      'content.restore',
      'reports.view',
      'reports.resolve',
      'reports.escalate',
      'sessions.view',
      'sessions.revoke',
      'audit.view',
    ],
  },
  {
    role: 'SUPPORT_AGENT',
    permissions: ['users.view', 'users.search', 'sessions.view', 'sessions.revoke', 'reports.view', 'audit.view'],
  },
  {
    role: 'OPERATIONS_ADMIN',
    permissions: [
      'media.view',
      'media.retry',
      'settings.view',
      'settings.edit',
      'feature_flags.view',
      'feature_flags.edit',
      'audit.view',
    ],
  },
  {
    role: 'ANALYST_AUDITOR',
    permissions: ['users.view', 'reports.view', 'audit.view', 'content.view', 'sessions.view', 'sessions.revoke'],
  },
];

// Admin User Operations
export async function getAdminUserByEmail(email: string): Promise<AdminUser | null> {
  return await prisma.adminUser.findUnique({
    where: { email: email.toLowerCase() },
  });
}

export async function getAdminUserById(id: string): Promise<AdminUser | null> {
  return await prisma.adminUser.findUnique({
    where: { id },
  });
}

export async function getAllAdminUsers(): Promise<
  Omit<AdminUser, 'passwordHash' | 'mfaSecret' | 'pendingMfaSecret'>[]
> {
  return await prisma.adminUser.findMany({
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      status: true,
      createdAt: true,
      createdBy: true,
      lastLoginAt: true,
      failedLoginAttempts: true,
      lockedUntil: true,
      mfaEnabled: true,
    },
  });
}

export async function createAdminUser(data: {
  email: string;
  name: string;
  role: AdminRole;
  password: string;
  createdBy: string;
}): Promise<Omit<AdminUser, 'passwordHash' | 'mfaSecret' | 'pendingMfaSecret'>> {
  const normalizedEmail = data.email.toLowerCase();

  const existing = await prisma.adminUser.findUnique({
    where: { email: normalizedEmail },
  });
  if (existing) {
    throw new Error('Email already exists');
  }

  const passwordHash = bcrypt.hashSync(data.password, 12);

  const newUser = await prisma.adminUser.create({
    data: {
      email: normalizedEmail,
      name: data.name,
      role: data.role,
      status: 'active',
      passwordHash,
      createdBy: data.createdBy,
    },
  });

  const { passwordHash: _, mfaSecret: __, pendingMfaSecret: ___, ...userWithoutSecrets } = newUser;
  return userWithoutSecrets;
}

export async function updateAdminUser(
  id: string,
  updates: Partial<Pick<AdminUser, 'role' | 'status' | 'name'>>,
  requestId: string,
): Promise<Omit<AdminUser, 'passwordHash' | 'mfaSecret' | 'pendingMfaSecret'> | null> {
  try {
    const updatedUser = await prisma.adminUser.update({
      where: { id },
      data: updates,
    });

    const { passwordHash: _, mfaSecret: __, pendingMfaSecret: ___, ...userWithoutSecrets } = updatedUser;
    return userWithoutSecrets;
  } catch (error) {
    console.error('Error updating admin user:', error);
    return null;
  }
}

export async function incrementFailedLoginAttempts(email: string): Promise<void> {
  const normalizedEmail = email.toLowerCase();
  const user = await prisma.adminUser.findUnique({
    where: { email: normalizedEmail },
  });

  if (user) {
    const failedAttempts = user.failedLoginAttempts + 1;
    let status = user.status;
    let lockedUntil: Date | null = null;

    if (failedAttempts >= 5) {
      lockedUntil = new Date(Date.now() + 30 * 60 * 1000);
      status = 'locked';
    }

    await prisma.adminUser.update({
      where: { id: user.id },
      data: {
        failedLoginAttempts: failedAttempts,
        status,
        lockedUntil,
      },
    });
  }
}

export async function resetFailedLoginAttempts(email: string): Promise<void> {
  const normalizedEmail = email.toLowerCase();
  const user = await prisma.adminUser.findUnique({
    where: { email: normalizedEmail },
  });

  if (user) {
    await prisma.adminUser.update({
      where: { id: user.id },
      data: {
        failedLoginAttempts: 0,
        lockedUntil: null,
        status: user.status === 'locked' ? 'active' : user.status,
      },
    });
  }
}

export async function updateLastLogin(userId: string): Promise<void> {
  await prisma.adminUser.update({
    where: { id: userId },
    data: {
      lastLoginAt: new Date(),
    },
  });
}

export async function enableMFA(userId: string, secret: string): Promise<void> {
  await prisma.adminUser.update({
    where: { id: userId },
    data: {
      mfaSecret: secret,
      pendingMfaSecret: null,
      mfaEnabled: true,
    },
  });
}

export async function setPendingMFASecret(userId: string, secret: string): Promise<void> {
  await prisma.adminUser.update({
    where: { id: userId },
    data: {
      pendingMfaSecret: secret,
    },
  });
}

export async function clearPendingMFASecret(userId: string): Promise<void> {
  await prisma.adminUser.update({
    where: { id: userId },
    data: {
      pendingMfaSecret: null,
    },
  });
}

export async function disableAdminUser(userId: string): Promise<void> {
  await prisma.$transaction([
    prisma.adminUser.update({
      where: { id: userId },
      data: { status: 'disabled' },
    }),
    prisma.adminUserSession.updateMany({
      where: { adminUserId: userId, revokedAt: null },
      data: {
        revokedAt: new Date(),
        revokedReason: 'Account disabled',
      },
    }),
  ]);
}

export async function enableAdminUser(userId: string): Promise<void> {
  await prisma.adminUser.update({
    where: { id: userId },
    data: {
      status: 'active',
      failedLoginAttempts: 0,
      lockedUntil: null,
    },
  });
}

// Session Operations
export async function createSession(data: {
  adminUserId: string;
  token: string;
  ipAddress: string;
  userAgent: string;
}): Promise<AdminUserSession> {
  const expiresAt = new Date(Date.now() + 8 * 60 * 60 * 1000); // 8 hours absolute max

  return await prisma.adminUserSession.create({
    data: {
      adminUserId: data.adminUserId,
      token: data.token,
      ipAddress: data.ipAddress,
      userAgent: data.userAgent,
      expiresAt,
    },
  });
}

export async function getSessionByToken(token: string): Promise<AdminUserSession | null> {
  return await prisma.adminUserSession.findUnique({
    where: { token },
  });
}

export async function updateSessionLastActive(sessionId: string): Promise<void> {
  await prisma.adminUserSession.update({
    where: { id: sessionId },
    data: {
      lastActiveAt: new Date(),
    },
  });
}

export async function updateSessionToken(sessionId: string, token: string): Promise<void> {
  await prisma.adminUserSession.update({
    where: { id: sessionId },
    data: { token },
  });
}

export async function revokeSession(
  sessionId: string,
  revokedBy: string | null = null,
  reason: string | null = null,
): Promise<boolean> {
  try {
    await prisma.adminUserSession.update({
      where: { id: sessionId },
      data: {
        revokedAt: new Date(),
        revokedBy,
        revokedReason: reason,
      },
    });
    return true;
  } catch (error) {
    return false;
  }
}

export async function revokeAllSessionsExceptCurrent(
  adminUserId: string,
  currentSessionId: string,
  revokedBy: string | null = null,
  reason: string | null = null,
): Promise<number> {
  const result = await prisma.adminUserSession.updateMany({
    where: {
      adminUserId,
      id: { not: currentSessionId },
      revokedAt: null,
    },
    data: {
      revokedAt: new Date(),
      revokedBy,
      revokedReason: reason || 'Revoke all sessions',
    },
  });
  return result.count;
}

export async function revokeAllSessionsForAdmin(
  adminUserId: string,
  revokedBy: string,
  reason: string,
): Promise<number> {
  const result = await prisma.adminUserSession.updateMany({
    where: {
      adminUserId,
      revokedAt: null,
    },
    data: {
      revokedAt: new Date(),
      revokedBy,
      revokedReason: reason,
    },
  });
  return result.count;
}

export async function getSessionsByAdminUserId(adminUserId: string): Promise<AdminUserSession[]> {
  return await prisma.adminUserSession.findMany({
    where: { adminUserId },
  });
}

export async function getAllSessions(): Promise<AdminUserSession[]> {
  return await prisma.adminUserSession.findMany();
}

export async function revokeSessionByToken(token: string): Promise<boolean> {
  try {
    const session = await prisma.adminUserSession.findUnique({
      where: { token },
    });
    if (session && !session.revokedAt) {
      await prisma.adminUserSession.update({
        where: { id: session.id },
        data: {
          revokedAt: new Date(),
          revokedReason: 'Logout',
        },
      });
      return true;
    }
    return false;
  } catch (error) {
    return false;
  }
}

// Audit Log Operations
type AuditLogInput = Omit<AdminAuditLog, 'id' | 'timestamp' | 'previousValue' | 'newValue' | 'reason'> & {
  previousValue?: string | object | null;
  newValue?: string | object | null;
  reason?: string | null;
};

export async function createAuditLog(data: AuditLogInput): Promise<AdminAuditLog> {
  // Convert previousValue and newValue to string if they are objects/arrays
  const previousValue =
    data.previousValue && typeof data.previousValue === 'object'
      ? JSON.stringify(data.previousValue)
      : data.previousValue;

  const newValue = data.newValue && typeof data.newValue === 'object' ? JSON.stringify(data.newValue) : data.newValue;

  return await prisma.adminAuditLog.create({
    data: {
      adminUserId: data.adminUserId,
      adminEmail: data.adminEmail,
      action: data.action,
      targetType: data.targetType,
      targetId: data.targetId,
      previousValue,
      newValue,
      reason: data.reason,
      requestId: data.requestId,
      ipAddress: data.ipAddress,
      sessionId: data.sessionId,
      outcome: data.outcome,
    },
  });
}

export async function getAuditLogs(filters?: {
  action?: string;
  adminUserId?: string;
  fromDate?: string;
  toDate?: string;
  page?: number;
  limit?: number;
}): Promise<{
  data: AdminAuditLog[];
  pagination: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}> {
  const where: any = {};

  if (filters?.action) {
    where.action = { contains: filters.action, mode: 'insensitive' };
  }

  if (filters?.adminUserId) {
    where.adminUserId = filters.adminUserId;
  }

  if (filters?.fromDate || filters?.toDate) {
    where.timestamp = {};
    if (filters.fromDate) {
      where.timestamp.gte = new Date(filters.fromDate);
    }
    if (filters.toDate) {
      where.timestamp.lte = new Date(filters.toDate);
    }
  }

  const page = filters?.page || 1;
  const limit = Math.min(filters?.limit || 25, 100);
  const skip = (page - 1) * limit;

  const [data, total] = await prisma.$transaction([
    prisma.adminAuditLog.findMany({
      where,
      orderBy: { timestamp: 'desc' },
      skip,
      take: limit,
    }),
    prisma.adminAuditLog.count({ where }),
  ]);

  const totalPages = Math.ceil(total / limit);

  return {
    data,
    pagination: {
      total,
      page,
      limit,
      totalPages,
    },
  };
}

// Role Permission Operations
export async function getRolePermissions(role: string): Promise<string[]> {
  const roleConfig = ROLE_PERMISSIONS.find((rp) => rp.role === role);
  return roleConfig?.permissions || [];
}

export async function hasPermission(role: string, permission: string): Promise<boolean> {
  const permissions = await getRolePermissions(role);
  return permissions.includes(permission);
}

export async function getAllRolePermissions(): Promise<RolePermission[]> {
  return ROLE_PERMISSIONS;
}

// Helper function to redact sensitive values from objects before logging
export function redactSensitiveFields(obj: any): string | null {
  if (!obj) return null;

  const sensitiveFields = [
    'password',
    'passwordHash',
    'hash',
    'secret',
    'mfaSecret',
    'token',
    'accessToken',
    'refreshToken',
  ];

  const redacted = { ...obj };

  for (const field of sensitiveFields) {
    if (redacted[field] !== undefined) {
      redacted[field] = '[REDACTED]';
    }
  }

  return JSON.stringify(redacted);
}


