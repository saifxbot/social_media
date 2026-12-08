import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { getServerUser } from '@/lib/getServerUser';

export async function POST(req: NextRequest) {
  try {
    const [user] = await getServerUser();

    if (!user || !user.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Fetch user role directly to verify admin status
    const dbUser = await prisma.user.findUnique({
      where: { id: user.id },
      select: { role: true },
    });

    if (!dbUser || dbUser.role !== 'ADMIN') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    // Expiry date: 7 days from now
    const expiryDate = new Date();
    expiryDate.setDate(expiryDate.getDate() + 7);

    // Create invite token
    const invite = await prisma.inviteToken.create({
      data: {
        createdBy: user.id,
        expiryDate,
      },
    });

    const inviteUrl = `${process.env.URL || 'http://localhost:3000'}/register-creator/${invite.token}`;

    return NextResponse.json({
      success: true,
      token: invite.token,
      inviteUrl,
      expiryDate: invite.expiryDate,
    });
  } catch (error) {
    console.error('Error generating invite token:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
