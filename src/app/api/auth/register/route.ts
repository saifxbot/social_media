import { NextRequest, NextResponse } from 'next/server';
import { Gender } from '@prisma/client';
import prisma from '@/lib/prisma/prisma';
import { hashPassword } from '@/lib/auth/passwordHash';
import { isStrongPassword, PASSWORD_POLICY_MESSAGE } from '@/lib/auth/passwordPolicy';
import { createAndSendSignupOtp } from '@/lib/auth/otp';
import { locationSchema } from '@/lib/location/validation';
import { CURRENT_TERMS_VERSION } from '@/lib/terms';

async function generateUniqueUsername(firstName: string, lastName: string): Promise<string> {
  const base = `${firstName}${lastName}`.toLowerCase().replace(/[^a-z0-9_]/g, '');
  let candidate = base || 'user';
  let existing = await prisma.user.findUnique({ where: { username: candidate } });
  while (existing) {
    candidate = `${base}${Math.floor(Math.random() * 9000) + 1000}`;
    existing = await prisma.user.findUnique({ where: { username: candidate } });
  }
  return candidate;
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { email, password, firstName, lastName, phoneNumber, dateOfBirth, gender } = body;

    // Validate input
    if (!email || !password) {
      return NextResponse.json({ error: 'Email and password are required' }, { status: 400 });
    }

    // Validate email format
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ error: 'Invalid email format' }, { status: 400 });
    }

    // Validate password strength
    if (!isStrongPassword(password)) {
      return NextResponse.json({ error: PASSWORD_POLICY_MESSAGE }, { status: 400 });
    }

    // Consent must be given (and is stored below) server-side, not just ticked in the form.
    if (body.acceptedTerms !== true) {
      return NextResponse.json({ error: 'You must agree to the Terms and Privacy Policy' }, { status: 400 });
    }
    const termsData = { termsAcceptedAt: new Date(), termsVersion: CURRENT_TERMS_VERSION };

    // Validate registration fields
    if (!firstName || !lastName || !dateOfBirth) {
      return NextResponse.json({ error: 'First name, last name, and date of birth are required' }, { status: 400 });
    }

    // Gender is required: friendship and messaging rules depend on it.
    if (gender !== Gender.MALE && gender !== Gender.FEMALE) {
      return NextResponse.json({ error: 'Please select your gender' }, { status: 400 });
    }

    const location = locationSchema.safeParse({
      country: body.country,
      source: body.locationSource,
    });
    if (!location.success) {
      return NextResponse.json({ error: 'Please select your country' }, { status: 400 });
    }
    const locationData = {
      country: location.data.country,
      locationSource: location.data.source,
    };

    // Create full name
    const fullName = `${firstName.trim()} ${lastName.trim()}`;

    // Check if user already exists
    const existingUser = await prisma.user.findUnique({
      where: { email },
    });

    if (existingUser) {
      if (existingUser.password) {
        // User already has a password account
        return NextResponse.json({ error: 'An account with this email already exists' }, { status: 409 });
      } else {
        // OAuth-only user, they can set a password
        const hashedPassword = await hashPassword(password);
        const updatedUser = await prisma.user.update({
          where: { email },
          data: {
            password: hashedPassword,
            name: fullName || existingUser.name,
            phoneNumber: phoneNumber?.trim() || null,
            birthDate: new Date(dateOfBirth),
            // Keep a gender the account already has; it can't be changed through sign-up.
            gender: existingUser.gender ?? gender,
            ...locationData,
            ...termsData,
          },
        });

        return NextResponse.json(
          {
            message: 'Password set successfully',
            user: {
              id: updatedUser.id,
              email: updatedUser.email,
              name: updatedUser.name,
            },
          },
          { status: 200 },
        );
      }
    }

    // Create new user
    const hashedPassword = await hashPassword(password);
    const username = await generateUniqueUsername(firstName.trim(), lastName.trim());
    const newUser = await prisma.user.create({
      data: {
        email,
        password: hashedPassword,
        name: fullName,
        phoneNumber: phoneNumber?.trim() || null,
        username,
        birthDate: new Date(dateOfBirth),
        gender,
        ...locationData,
        ...termsData,
      },
    });

    let otpDelivered = true;
    try {
      const deliveryStatus = await createAndSendSignupOtp(newUser.email!, newUser.name);
      if (deliveryStatus === 'logged' && process.env.NODE_ENV !== 'development') {
        // Email service isn't configured outside local dev — the code was never actually sent.
        otpDelivered = false;
      }
    } catch (otpError) {
      console.error('Failed to send signup OTP email:', otpError);
      otpDelivered = false;
    }

    return NextResponse.json(
      {
        message: 'Registration successful',
        requiresOtp: true,
        otpDelivered,
        user: {
          id: newUser.id,
          email: newUser.email,
          name: newUser.name,
        },
      },
      { status: 201 },
    );
  } catch (error) {
    console.error('Registration error:', error);
    return NextResponse.json(
      {
        error: 'An error occurred during registration',
        detail:
          process.env.NODE_ENV === 'development' ? (error instanceof Error ? error.message : String(error)) : undefined,
      },
      { status: 500 },
    );
  }
}
