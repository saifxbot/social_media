import NextAuth from 'next-auth';
import Credentials from 'next-auth/providers/credentials';
import Google from 'next-auth/providers/google';
import Apple from 'next-auth/providers/apple';
import authConfig from '@/auth.config';
import { PrismaAdapter } from '@auth/prisma-adapter';
import prisma from '@/lib/prisma/prisma';
import type { User } from 'next-auth';
import { UserModerationStatus } from '@prisma/client';
import { verifyPassword } from '@/lib/auth/passwordHash';
import { sendEventImmediate } from '@/lib/event-producer';
import { EVENTS, AUTH_METHOD, DEVICE_TYPE, PLATFORM } from '@/lib/analytics-events';

declare module 'next-auth' {
  interface CustomAuthUser extends User {
    moderationStatus?: 'ACTIVE' | 'SUSPENDED' | 'BANNED';
    suspendedUntil?: Date | null;
    mustChangePassword?: boolean;
  }

  interface JWT {
    email?: string | null;
    username?: string | null;
    name?: string | null;
    id?: string;
    moderationStatus?: 'ACTIVE' | 'SUSPENDED' | 'BANNED';
    suspendedUntil?: Date | null;
    createdAt?: string | Date;
    googleAccessToken?: string;
    googleRefreshToken?: string;
    mustChangePassword?: boolean;
    // When the user signed in (ms). Survives token refreshes, unlike `iat`, so an admin
    // session revoke can sign out every token issued before it (sanctionCache.ts).
    loginAt?: number;
  }
}

interface CustomUser extends User {
  moderationStatus?: 'ACTIVE' | 'SUSPENDED' | 'BANNED';
  suspendedUntil?: Date | null;
  username?: string | null;
  name?: string | null;
  createdAt?: string | Date;
  mustChangePassword?: boolean;
}

// We are splitting the auth configuration into multiple files (`auth.config.ts` and `auth.ts`),
// as some adapters (Prisma) and Node APIs (`stream` module required for sending emails) are
// not supported in the Edge runtime. More info here: https://authjs.dev/guides/upgrade-to-v5
const APPLE_WEB_ENABLED = Boolean(process.env.AUTH_APPLE_ID && process.env.AUTH_APPLE_SECRET);
const appleCheckCookie = { httpOnly: true, sameSite: 'none' as const, path: '/', secure: true, maxAge: 60 * 15 };

