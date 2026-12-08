import { AdminRole } from '@prisma/client';

export type PermissionAction =
  | 'users.view'
  | 'users.suspend'
  | 'users.ban'
  | 'users.restore'
  | 'users.revoke_sessions'
  | 'users.delete_permanent'
  | 'users.tag'
  | 'content.view'
  | 'content.remove'
  | 'content.restore'
  | 'content.bulk'
  | 'reports.view'
  | 'reports.resolve'
  | 'appeals.view'
  | 'appeals.resolve'
  | 'settings.view'
  | 'settings.manage'
  | 'feature_flags.manage'
  | 'media.view'
  | 'media.retry'
  | 'admins.manage'
  | 'audit.view'
  | 'audit.export'
  | 'analytics.view';

const ROLE_PERMISSIONS: Record<AdminRole, PermissionAction[]> = {
  SUPER_ADMIN: [
    'users.view',
    'users.suspend',
    'users.ban',
    'users.restore',
    'users.revoke_sessions',
    'users.delete_permanent',
    'users.tag',
    'content.view',
    'content.remove',
    'content.restore',
    'content.bulk',
    'reports.view',
    'reports.resolve',
    'appeals.view',
    'appeals.resolve',
    'settings.view',
    'settings.manage',
    'feature_flags.manage',
    'media.view',
    'media.retry',
    'admins.manage',
    'audit.view',
    'audit.export',
    'analytics.view',
  ],
  MODERATOR: [
    'users.view',
    'users.suspend',
    'users.restore',
    'users.tag',
    'content.view',
    'content.remove',
    'content.restore',
    'reports.view',
    'reports.resolve',
    'appeals.view',
    'appeals.resolve',
    'audit.view',
    'analytics.view',
  ],
  SUPPORT_AGENT: [
    'users.view',
    'users.revoke_sessions',
    'content.view',
    'reports.view',
    'analytics.view',
  ],
  OPERATIONS_ADMIN: [
    'media.view',
    'media.retry',
    'settings.view',
    'settings.manage',
    'feature_flags.manage',
    'analytics.view',
  ],
  ANALYST_AUDITOR: [
    'users.view',
    'content.view',
    'reports.view',
    'appeals.view',
    'audit.view',
    'audit.export',
    'analytics.view',
  ],
};

export function hasPermission(role: AdminRole | null | undefined, action: PermissionAction): boolean {
  if (!role) return false;
  const permissions = ROLE_PERMISSIONS[role];
  if (!permissions) return false;
  return permissions.includes(action);
}

/** SPA sidebar view → required permission (same vocabulary as API gates). */
export const ADMIN_VIEW_PERMISSION: Record<string, PermissionAction> = {
  dashboard: 'analytics.view',
  users: 'users.view',
  content: 'content.view',
  moderation: 'reports.view',
  review: 'reports.view',
  appeals: 'appeals.view',
  media: 'media.view',
  'channel-reviews': 'content.view',
  'business-pages': 'content.view',
  'ads-reviews': 'content.view',
  'ads-advertisers': 'content.view',
  administrators: 'admins.manage',
  sessions: 'admins.manage',
  settings: 'settings.view',
  audit: 'audit.view',
};

export function canAccessAdminView(role: AdminRole | null | undefined, view: string): boolean {
  const action = ADMIN_VIEW_PERMISSION[view];
  if (!action) return false;
  return hasPermission(role, action);
}

export function maskEmail(email: string | null | undefined): string | null {
  if (!email) return null;
  const parts = email.split('@');
  if (parts.length !== 2) return '***@***';
  const [local, domain] = parts;
  const maskedLocal = local.length > 2 ? `${local[0]}***${local[local.length - 1]}` : '***';
  return `${maskedLocal}@${domain}`;
}

export function maskPhone(phone: string | null | undefined): string | null {
  if (!phone) return null;
  if (phone.length <= 4) return '****';
  return `${phone.slice(0, 3)}****${phone.slice(-2)}`;
}

export function maskIp(ip: string | null | undefined): string | null {
  if (!ip) return null;
  const parts = ip.split('.');
  if (parts.length === 4) {
    return `${parts[0]}.${parts[1]}.*.*`;
  }
  return '***.***.***';
}

export function sanitizeUserRecord<T extends { email?: string | null; phoneNumber?: string | null }>(
  userRecord: T,
  role?: AdminRole | null
): T {
  if (role === 'ANALYST_AUDITOR' || role === 'SUPPORT_AGENT') {
    return {
      ...userRecord,
      email: maskEmail(userRecord.email),
      phoneNumber: maskPhone(userRecord.phoneNumber),
    };
  }
  return userRecord;
}
