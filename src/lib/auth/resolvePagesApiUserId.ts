import type { NextApiRequest } from 'next';
import { decode } from 'next-auth/jwt';
import { isSessionRevoked, tokenIssuedAt } from '@/lib/moderation/sanctionCache';

const COOKIE_NAMES = [
  '__Secure-authjs.session-token',
  'authjs.session-token',
  '__Secure-next-auth.session-token',
  'next-auth.session-token',
];

function getCookieToken(cookies: Partial<Record<string, string>>, baseName: string): string | undefined {
  if (cookies[baseName]) return cookies[baseName];
  const chunks: string[] = [];
  let i = 0;
  while (cookies[`${baseName}.${i}`]) {
    chunks.push(cookies[`${baseName}.${i}`]!);
    i++;
  }
  return chunks.length > 0 ? chunks.join('') : undefined;
}

export async function resolvePagesApiUserId(request: NextApiRequest): Promise<string | null> {
  const { authorization } = request.headers;
  const bearer = authorization?.startsWith('Bearer ') ? authorization.slice(7) : undefined;
  const tokenCandidates = [
    ...COOKIE_NAMES.flatMap((salt) => {
      const token = getCookieToken(request.cookies, salt);
      return token ? [{ token, salt }] : [];
    }),
    ...(bearer ? COOKIE_NAMES.map((salt) => ({ token: bearer, salt })) : []),
  ];
  const secrets = [process.env.AUTH_SECRET, process.env.NEXTAUTH_SECRET].filter(Boolean) as string[];

  const decodedTokens = await Promise.all(
    tokenCandidates.flatMap(({ token, salt }) =>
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
