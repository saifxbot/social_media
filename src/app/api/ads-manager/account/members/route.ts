import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { randomBytes } from 'crypto';
import prisma from '@/lib/prisma/prisma';
import { getServerUser } from '@/lib/getServerUser';
import { getAdvertiserAccess, requireAdvertiserRole } from '@/lib/ads/advertiserAccount';
import { advertiserInviteUrl, sendAdvertiserMemberInviteEmail } from '@/lib/ads/memberInviteEmail';

export const dynamic = 'force-dynamic';

const inviteSchema = z.object({
  /** Email (preferred) or username of invitee. */
  identifier: z.string().trim().min(2).max(120),
  role: z.enum(['EDITOR', 'VIEWER']),
});

const resendSchema = z.object({
  inviteId: z.string().min(1),
});

/** 'sent' = left via Gmail/SMTP; 'logged' = no email provider configured, console-logged only. */
function deliveryLabel(status: 'smtp' | 'logged') {
  return status === 'logged' ? 'logged' : 'sent';
}

const updateSchema = z.object({
  userId: z.string().min(1),
  role: z.enum(['OWNER', 'EDITOR', 'VIEWER']),
});

const removeSchema = z.object({
  userId: z.string().min(1),
});

function looksLikeEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

async function listMembers(accountId: string) {
  return prisma.advertiserAccountUser.findMany({
    where: { accountId },
    orderBy: [{ role: 'asc' }, { createdAt: 'asc' }],
    include: {
      user: {
        select: {
          id: true,
          name: true,
          email: true,
          username: true,
          profilePhoto: true,
        },
      },
    },
  });
}

async function listPendingInvites(accountId: string) {
  return prisma.advertiserMemberInvite.findMany({
    where: {
      accountId,
      acceptedAt: null,
      revokedAt: null,
      expiresAt: { gt: new Date() },
    },
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      email: true,
      role: true,
      createdAt: true,
      expiresAt: true,
    },
  });
}

/** Past invites: accepted, revoked, or expired — kept out of the "pending" list above. */
async function listInviteHistory(accountId: string) {
  return prisma.advertiserMemberInvite.findMany({
    where: {
      accountId,
      OR: [{ acceptedAt: { not: null } }, { revokedAt: { not: null } }, { expiresAt: { lte: new Date() } }],
    },
    orderBy: { createdAt: 'desc' },
    take: 20,
    select: {
      id: true,
      email: true,
      role: true,
      createdAt: true,
      expiresAt: true,
      acceptedAt: true,
      revokedAt: true,
    },
  });
}

/** Drop invite rows that have been dead (accepted/revoked/expired) for 30+ days. No cron exists — runs opportunistically on invite-send. */
async function pruneDeadInvites(accountId: string) {
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - 30);
  await prisma.advertiserMemberInvite.deleteMany({
    where: {
      accountId,
      OR: [
        { acceptedAt: { lt: cutoff } },
        { revokedAt: { lt: cutoff } },
        { AND: [{ acceptedAt: null }, { revokedAt: null }, { expiresAt: { lt: cutoff } }] },
      ],
    },
  });
}

/** GET /api/ads-manager/account/members */
export async function GET(request: NextRequest) {
  const [user] = await getServerUser();
  if (!user) return NextResponse.json({}, { status: 401 });

  const access = await getAdvertiserAccess(user.id);
  if (!access) return NextResponse.json({ error: 'Create an advertiser account first.' }, { status: 404 });

  const includeHistory = request.nextUrl.searchParams.get('history') === '1';
  const [members, pendingInvites, inviteHistory] = await Promise.all([
    listMembers(access.accountId),
    listPendingInvites(access.accountId),
    includeHistory ? listInviteHistory(access.accountId) : Promise.resolve(undefined),
  ]);

  return NextResponse.json({
    members,
    pendingInvites,
    ...(includeHistory ? { inviteHistory } : {}),
    access,
    canManage: access.role === 'OWNER',
  });
}

