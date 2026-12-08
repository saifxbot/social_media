import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { generateMfaSecret, generateTotpUri } from '@/lib/admin/mfa';
import { verifyPassword } from '@/lib/auth/passwordHash';
import { createAuditEntry } from '@/lib/admin/audit';

const INVALID_CREDENTIALS = 'Invalid credentials or administrative role not assigned';

function requestMeta(req: NextRequest) {
  return {
    ipAddress: req.headers.get('x-forwarded-for') || req.ip || null,
    userAgent: req.headers.get('user-agent') || null,
  };
}

async function auditLoginFailure(
  req: NextRequest,
  adminId: string,
  reason: string,
) {
  const { ipAddress, userAgent } = requestMeta(req);
  await createAuditEntry({
    adminId,
    action: 'ADMIN_LOGIN_FAILED',
    targetType: 'ADMIN',
    targetId: adminId,
    reason,
    ipAddress,
    userAgent,
    outcome: 'FAILED',
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { identifier, password } = body;

    if (!identifier) {
      return NextResponse.json({ error: 'Username or email required' }, { status: 400 });
    }

    const admin = await prisma.user.findFirst({
      where: {
        OR: [
          { email: identifier.toLowerCase() },
          { username: identifier.toLowerCase() },
        ],
        adminRole: { not: null },
      },
    });

    // Unknown identifier: generic 401, no audit (AuditLog.adminId is required).
    if (!admin || !admin.adminRole) {
      return NextResponse.json({ error: INVALID_CREDENTIALS }, { status: 401 });
    }

    if (typeof password !== 'string' || !password || !admin.password) {
      await auditLoginFailure(req, admin.id, 'Invalid credentials submitted');
      return NextResponse.json({ error: INVALID_CREDENTIALS }, { status: 401 });
    }

    const passwordMatch = await verifyPassword(password, admin.password);
    if (!passwordMatch) {
      await auditLoginFailure(req, admin.id, 'Invalid credentials submitted');
      return NextResponse.json({ error: INVALID_CREDENTIALS }, { status: 401 });
    }

    if (admin.disabledAt) {
      await auditLoginFailure(req, admin.id, 'Disabled administrative account login attempt');
      return NextResponse.json({ error: 'Administrative account is disabled' }, { status: 403 });
    }

    // MFA already enrolled — challenge only; never re-emit secrets.
    if (admin.isMfaEnabled && admin.mfaSecret) {
      return NextResponse.json({
        requireMfa: true,
        mfaSecretSetupRequired: false,
        adminId: admin.id,
        message: 'Enter 6-digit MFA authentication code.',
      });
    }

    // First-time / incomplete MFA setup. Secret material is one-time only:
    // emitted when we newly generate a secret, never on later login retries.
    const isFirstTimeSecret = !admin.mfaSecret;
    const enrollmentSecret = admin.mfaSecret || generateMfaSecret();
    if (isFirstTimeSecret) {
      await prisma.user.update({
        where: { id: admin.id },
        data: { mfaSecret: enrollmentSecret },
      });
    }

    const payload: Record<string, unknown> = {
      requireMfa: true,
      mfaSecretSetupRequired: true,
      adminId: admin.id,
      message: isFirstTimeSecret
        ? 'MFA setup required. Enroll with the provided authenticator URI, then enter a 6-digit code.'
        : 'MFA setup incomplete. Enter a 6-digit code from your authenticator app.',
    };

    if (isFirstTimeSecret) {
      // otpauth URI is enough for authenticator apps. Raw mfaSecret is
      // development-only so prod login JSON never includes the plaintext secret.
      payload.totpUri = generateTotpUri(
        enrollmentSecret,
        admin.email || admin.username || 'admin',
      );
      if (process.env.NODE_ENV !== 'production') {
        payload.mfaSecret = enrollmentSecret;
      }
    }

    return NextResponse.json(payload);
  } catch (error: any) {
    console.error('[Admin Login Error Details]:', error);
    return NextResponse.json({ error: 'Login failed', details: error.message }, { status: 500 });
  }
}
