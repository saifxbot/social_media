import { decode } from 'next-auth/jwt';
import { isSessionRevoked, tokenIssuedAt } from '@/lib/moderation/sanctionCache';

const SESSION_COOKIE_NAMES = [
  '__Secure-authjs.session-token',
  'authjs.session-token',
  '__Secure-next-auth.session-token',
  'next-auth.session-token',
];

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  if (!cookieHeader) return {};
  return Object.fromEntries(
    cookieHeader.split(';').flatMap((part) => {
      const separator = part.indexOf('=');
      if (separator < 0) return [];
      const name = part.slice(0, separator).trim();
      const value = part.slice(separator + 1).trim();
      let decoded = value;
      try {
        decoded = decodeURIComponent(value);
      } catch {
        decoded = value;
      }
      return [[name, decoded]];
    }),
  );
}

function getCookieToken(cookies: Record<string, string>, baseName: string): string | undefined {
  if (cookies[baseName]) return cookies[baseName];
  // NextAuth v5 splits large cookies into chunks (.0, .1, etc.)
  const chunks: string[] = [];
  let i = 0;
  while (cookies[`${baseName}.${i}`]) {
    chunks.push(cookies[`${baseName}.${i}`]);
    i++;
  }
  return chunks.length > 0 ? chunks.join('') : undefined;
}

export async function resolveSocketUserId({
  cookieHeader,
  authorization,
  authToken,
}: {
  cookieHeader?: string;
  authorization?: string;
  authToken?: string;
}): Promise<string | null> {
  const cookies = parseCookies(cookieHeader);
  const cookieTokens = SESSION_COOKIE_NAMES.flatMap((cookieName) => {
    const token = getCookieToken(cookies, cookieName);
    return token ? [{ token, salt: cookieName }] : [];
  });
  const bearer = authorization?.startsWith('Bearer ') ? authorization.slice(7) : authToken;
  const bearerTokens = bearer ? SESSION_COOKIE_NAMES.map((salt) => ({ token: bearer, salt })) : [];
  const secrets = [process.env.AUTH_SECRET, process.env.NEXTAUTH_SECRET].filter(Boolean) as string[];

  const decodedTokens = await Promise.all(
    [...cookieTokens, ...bearerTokens].flatMap(({ token, salt }) =>
      secrets.map(async (secret) => {
        try {
          const decoded = await decode({ token, salt, secret });
          const userId = (decoded?.id as string | undefined) ?? decoded?.sub ?? null;
          // A revoked session or sanctioned user counts as signed out (checklist item 7).
          if (userId && (await isSessionRevoked(userId, tokenIssuedAt(decoded)))) return null;
          return userId;
        } catch {
          return null;
        }
      }),
    ),
  );

  return decodedTokens.find((userId): userId is string => Boolean(userId)) ?? null;
}