export const {
  auth,
  handlers: { GET, POST },
  signIn,
} = NextAuth({
  ...authConfig,
  trustHost: true,
  // Apple returns to the callback with a cross-site form POST, which drops SameSite=Lax cookies and
  // fails the state/nonce check. These three must be SameSite=None (so Secure, i.e. production only).
  ...(APPLE_WEB_ENABLED && process.env.NODE_ENV === 'production'
    ? {
        cookies: {
          state: { name: '__Secure-authjs.state', options: { ...appleCheckCookie } },
          nonce: { name: '__Secure-authjs.nonce', options: { ...appleCheckCookie } },
          pkceCodeVerifier: { name: '__Secure-authjs.pkce.code_verifier', options: { ...appleCheckCookie } },
        },
      }
    : {}),
  providers: [
    ...authConfig.providers,
    Google({
      clientId: process.env.AUTH_GOOGLE_ID!,
      clientSecret: process.env.AUTH_GOOGLE_SECRET!,
      allowDangerousEmailAccountLinking: true,
      // Basic profile only. Drive access is requested separately, when a user opens Drive
      // import (see src/lib/gauth/driveConsent.ts), because it is a restricted Google scope.
      authorization: { params: { scope: 'openid email profile' } },
    }),
    ...(APPLE_WEB_ENABLED
      ? [
          Apple({
            // Services ID (not the iOS bundle ID) and the pre-generated client secret JWT
            // (npm run apple:secret). The secret expires within 6 months, so it has to be rotated.
            clientId: process.env.AUTH_APPLE_ID!,
            clientSecret: process.env.AUTH_APPLE_SECRET!,
            allowDangerousEmailAccountLinking: true,
          }),
        ]
      : []),
    Credentials({
      name: 'Credentials',
      credentials: {
        email: { label: 'Email', type: 'email', placeholder: 'your@email.com' },
        password: { label: 'Password', type: 'password' },
      },
      async authorize(credentials) {
        // Validate that credentials are provided
        if (!credentials?.email || !credentials?.password) {
          throw new Error('Email and password are required');
        }

        // Find user by email
        const user = await prisma.user.findUnique({
          where: { email: credentials.email as string },
          select: {
            id: true,
            email: true,
            name: true,
            username: true,
            image: true,
            password: true,
            moderationStatus: true,
            suspendedUntil: true,
            createdAt: true,
            mustChangePassword: true,
            emailVerified: true,
          },
        });

        // User not found
        if (!user) {
          throw new Error('No user found with this email');
        }

        // User has no password (OAuth-only account)
        if (!user.password) {
          throw new Error('No password set for this account. Please set a password first.');
        }

        // Verify password
        const passwordMatch = await verifyPassword(credentials.password as string, user.password);

        if (!passwordMatch) {
          throw new Error('Invalid email or password');
        }

        // Credentials accounts must confirm the signup OTP before a session is issued.
        // The client pre-validates this via /api/auth/validate-credentials, which also
        // triggers a fresh OTP email; this is a server-side backstop.
        if (!user.emailVerified) {
          throw new Error('EMAIL_NOT_VERIFIED');
        }

        // Return user object
        return {
          id: user.id,
          email: user.email,
          name: user.name,
          username: user.username,
          image: user.image,
          moderationStatus: user.moderationStatus,
          suspendedUntil: user.suspendedUntil,
          createdAt: user.createdAt,
          mustChangePassword: user.mustChangePassword,
        };
      },
    }),
  ],
  adapter: PrismaAdapter(prisma),
  session: {
    strategy: 'jwt',
  },
  callbacks: {
    ...authConfig.callbacks,
    session({ token, session }) {
      return {
        ...session,
        user: {
          id: (token.id ?? token.sub) as string,
          email: token.email as string | null | undefined,
          username: token.username as string | null | undefined,
          name: token.name as string | null | undefined,
          moderationStatus: token.moderationStatus as 'ACTIVE' | 'SUSPENDED' | 'BANNED' | undefined,
          suspendedUntil: token.suspendedUntil as Date | null | undefined,
          createdAt: token.createdAt as string | Date | null | undefined,
          mustChangePassword: token.mustChangePassword as boolean | undefined,
          loginAt: token.loginAt as number | undefined,
        },
      };
    },

    // store moderation fields in JWT
    async jwt({ token, user, account }) {
      const newToken = { ...token };
      if (account?.provider === 'google') {
        newToken.googleAccessToken = account.access_token;
        newToken.googleRefreshToken = account.refresh_token;
      }
      if (user) {
        newToken.id = user.id; // explicitly store DB user ID
        newToken.email = user.email;
        newToken.moderationStatus = (user as CustomUser).moderationStatus;
        newToken.suspendedUntil = (user as CustomUser).suspendedUntil;
        newToken.username = (user as CustomUser).username;
        newToken.name = (user as CustomUser).name;
        newToken.createdAt = (user as CustomUser).createdAt;
        newToken.mustChangePassword = (user as CustomUser).mustChangePassword;
        newToken.loginAt = Date.now();
      } else if (typeof newToken.loginAt !== 'number') {
        // A token issued before loginAt existed: stamp it from its original issue time.
        newToken.loginAt = typeof token.iat === 'number' ? token.iat * 1000 : Date.now();
      }

      return newToken;
    },
    async signIn({ user }) {
      const customUser = user as CustomUser;
      if (customUser.moderationStatus === UserModerationStatus.BANNED) return false;
      if (
        customUser.moderationStatus === UserModerationStatus.SUSPENDED &&
        customUser.suspendedUntil &&
        new Date(customUser.suspendedUntil) > new Date()
      ) {
        return false;
      }
      return true;
    },
  },
  events: {
    async signIn({ user, account, isNewUser }) {
      // Fires once for a brand-new OAuth user (Google/Apple signup), after the adapter created them.
      // Email signups are handled client-side in UserAuthForm.tsx.
      if (!isNewUser || !user.id) return;
      const method = account?.provider === 'apple' ? AUTH_METHOD.APPLE : AUTH_METHOD.GOOGLE;
      try {
        await sendEventImmediate({
          event_name: EVENTS.ACCOUNT_SIGNED_UP,
          user_id: user.id,
          session_id: `server-${user.id}`,
          device_type: DEVICE_TYPE.DESKTOP,
          platform: PLATFORM.WEB,
          timestamp: new Date().toISOString(),
          properties: JSON.stringify({ signup_method: method }),
        });
      } catch (err) {
        console.error(`[Analytics] Failed to track AccountSignedUp (${method}):`, err);
      }
    },
  },
});
