import 'server-only';
import { auth } from '@/auth';
import { decode } from 'next-auth/jwt';
import { headers } from 'next/headers';
import { isSessionRevoked, tokenIssuedAt } from '@/lib/moderation/sanctionCache';

export async function getServerUser() {
  // Try cookie-based NextAuth session first (web clients)
  const session = await auth().catch(() => null);
  if (session?.user) {
    // Banned/suspended, or an admin revoked this session: treat as signed out (checklist item 7).
    if (await isSessionRevoked(session.user.id, tokenIssuedAt(session.user))) return [undefined];
    return [session.user];
  }

  // Fall back to Bearer token (API / mobile clients)
  const headersList = await headers();
  const authHeader = headersList.get('authorization');
  if (authHeader?.startsWith('Bearer ')) {
    const token = authHeader.slice(7);
    const salt = process.env.NODE_ENV === 'production' ? '__Secure-authjs.session-token' : 'authjs.session-token';
    // decode() throws on an expired/invalid token; treat that as signed out (401), not a 500.
    const decoded = await decode({ token, secret: process.env.AUTH_SECRET!, salt }).catch(() => null);
    if (decoded?.sub) {
      if (await isSessionRevoked(decoded.sub, tokenIssuedAt(decoded))) return [undefined];
      return [{ id: decoded.sub, ...decoded } as NonNullable<typeof session>['user']];
    }
  }

  return [undefined];
}
