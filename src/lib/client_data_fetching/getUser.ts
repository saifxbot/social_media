import { GetUser } from '@/types/definitions';
import { ensureApiSuccess } from '@/lib/client/apiError';

export async function getUser(userId?: string) {
  const res = await fetch(`/api/users/${userId}`);

  await ensureApiSuccess(res, "Unable to load the user's data.");
  return (await res.json()) as GetUser;
}
