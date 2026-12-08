import { NextResponse } from 'next/server';
import { getServerUser } from '@/lib/getServerUser';
import prisma from '@/lib/prisma/prisma';
import { purgeAccount } from '@/lib/account/purgeAccount';
import { getPendingDeletion, cancelAccountDeletion, AccountDeletionError } from '@/lib/account/deleteAccount';

/** Whether the signed-in user's account is scheduled for deletion (and when it will be purged). */
export async function GET() {
  const [user] = await getServerUser();
  if (!user?.id) return NextResponse.json({ error: 'Not logged in' }, { status: 401 });

  const pending = await getPendingDeletion(user.id);
  return NextResponse.json({ pending: Boolean(pending), scheduledFor: pending?.scheduledFor ?? null });
}

/** Keep the account: cancels the scheduled deletion. */
export async function POST() {
  const [user] = await getServerUser();
  if (!user?.id) return NextResponse.json({ error: 'Not logged in' }, { status: 401 });

  try {
    await cancelAccountDeletion(user.id);
    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof AccountDeletionError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error('[POST /api/auth/me/deletion] Cancel failed:', error);
    return NextResponse.json({ error: 'Failed to cancel deletion. Please try again.' }, { status: 500 });
  }
}

/**
 * Delete now: skips the rest of the recovery period and purges the account immediately. Only
 * valid while the user's own deletion request is pending, so it can't be used on a live account.
 */
export async function DELETE() {
  const [user] = await getServerUser();
  if (!user?.id) return NextResponse.json({ error: 'Not logged in' }, { status: 401 });

  const pending = await getPendingDeletion(user.id);
  if (!pending) {
    return NextResponse.json({ error: 'No deletion is scheduled for this account' }, { status: 404 });
  }

  try {
    // Mark it due first: if the purge below is cut short, the daily cron finishes the job.
    await prisma.userDeletionJob.updateMany({
      where: { userId: user.id, status: 'PENDING', requestedBy: user.id },
      data: { scheduledFor: new Date() },
    });
    await purgeAccount(user.id);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('[DELETE /api/auth/me/deletion] Purge failed:', error);
    return NextResponse.json({ error: 'Failed to delete account. Please try again.' }, { status: 500 });
  }
}