/** POST /api/ads-manager/account/members — invite by email (sends email) or username. */
export async function POST(request: NextRequest) {
  const [user] = await getServerUser();
  if (!user) return NextResponse.json({}, { status: 401 });

  try {
    const gate = await requireAdvertiserRole(user.id, ['OWNER']);
    if (!gate.ok) {
      return NextResponse.json({ error: gate.message }, { status: gate.httpStatus });
    }

    await pruneDeadInvites(gate.access.accountId).catch((err) =>
      console.error('[members] prune dead invites failed', err),
    );

    const rawBody = await request.json();

    const account = await prisma.advertiserAccount.findUnique({
      where: { id: gate.access.accountId },
      select: { id: true, businessName: true, ownerUserId: true, profileCreatedAt: true },
    });
    if (!account) return NextResponse.json({ error: 'Account missing' }, { status: 404 });

    const inviter = await prisma.user.findUnique({
      where: { id: user.id },
      select: { name: true, email: true, username: true },
    });
    const invitedByName = inviter?.name || inviter?.username || inviter?.email || 'An advertiser';

    // Resend: refresh expiry and re-send the same invite link (same token).
    if (typeof rawBody?.inviteId === 'string') {
      const { inviteId } = resendSchema.parse(rawBody);
      const invite = await prisma.advertiserMemberInvite.findFirst({
        where: { id: inviteId, accountId: account.id, acceptedAt: null, revokedAt: null },
      });
      if (!invite) {
        return NextResponse.json({ error: 'Pending invite not found.' }, { status: 404 });
      }

      const expiresAt = new Date();
      expiresAt.setDate(expiresAt.getDate() + 14);
      const refreshed = await prisma.advertiserMemberInvite.update({
        where: { id: invite.id },
        data: { expiresAt },
      });

      try {
        const status = await sendAdvertiserMemberInviteEmail({
          to: refreshed.email,
          businessName: account.businessName,
          role: refreshed.role,
          invitedByName,
          token: refreshed.token,
        });
        return NextResponse.json({
          pendingInvites: await listPendingInvites(account.id),
          mode: 'resent',
          delivery: deliveryLabel(status),
          inviteLink: advertiserInviteUrl(refreshed.token),
          invite: { id: refreshed.id, email: refreshed.email, role: refreshed.role, expiresAt: refreshed.expiresAt },
        });
      } catch (err) {
        console.error('[members] failed to resend invite email', err);
        return NextResponse.json(
          {
            error: 'Failed to resend invite email. Check GMAIL_USER / GMAIL_APP_PASSWORD, then try again.',
            pendingInvites: await listPendingInvites(account.id),
          },
          { status: 502 },
        );
      }
    }

    if (!account.profileCreatedAt) {
      return NextResponse.json(
        { error: 'Create your advertiser account before inviting teammates.' },
        { status: 422 },
      );
    }

    const body = inviteSchema.parse(rawBody);
    const identifier = body.identifier.trim();

    // Resolve existing Amanah user (email or username).
    const invitee = await prisma.user.findFirst({
      where: looksLikeEmail(identifier)
        ? { email: { equals: identifier, mode: 'insensitive' } }
        : {
            OR: [
              { email: { equals: identifier, mode: 'insensitive' } },
              { username: { equals: identifier, mode: 'insensitive' } },
            ],
          },
      select: { id: true, name: true, email: true, username: true },
    });

    if (invitee?.id === user.id) {
      return NextResponse.json(
        { error: 'You cannot invite yourself — you are already the account owner.' },
        { status: 400 },
      );
    }

    // Membership is only ever granted by accepting the invite link (see
    // /api/ads-manager/account/invites/[token]) — never immediately here, even for an
    // identifier that already resolves to an existing Amanah user.
    if (invitee) {
      const existing = await prisma.advertiserAccountUser.findUnique({
        where: {
          accountId_userId: { accountId: account.id, userId: invitee.id },
        },
      });
      if (existing) {
        return NextResponse.json(
          { error: 'This user is already a member of your ad account.' },
          { status: 409 },
        );
      }
    }

    // A username only resolves to an email if it matched an existing user above.
    if (!looksLikeEmail(identifier) && !invitee?.email) {
      return NextResponse.json(
        {
          error:
            'No Amanah user with that username. Enter their email instead — we will send an invite link.',
        },
        { status: 404 },
      );
    }

    const email = (looksLikeEmail(identifier) ? identifier : invitee!.email!).toLowerCase();
    if (inviter?.email && inviter.email.toLowerCase() === email) {
      return NextResponse.json(
        { error: 'You cannot invite your own email.' },
        { status: 400 },
      );
    }

    // Revoke prior pending invites for same email on this account.
    await prisma.advertiserMemberInvite.updateMany({
      where: {
        accountId: account.id,
        email: { equals: email, mode: 'insensitive' },
        acceptedAt: null,
        revokedAt: null,
      },
      data: { revokedAt: new Date() },
    });

    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 14);
    const token = randomBytes(24).toString('hex');

    const invite = await prisma.advertiserMemberInvite.create({
      data: {
        accountId: account.id,
        email,
        role: body.role,
        token,
        invitedById: user.id,
        expiresAt,
      },
    });

    let delivery: 'sent' | 'logged';
    try {
      const status = await sendAdvertiserMemberInviteEmail({
        to: email,
        businessName: account.businessName,
        role: body.role,
        invitedByName,
        token: invite.token,
      });
      delivery = deliveryLabel(status);
    } catch (err) {
      console.error('[members] failed to send invite email', err);
      return NextResponse.json(
        {
          error:
            'Invite saved but email failed to send. Check GMAIL_USER / GMAIL_APP_PASSWORD, then resend.',
          pendingInvites: await listPendingInvites(account.id),
        },
        { status: 502 },
      );
    }

    return NextResponse.json(
      {
        members: await listMembers(account.id),
        pendingInvites: await listPendingInvites(account.id),
        mode: 'emailed',
        delivery,
        inviteLink: advertiserInviteUrl(invite.token),
        invite: {
          id: invite.id,
          email: invite.email,
          role: invite.role,
          expiresAt: invite.expiresAt,
        },
      },
      { status: 201 },
    );
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.issues[0]?.message ?? 'Invalid body' }, { status: 422 });
    }
    console.error('[POST /api/ads-manager/account/members]', error);
    return NextResponse.json({ error: 'Failed to invite member.' }, { status: 500 });
  }
}

