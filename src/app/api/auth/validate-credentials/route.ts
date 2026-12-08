import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { verifyPassword } from '@/lib/auth/passwordHash';
import { checkOtpRateLimit, createAndSendSignupOtp } from '@/lib/auth/otp';
import { z } from 'zod';

const schema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
});

export async function POST(req: NextRequest) {
  const body = await req.json();
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid email or password', field: 'email' }, { status: 400 });
  }

  const { email, password } = parsed.data;

  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, password: true, moderationStatus: true, suspendedUntil: true, emailVerified: true, name: true },
  });

  if (!user) {
    return NextResponse.json({ error: 'No account found with this email', field: 'email' }, { status: 401 });
  }

  if (!user.password) {
    return NextResponse.json(
      { error: 'This account uses Google sign-in. Please sign in with Google.', field: 'email' },
      { status: 401 },
    );
  }

  const valid = await verifyPassword(password, user.password);
  if (!valid) {
    return NextResponse.json({ error: 'Incorrect password. Please try again.', field: 'password' }, { status: 401 });
  }

  if (!user.emailVerified) {
    const rate = await checkOtpRateLimit(`otp-login-resend:${email}`, 3, 15 * 60);
    if (rate.allowed) {
      try {
        await createAndSendSignupOtp(email, user.name);
      } catch (otpError) {
        console.error('Failed to resend signup OTP during login:', otpError);
      }
    }
    return NextResponse.json(
      { error: 'Please verify your email to continue.', field: 'otp', requiresOtp: true },
      { status: 403 },
    );
  }

  if (user.moderationStatus === 'BANNED') {
    return NextResponse.json({ error: 'This account has been banned.', field: 'email' }, { status: 403 });
  }

  // No end date means an open-ended suspension (lifted by an admin), not an expired one.
  if (user.moderationStatus === 'SUSPENDED' && (!user.suspendedUntil || user.suspendedUntil > new Date())) {
    return NextResponse.json(
      {
        error: user.suspendedUntil
          ? `This account is suspended until ${user.suspendedUntil.toLocaleDateString()}.`
          : 'This account is suspended.',
        field: 'email',
      },
      { status: 403 },
    );
  }

  return NextResponse.json({ ok: true });
}
