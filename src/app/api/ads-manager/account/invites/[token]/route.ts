import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { getServerUser } from '@/lib/getServerUser';

export const dynamic = 'force-dynamic';

/** GET /api/ads-manager/account/invites/[token] — preview invite (auth optional for messaging). */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const invite = await prisma.advertiserMemberInvite.findUnique({
    where: { token },
    include: {
      account: { select: { id: true, businessName: true } },
    },
  });

  if (!invite || invite.revokedAt) {
    return NextResponse.json({ error: 'Invite not found or revoked.' }, { status: 404 });
  }
  if (invite.acceptedAt) {
    return NextResponse.json({ error: 'This invite was already accepted.', status: 'accepted' }, { status: 410 });
  }
  if (invite.expiresAt.getTime() < Date.now()) {
    return NextResponse.json({ error: 'This invite has expired.', status: 'expired' }, { status: 410 });
  }

  const [user] = await getServerUser();
  return NextResponse.json({
    invite: {
      email: invite.email,
      role: invite.role,
      expiresAt: invite.expiresAt,
      businessName: invite.account.businessName,
    },
    viewer: user
      ? {
          id: user.id,
          email: user.email,
          emailMatches:
            Boolean(user.email) && user.email!.toLowerCase() === invite.email.toLowerCase(),
        }
      : null,
  });
}

/** POST /api/ads-manager/account/invites/[token] — accept invite (must be logged in). */
export async function POST(_request: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const [user] = await getServerUser();
  if (!user) return NextResponse.json({ error: 'Log in to accept this invite.' }, { status: 401 });

  const { token } = await params;
  const invite = await prisma.advertiserMemberInvite.findUnique({
    where: { token },
    include: { account: { select: { id: true, businessName: true } } },
  });

  if (!invite || invite.revokedAt) {
    return NextResponse.json({ error: 'Invite not found or revoked.' }, { status: 404 });
  }
  if (invite.acceptedAt) {
    return NextResponse.json({ error: 'This invite was already accepted.' }, { status: 410 });
  }
  if (invite.expiresAt.getTime() < Date.now()) {
    return NextResponse.json({ error: 'This invite has expired.' }, { status: 410 });
  }

  const dbUser = await prisma.user.findUnique({
    where: { id: user.id },
    select: { id: true, email: true },
  });
  if (!dbUser?.email || dbUser.email.toLowerCase() !== invite.email.toLowerCase()) {
    return NextResponse.json(
      {
        error: `Log in with ${invite.email} to accept this invite. Your current account email does not match.`,
      },
      { status: 403 },
    );
  }

  const existing = await prisma.advertiserAccountUser.findUnique({
    where: { accountId_userId: { accountId: invite.accountId, userId: dbUser.id } },
  });

  if (!existing) {
    await prisma.advertiserAccountUser.create({
      data: {
        accountId: invite.accountId,
        userId: dbUser.id,
        role: invite.role,
      },
    });
  }

  await prisma.advertiserMemberInvite.update({
    where: { id: invite.id },
    data: { acceptedAt: new Date() },
  });

  return NextResponse.json({
    ok: true,
    businessName: invite.account.businessName,
    role: invite.role,
    redirectTo: '/ads-manager',
  });
}
