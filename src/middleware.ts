import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { getToken } from 'next-auth/jwt';
import { isSessionRevoked, tokenIssuedAt } from '@/lib/moderation/sanctionCache';
import { verifyToken } from './lib/auth-edge'; // Admin JWT verification (edge compatible)
import { LOCALE_COOKIE } from './i18n/config';
import { resolveLocale } from './i18n/locale';

const SESSION_COOKIE_NAMES = [
  'authjs.session-token',
  '__Secure-authjs.session-token',
  'next-auth.session-token',
  '__Secure-next-auth.session-token',
];

/** Expires the session cookie(s), including Auth.js's chunked `.0`, `.1`, ... parts. */
function clearSessionCookies(request: NextRequest, response: NextResponse) {
  for (const { name } of request.cookies.getAll()) {
    if (!SESSION_COOKIE_NAMES.some((base) => name === base || name.startsWith(`${base}.`))) continue;
    // Browsers ignore a Set-Cookie for a __Secure- name unless it's marked Secure.
    response.cookies.set({ name, value: '', path: '/', expires: new Date(0), secure: name.startsWith('__Secure-') });
  }
  return response;
}

function withLocaleCookie(request: NextRequest, response: NextResponse) {
  const existing = request.cookies.get(LOCALE_COOKIE)?.value;
  const locale = resolveLocale(existing, request.headers.get('accept-language'));

  if (existing !== locale) {
    response.cookies.set(LOCALE_COOKIE, locale, {
      path: '/',
      maxAge: 60 * 60 * 24 * 365,
      sameSite: 'lax',
    });
  }

  return response;
}

// --- Admin CSP nonce helpers (applied to admin subdomain only) ---

function getBunnyCdnOrigin(): string {
  const cdnBase = process.env.BUNNY_CDN_BASE || 'https://amanah-cdn.b-cdn.net';
  try {
    return new URL(cdnBase).origin;
  } catch {
    return 'https://amanah-cdn.b-cdn.net';
  }
}

function buildAdminCsp(nonce: string) {
  const isDev = process.env.NODE_ENV === 'development';
  const bunnyCdnOrigin = getBunnyCdnOrigin();
  return [
    `default-src 'self'`,
    // Next.js needs the nonce to allow its own RSC/hydration inline scripts.
    // 'strict-dynamic' lets those nonce'd scripts load Next's other chunks.
    isDev
      ? `script-src 'self' 'nonce-${nonce}' 'unsafe-eval' 'strict-dynamic'`
      : `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'`,
    `style-src 'self' 'unsafe-inline'`,
    // Business page logos/covers and channel avatars are served from Bunny CDN
    `img-src 'self' data: blob: ${bunnyCdnOrigin} https://*.b-cdn.net`,
    isDev ? `connect-src 'self' ws: wss:` : `connect-src 'self'`,
    `base-uri 'self'`,
    `form-action 'self'`,
    `frame-ancestors 'none'`,
  ].join('; ');
}

function applyAdminSecurityHeaders(response: NextResponse, nonce: string) {
  response.headers.set('Content-Security-Policy', buildAdminCsp(nonce));
  response.headers.set('X-Robots-Tag', 'noindex, nofollow');
  return response;
}

