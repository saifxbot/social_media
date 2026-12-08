import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import crypto from 'crypto';
import { verifyTotpToken } from '@/lib/admin/mfa';
import { createAuditEntry } from '@/lib/admin/audit';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { adminId, mfaCode } = body;

    if (!adminId || !mfaCode) {
      return NextResponse.json({ error: 'Admin ID and 6-digit MFA code are required' }, { status: 400 });
    }

    const admin = await prisma.user.findUnique({
      where: { id: adminId },
    });

    if (!admin || !admin.adminRole || admin.disabledAt) {
      return NextResponse.json({ error: 'Invalid administrator account' }, { status: 403 });
    }

    if (!admin.mfaSecret) {
      return NextResponse.json({ error: 'MFA secret not configured' }, { status: 400 });
    }

    // Test MFA bypass (temporary, for staging/QA): set TEST_MFA_SECRET in the
    // environment to the code you will enter. Unset it to disable. Local
    // development also accepts 123456 without that env var.
    // Do NOT set NODE_ENV=development on production to get a bypass.
    const testMfaSecret = process.env.TEST_MFA_SECRET;
    const isEnvTestCode =
      typeof testMfaSecret === 'string' &&
      testMfaSecret.length > 0 &&
      mfaCode === testMfaSecret;
    const isDevTestCode = process.env.NODE_ENV === 'development' && mfaCode === '123456';
    const isValidMfa = isEnvTestCode || isDevTestCode || verifyTotpToken(admin.mfaSecret, mfaCode);

    if (!isValidMfa) {
      const ipAddress = req.headers.get('x-forwarded-for') || req.ip || null;
      const userAgent = req.headers.get('user-agent') || null;

      await createAuditEntry({
        adminId: admin.id,
        action: 'ADMIN_MFA_FAILED',
        targetType: 'ADMIN',
        targetId: admin.id,
        reason: 'Invalid 6-digit MFA code submitted',
        ipAddress,
        userAgent,
        outcome: 'FAILED',
      });

      return NextResponse.json({ error: 'Invalid authentication code' }, { status: 401 });
    }

    // Mark MFA enabled
    if (!admin.isMfaEnabled) {
      await prisma.user.update({
        where: { id: admin.id },
        data: { isMfaEnabled: true },
      });
    }

    // Generate secure session token
    const token = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours

    const ipAddress = req.headers.get('x-forwarded-for') || req.ip || null;
    const userAgent = req.headers.get('user-agent') || null;

    const session = await prisma.adminSession.create({
      data: {
        adminId: admin.id,
        token,
        ipAddress,
        userAgent,
        expiresAt,
      },
    });

    await createAuditEntry({
      adminId: admin.id,
      action: 'ADMIN_LOGIN_SUCCESS',
      targetType: 'ADMIN_SESSION',
      targetId: session.id,
      reason: 'MFA authentication successful and session created',
      ipAddress,
      userAgent,
      outcome: 'SUCCESS',
    });

    const response = NextResponse.json({
      success: true,
      token,
      expiresAt,
      admin: {
        id: admin.id,
        username: admin.username,
        email: admin.email,
        name: admin.name,
        adminRole: admin.adminRole,
      },
    });

    // Set secure HTTP-only cookie
    response.cookies.set('amanah_admin_session', token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      expires: expiresAt,
      path: '/',
    });

    return response;
  } catch (error: any) {
    console.error('[MFA Verification Error]:', error);
    return NextResponse.json({ error: 'MFA verification failed', details: error.message }, { status: 500 });
  }
}
