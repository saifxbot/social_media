import { ensureApiSuccess } from '@/lib/client/apiError';
import type { GetUser } from '@/types/definitions';

export async function getFriendSuggestions(userId: string, limit = 30): Promise<GetUser[]> {
  const response = await fetch(`/api/users?suggestions=1&limit=${limit}`);
  await ensureApiSuccess(response, 'Unable to load friend suggestions.');
  const data: GetUser[] = await response.json();
  if (!Array.isArray(data)) throw new Error('Invalid friend suggestions response.');
  return data.filter((candidate) => candidate.id !== userId && candidate.friendStatus === 'NONE');
}

async function responseError(response: Response, fallback: string): Promise<Error> {
  const body = await response.json().catch(() => null);
  return new Error(body?.error || fallback);
}

export async function hideFriendSuggestion(targetUserId: string): Promise<void> {
  const response = await fetch('/api/users/me/hidden-suggestions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ targetUserId }),
  });
  if (!response.ok) throw await responseError(response, 'Failed to hide suggestion.');
}