export async function middleware(request: NextRequest) {
  const url = request.nextUrl.clone();
  const hostname = request.headers.get('host') || '';
  const { pathname, search } = request.nextUrl;

  // Pass current pathname to layouts via header
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-pathname', pathname);

  // 1. Detect admin domain (e.g. admin.amanah.com, admin.localhost:3002,
  // or hyphenated hosts like admin-amanahdev.islamicapps.ai where a "." subdomain isn't used)
  const ADMIN_HOSTS = new Set(['admin-amanahdev.islamicapps.ai']);
  const hostnameWithoutPort = hostname.split(':')[0];
  const isAdminSubdomain = hostname.startsWith('admin.') || ADMIN_HOSTS.has(hostnameWithoutPort);

  if (isAdminSubdomain) {
    // Fresh nonce per request for CSP
    const nonce = crypto.randomUUID().replace(/-/g, '');
    // Make the nonce available to Server Components (e.g. to stamp your own <script> tags)
    requestHeaders.set('x-nonce', nonce);

    // Step 1: Normalize the target path internally
    let targetPath = '';
    if (pathname === '/' || pathname === '') {
      targetPath = '/admin';
    } else if (pathname.startsWith('/dashboard')) {
      // Bare /dashboard/* → /admin/dashboard/* then next.config redirects to SPA views
      // (except mfa-setup which stays a real page under /admin/dashboard/mfa-setup).
      targetPath = `/admin${pathname}`;
    } else if (pathname === '/login') {
      targetPath = '/admin/login';
    } else if (pathname.startsWith('/api/auth/')) {
      targetPath = pathname.replace('/api/auth/', '/api/admin/auth/');
    } else {
      targetPath = pathname.startsWith('/admin') ? pathname : `/admin${pathname}`;
    }

    // Step 2: Auth checks on the target path (SPA + leftover MFA setup)
    const isLoginPath = targetPath === '/admin/login';
    const isProtectedAdminPath =
      (targetPath === '/admin' || targetPath.startsWith('/admin/')) &&
      !isLoginPath &&
      !targetPath.startsWith('/admin/login');
    const sessionToken =
      request.cookies.get('amanah_admin_session')?.value ||
      request.cookies.get('admin_session')?.value;

    if (isProtectedAdminPath && !sessionToken) {
      const loginUrl = new URL('/login', request.url); // Will rewrite to /admin/login
      return applyAdminSecurityHeaders(NextResponse.redirect(loginUrl), nonce);
    }

    if (isLoginPath && sessionToken) {
      try {
        const payload = await verifyToken(sessionToken);
        if (payload) {
          const dashboardUrl = new URL('/admin', request.url);
          return applyAdminSecurityHeaders(NextResponse.redirect(dashboardUrl), nonce);
        }
      } catch (e) {
        // Invalid session cookie, continue to login page
      }
    }

    // Step 3: Rewrite only if target path is different from pathname and not an API call
    if (pathname !== targetPath && !pathname.startsWith('/api')) {
      url.pathname = targetPath;
      const response = NextResponse.rewrite(url, {
        request: { headers: requestHeaders },
      });
      return applyAdminSecurityHeaders(response, nonce);
    }

    // Default: pass through with security headers
    const response = NextResponse.next({
      request: { headers: requestHeaders },
    });
    return applyAdminSecurityHeaders(response, nonce);
  } else {
    // 2. Handle Social App middleware logic using pure cookie presence (Edge compatible)
    const isApiRoute = pathname.startsWith('/api/');
    if (isApiRoute) {
      return NextResponse.next();
    }

    const sessionToken =
      request.cookies.get('authjs.session-token')?.value ||
      request.cookies.get('__Secure-authjs.session-token')?.value ||
      request.cookies.get('next-auth.session-token')?.value ||
      request.cookies.get('__Secure-next-auth.session-token')?.value;

    const isLoggedIn = !!sessionToken;

    const isOnAuthPage = pathname.startsWith('/login') || pathname.startsWith('/register');

    // Immediate session revocation (checklist item 7): a banned/suspended user, or a session
    // an admin revoked, is signed out on the next page load instead of when the JWT expires.
    // Fails open on a decode/Redis error; API routes run the same check in the auth helpers.
    if (isLoggedIn) {
      try {
        // On HTTPS Auth.js names the cookie __Secure-…, and getToken only reads (and uses
        // as the decode salt) that name when told secureCookie.
        const secureCookie = request.cookies.has('__Secure-authjs.session-token');
        const token = await getToken({ req: request, secret: process.env.AUTH_SECRET!, secureCookie });
        const userId = (token?.id as string | undefined) ?? token?.sub;
        if (userId && (await isSessionRevoked(userId, tokenIssuedAt(token)))) {
          // Already on login/register: drop the cookie and show the page (no /login loop).
          if (isOnAuthPage) {
            return clearSessionCookies(
              request,
              withLocaleCookie(request, NextResponse.next({ request: { headers: requestHeaders } })),
            );
          }
          const from = encodeURIComponent(pathname + search);
          return clearSessionCookies(
            request,
            withLocaleCookie(request, NextResponse.redirect(new URL(`/login?from=${from}&revoked=1`, request.url))),
          );
        }
      } catch {
        // Fail open: treat the session as valid.
      }
    }
    const unProtectedPages = [
      '/terms',
      '/privacy-policy',
      '/delete-account',
      '/contact',
      '/videos',
      '/forgot-password',
      '/reset-password',
      '/public-create-channel',
      '/ui-components',
      '/ads-manager/invite',
      '/register-creator',
    ];
    const isOnUnprotectedPage = pathname === '/' || unProtectedPages.some((page) => pathname.startsWith(page));
    const isProtectedPage = !isOnUnprotectedPage;

    if (isOnAuthPage) {
      if (isLoggedIn) {
        return withLocaleCookie(request, NextResponse.redirect(new URL('/feed', request.url)));
      }
    } else if (isProtectedPage) {
      if (!isLoggedIn) {
        const from = encodeURIComponent(pathname + search);
        return withLocaleCookie(request, NextResponse.redirect(new URL(`/login?from=${from}`, request.url)));
      }
    } else if (pathname === '/' && isLoggedIn) {
      return withLocaleCookie(request, NextResponse.redirect(new URL('/feed', request.url)));
    }

    return withLocaleCookie(
      request,
      NextResponse.next({
        request: {
          headers: requestHeaders,
        },
      }),
    );
  }

  return NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  });
}

export const config = {
  // Node.js runtime (not Edge) so the session-revocation check can reach Redis via ioredis;
  // the app is self-hosted (PM2/Docker), not deployed to a distributed edge network.
  runtime: 'nodejs',
  matcher: [
    '/((?!api|admin|socket\\.io|_next/webpack-hmr|_next/static|_next/image|favicon.ico|public|uploads|images|.png|.jpg|.jpeg).*)',
  ],
};
