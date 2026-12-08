export interface BlockedUserSummary {
  id: string;
  name: string | null;
  username: string | null;
  profilePhoto: string | null;
  coverPhoto?: string | null;
  bio?: string | null;
  gender?: string | null;
  followerCount?: number;
  blockedAt: string;
}

async function responseError(response: Response, fallback: string): Promise<Error> {
  const body = await response.json().catch(() => null);
  return new Error(body?.error || fallback);
}

export async function getBlockedUsers(): Promise<BlockedUserSummary[]> {
  const response = await fetch('/api/users/me/blocks');
  if (!response.ok) throw await responseError(response, 'Failed to load blocked users.');
  const body = await response.json();
  return body.blockedUsers;
}

export async function blockUser(targetUserId: string): Promise<void> {
  const response = await fetch('/api/users/me/blocks', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ targetUserId }),
  });
  if (!response.ok) throw await responseError(response, 'Failed to block user.');
}

export async function unblockUser(targetUserId: string): Promise<void> {
  const response = await fetch(`/api/users/me/blocks/${encodeURIComponent(targetUserId)}`, {
    method: 'DELETE',
  });
  if (!response.ok) throw await responseError(response, 'Failed to unblock user.');
}
