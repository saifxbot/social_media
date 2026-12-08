import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { token, email, name, username } = body;

    if (!token || !email || !name || !username) {
      return NextResponse.json({ error: 'All fields are required' }, { status: 400 });
    }

    // Run within a safe transaction
    const result = await prisma.$transaction(async (tx) => {
      // 1. Validate token
      const invite = await tx.inviteToken.findUnique({
        where: { token },
      });

      if (!invite) {
        throw new Error('Invalid invitation token');
      }

      if (invite.isUsed || new Date(invite.expiryDate) < new Date()) {
        throw new Error('Link Expired or Already Used');
      }

      // Check if email or username is already taken in CreatorApplication (or User)
      const existingApp = await tx.creatorApplication.findFirst({
        where: {
          OR: [{ email }, { username }],
        },
      });

      if (existingApp) {
        throw new Error('An application with this email or username already exists');
      }

      const existingUser = await tx.user.findFirst({
        where: {
          OR: [{ email }, { username }],
        },
      });

      if (existingUser) {
        throw new Error('A user with this email or username already exists');
      }

      // 2. Mark token as used
      await tx.inviteToken.update({
        where: { id: invite.id },
        data: { isUsed: true },
      });

      // 3. Create Creator Application
      const application = await tx.creatorApplication.create({
        data: {
          email,
          name,
          username,
          inviteTokenId: invite.id,
          status: 'PENDING',
        },
      });

      return application;
    });

    return NextResponse.json({ success: true, application: result });
  } catch (error: any) {
    console.error('Error submitting application:', error);
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 400 });
  }
}
