import type { NextAuthConfig } from 'next-auth';
import { NextResponse } from 'next/server';
import type { User } from 'next-auth';

declare module 'next-auth' {
  interface CustomAuthUser extends User {
    username?: string | null;
    moderationStatus?: 'ACTIVE' | 'SUSPENDED' | 'BANNED';
    suspendedUntil?: Date | null;
    mustChangePassword?: boolean;
  }

  interface Session {
    user: {
      id: string;
      email?: string | null;
      username?: string | null;
      name?: string | null;
      moderationStatus?: 'ACTIVE' | 'SUSPENDED' | 'BANNED';
      suspendedUntil?: Date | null;
      createdAt?: string | Date | null;
      mustChangePassword?: boolean;
      /** When the user signed in (ms); see the JWT loginAt in src/auth.ts. */
      loginAt?: number;
    };
  }

  interface JWT {
    email?: string | null;
    username?: string | null;
    name?: string | null;
    moderationStatus?: 'ACTIVE' | 'SUSPENDED' | 'BANNED';
    suspendedUntil?: Date | null;
    mustChangePassword?: boolean;
  }
}

export default {
  // No hardcoded fallback: with one, a missing env var silently signed every session with a
  // key published in this repo, letting anyone forge a login. Auth.js refuses to run without it.
  secret: process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET,
  providers: [],
  pages: {
    signIn: '/login',
  },
  callbacks: {
    authorized({ auth, request: { nextUrl } }) {
      const hostname = nextUrl.hostname || '';
      const { pathname, search } = nextUrl;

      // Allow admin routes and subdomains to pass through to dedicated admin auth gateway
      if (hostname.startsWith('admin.') || pathname.startsWith('/admin') || pathname.startsWith('/api/admin/')) {
        return true;
      }

      const isLoggedIn = !!auth?.user;

      if (isLoggedIn && auth?.user?.mustChangePassword && pathname !== '/change-password') {
        return NextResponse.redirect(new URL('/change-password', nextUrl));
      }

      const isOnAuthPage = pathname.startsWith('/login') || pathname.startsWith('/register');
      const unProtectedPages = [
        '/terms',
        '/privacy-policy',
        '/delete-account',
        '/videos',
        '/forgot-password',
        '/reset-password',
        '/public-create-channel',
      ];
      const isOnUnprotectedPage =
        pathname === '/' || // The root page '/' is also an unprotected page
        unProtectedPages.some((page) => pathname.startsWith(page));
      const isProtectedPage = !isOnUnprotectedPage;

      if (isOnAuthPage) {
        // Redirect to /feed, if logged in and is on an auth page
        if (isLoggedIn) return NextResponse.redirect(new URL('/feed', nextUrl));
      } else if (isProtectedPage) {
        // Redirect to /login, if not logged in but is on a protected page
        if (!isLoggedIn) {
          const from = encodeURIComponent(pathname + search); // The /login page shall then use this `from` param as a `callbackUrl` upon successful sign in
          return NextResponse.redirect(new URL(`/login?from=${from}`, request.url || nextUrl));
        }
      } else if (pathname === '/' && isLoggedIn) {
        // Redirect logged-in users from landing page to feed
        return NextResponse.redirect(new URL('/feed', nextUrl));
      }

      // Don't redirect if on an unprotected page, or if logged in and is on a protected page
      return true;
    },
  },
} satisfies NextAuthConfig;
