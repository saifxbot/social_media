import { ensureApiSuccess } from '@/lib/client/apiError';

export async function fetchModerationItems(type: string, search: string, signal?: AbortSignal) {
  const searchParams = new URLSearchParams({ type, search });
  const res = await fetch(`/api/admin/moderation?${searchParams}`, { signal });
  await ensureApiSuccess(res, 'Unable to load moderation items.');
  return res.json();
}

export async function performModerationAction(payload: any) {
  const res = await fetch('/api/admin/moderation/action', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  await ensureApiSuccess(res, 'Unable to complete the moderation action.');
  return res.json();
}

export interface UserSanctionPayload {
  userId: string;
  action: 'WARN' | 'SUSPEND' | 'BAN';
  reason: string;
  note?: string;
  suspendedUntil?: string;
  adminRole: string;
}

const sanctionStatus = { WARN: 'WARNED', SUSPEND: 'SUSPENDED', BAN: 'BANNED' } as const;

export async function performUserSanction({
  userId,
  action,
  reason,
  note,
  suspendedUntil,
  adminRole,
}: UserSanctionPayload) {
  const res = await fetch(`/api/admin/users/${userId}/status`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', 'x-admin-role': adminRole },
    body: JSON.stringify({ action, newStatus: sanctionStatus[action], reason, note, suspendedUntil }),
  });
  await ensureApiSuccess(res, 'Unable to update the account status.');
  return res.json();
}

export interface ModerationStats {
  totalReports: number;
  highPriorityReports: number;
  pendingReviewReports: number;
  resolvedTodayReports: number;
  tabCounts?: Record<string, number>;
}

export async function fetchModerationStats(): Promise<ModerationStats> {
  const res = await fetch('/api/admin/moderation/stats');
  await ensureApiSuccess(res, 'Unable to load moderation statistics.');
  return res.json();
}
