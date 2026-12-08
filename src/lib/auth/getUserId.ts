import { NextRequest } from 'next/server';
import { auth } from '@/auth';
import { getToken, decode } from 'next-auth/jwt';
import { isSessionRevoked, tokenIssuedAt } from '@/lib/moderation/sanctionCache';

/** The user id, or null if the session was revoked / the user sanctioned (checklist item 7). */
async function activeUserId(userId: string, token: Parameters<typeof tokenIssuedAt>[0]): Promise<string | null> {
  return (await isSessionRevoked(userId, tokenIssuedAt(token))) ? null : userId;
}

/**
 * Resolves the authenticated user ID from either a session cookie or a
 * Bearer token in the Authorization header. This supports both web (cookie)
 * and mobile (JWT Bearer) clients.
 */
export async function getUserId(request: NextRequest): Promise<string | null> {
  try {
    const session = await auth();
    if (session?.user?.id) return activeUserId(session.user.id, session.user);
  } catch {
    // No valid cookie session
  }

  try {
    const token = await getToken({ req: request, secret: process.env.AUTH_SECRET! });
    const userId = (token?.id as string | undefined) ?? token?.sub;
    if (token) return userId ? activeUserId(userId, token) : null;
  } catch {
    // Token cookie not present or could not be decrypted
  }

  const authHeader = request.headers.get('authorization');
  if (authHeader?.startsWith('Bearer ')) {
    const rawToken = authHeader.substring(7);
    const salt = process.env.NODE_ENV === 'production' ? '__Secure-authjs.session-token' : 'authjs.session-token';
    try {
      const decoded = await decode({ token: rawToken, secret: process.env.AUTH_SECRET!, salt });
      const userId = (decoded?.id as string | undefined) ?? decoded?.sub;
      if (decoded) return userId ? activeUserId(userId, decoded) : null;
    } catch {
      // Bearer token is invalid or signed with a different secret
    }
  }

  return null;
}