/** PATCH /api/ads-manager/account/members — change role (OWNER only). */
export async function PATCH(request: NextRequest) {
  const [user] = await getServerUser();
  if (!user) return NextResponse.json({}, { status: 401 });

  try {
    const gate = await requireAdvertiserRole(user.id, ['OWNER']);
    if (!gate.ok) {
      return NextResponse.json({ error: gate.message }, { status: gate.httpStatus });
    }

    const body = updateSchema.parse(await request.json());
    const account = await prisma.advertiserAccount.findUnique({
      where: { id: gate.access.accountId },
      select: { ownerUserId: true },
    });
    if (!account) return NextResponse.json({ error: 'Account missing' }, { status: 404 });

    if (body.userId === account.ownerUserId && body.role !== 'OWNER') {
      return NextResponse.json(
        { error: 'Cannot demote the account owner. Transfer ownership is not supported yet.' },
        { status: 400 },
      );
    }

    const member = await prisma.advertiserAccountUser.findUnique({
      where: {
        accountId_userId: { accountId: gate.access.accountId, userId: body.userId },
      },
    });
    if (!member) {
      return NextResponse.json({ error: 'Member not found.' }, { status: 404 });
    }

    await prisma.advertiserAccountUser.update({
      where: { id: member.id },
      data: { role: body.role },
    });

    return NextResponse.json({
      members: await listMembers(gate.access.accountId),
      pendingInvites: await listPendingInvites(gate.access.accountId),
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.issues[0]?.message ?? 'Invalid body' }, { status: 422 });
    }
    console.error('[PATCH /api/ads-manager/account/members]', error);
    return NextResponse.json({ error: 'Failed to update member.' }, { status: 500 });
  }
}

/** DELETE /api/ads-manager/account/members — remove member or revoke pending invite. */
export async function DELETE(request: NextRequest) {
  const [user] = await getServerUser();
  if (!user) return NextResponse.json({}, { status: 401 });

  try {
    const gate = await requireAdvertiserRole(user.id, ['OWNER']);
    if (!gate.ok) {
      return NextResponse.json({ error: gate.message }, { status: gate.httpStatus });
    }

    const json = await request.json();
    if (typeof json.inviteId === 'string' && json.inviteId) {
      await prisma.advertiserMemberInvite.updateMany({
        where: { id: json.inviteId, accountId: gate.access.accountId, acceptedAt: null },
        data: { revokedAt: new Date() },
      });
      return NextResponse.json({
        members: await listMembers(gate.access.accountId),
        pendingInvites: await listPendingInvites(gate.access.accountId),
      });
    }

    const body = removeSchema.parse(json);
    const account = await prisma.advertiserAccount.findUnique({
      where: { id: gate.access.accountId },
      select: { ownerUserId: true },
    });
    if (!account) return NextResponse.json({ error: 'Account missing' }, { status: 404 });

    if (body.userId === account.ownerUserId) {
      return NextResponse.json({ error: 'Cannot remove the account owner.' }, { status: 400 });
    }

    if (body.userId === user.id) {
      return NextResponse.json({ error: 'Owners cannot remove themselves.' }, { status: 400 });
    }

    await prisma.advertiserAccountUser.deleteMany({
      where: { accountId: gate.access.accountId, userId: body.userId },
    });

    return NextResponse.json({
      members: await listMembers(gate.access.accountId),
      pendingInvites: await listPendingInvites(gate.access.accountId),
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.issues[0]?.message ?? 'Invalid body' }, { status: 422 });
    }
    console.error('[DELETE /api/ads-manager/account/members]', error);
    return NextResponse.json({ error: 'Failed to remove member.' }, { status: 500 });
  }
}
