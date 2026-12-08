import { NextResponse } from 'next/server';
import { getServerUser } from '@/lib/getServerUser';
import prisma from '@/lib/prisma/prisma';
import { scheduleAccountDeletion, AccountDeletionError } from '@/lib/account/deleteAccount';

export async function GET() {
  const [user] = await getServerUser();

  if (!user) {
    return NextResponse.json({ error: 'Not logged in' }, { status: 401 });
  }

  // Get full user details from database
  const fullUser = await prisma.user.findUnique({
    where: { id: user.id },
    select: {
      id: true,
      email: true,
      username: true,
      name: true,
      role: true,
      moderationStatus: true,
      createdAt: true,
    },
  });

  return NextResponse.json({
    session: user,
    dbUser: fullUser,
  });
}

export async function DELETE() {
  const [user] = await getServerUser();

  if (!user?.id) {
    return NextResponse.json({ error: 'Not logged in' }, { status: 401 });
  }

  try {
    const { scheduledFor } = await scheduleAccountDeletion(user.id);
    return NextResponse.json({ success: true, scheduledFor });
  } catch (error) {
    if (error instanceof AccountDeletionError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error('[DELETE /api/auth/me] Account deletion failed:', error);
    return NextResponse.json({ error: 'Failed to delete account. Please try again.' }, { status: 500 });
  }
}
