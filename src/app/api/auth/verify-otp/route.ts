import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { checkOtpRateLimit, verifySignupOtp } from '@/lib/auth/otp';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const emailRaw = body?.email;
    const codeRaw = body?.code;

    if (!emailRaw || !codeRaw) {
      return NextResponse.json({ error: 'Email and code are required' }, { status: 400 });
    }

    const email = String(emailRaw).toLowerCase().trim();
    const code = String(codeRaw).trim();

    const rate = await checkOtpRateLimit(`otp-verify:${email}`, 6, 10 * 60);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: 'Too many attempts. Please wait a few minutes and try again.', retryAfter: rate.retryAfter },
        { status: 429 },
      );
    }

    const user = await prisma.user.findUnique({ where: { email }, select: { emailVerified: true } });
    if (!user) {
      return NextResponse.json({ error: 'No account found with this email' }, { status: 404 });
    }

    if (user.emailVerified) {
      return NextResponse.json({ message: 'Email already verified' }, { status: 200 });
    }

    const result = await verifySignupOtp(email, code);
    if (!result.success) {
      return NextResponse.json({ error: result.error || 'Invalid verification code' }, { status: 400 });
    }

    return NextResponse.json({ message: 'Email verified successfully' }, { status: 200 });
  } catch (error) {
    console.error('Verify OTP error:', error);
    return NextResponse.json({ error: 'An error occurred. Please try again later.' }, { status: 500 });
  }
}
