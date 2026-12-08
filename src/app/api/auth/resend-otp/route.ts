import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { checkOtpRateLimit, createAndSendSignupOtp } from '@/lib/auth/otp';

const GENERIC_MESSAGE = 'If an account exists and needs verification, a new code has been sent';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const emailRaw = body?.email;

    if (!emailRaw) {
      return NextResponse.json({ error: 'Email is required' }, { status: 400 });
    }

    const email = String(emailRaw).toLowerCase().trim();

    const rate = await checkOtpRateLimit(`otp-resend:${email}`, 3, 15 * 60);
    if (!rate.allowed) {
      return NextResponse.json(
        {
          error: 'Too many requests. Please wait a few minutes before requesting a new code.',
          retryAfter: rate.retryAfter,
        },
        { status: 429 },
      );
    }

    const user = await prisma.user.findUnique({
      where: { email },
      select: { email: true, name: true, emailVerified: true },
    });

    // Don't leak whether an account exists for this email
    if (!user || user.emailVerified || !user.email) {
      return NextResponse.json({ message: GENERIC_MESSAGE }, { status: 200 });
    }

    const deliveryStatus = await createAndSendSignupOtp(user.email, user.name);
    if (deliveryStatus === 'logged' && process.env.NODE_ENV !== 'development') {
      return NextResponse.json(
        { error: 'We could not send the email right now. Please try again later or contact support.' },
        { status: 502 },
      );
    }

    return NextResponse.json({ message: GENERIC_MESSAGE }, { status: 200 });
  } catch (error) {
    console.error('Resend OTP error:', error);
    return NextResponse.json({ error: 'An error occurred. Please try again later.' }, { status: 500 });
  }
}
