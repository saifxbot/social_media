import prisma from '@/lib/prisma/prisma';
import type { AdvertiserAccountStatus, AdvertiserMemberRole } from '@prisma/client';

export type AdvertiserAccess = {
  accountId: string;
  role: AdvertiserMemberRole;
  status: AdvertiserAccountStatus;
  balance: number;
  currency: string;
  businessName: string;
  ownerUserId: string;
};

/** Ensure the logged-in user has an advertiser account (owner). */
export async function ensureAdvertiserAccount(
  userId: string,
  seed?: { businessName?: string; contactEmail?: string | null },
) {
  const existing = await prisma.advertiserAccount.findFirst({
    where: { ownerUserId: userId },
    orderBy: { createdAt: 'asc' },
  });
  if (existing) return existing;

  // Prefer an existing membership (invited editor/viewer) over creating a second account.
  const membership = await prisma.advertiserAccountUser.findFirst({
    where: { userId },
    include: { account: true },
    orderBy: { createdAt: 'asc' },
  });
  if (membership) return membership.account;

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { name: true, email: true, company: true },
  });

  return prisma.advertiserAccount.create({
    data: {
      ownerUserId: userId,
      businessName: seed?.businessName || user?.company || user?.name || 'My business',
      contactEmail: seed?.contactEmail ?? user?.email ?? null,
      status: 'DRAFT',
      members: {
        create: { userId, role: 'OWNER' },
      },
    },
  });
}

export async function getAdvertiserAccess(userId: string): Promise<AdvertiserAccess | null> {
  const memberships = await prisma.advertiserAccountUser.findMany({
    where: { userId },
    include: { account: true },
    orderBy: { createdAt: 'asc' },
  });
  // An accepted invite (membership on an account owned by someone else) takes priority
  // over the user's own account — accepting an invite should switch their active role.
  // Falls back to their own account once no invited membership remains (e.g. removed).
  const membership = memberships.find((m) => m.account.ownerUserId !== userId) ?? memberships[0];
  if (membership) {
    return {
      accountId: membership.accountId,
      role: membership.role,
      status: membership.account.status,
      balance: membership.account.balance,
      currency: membership.account.currency,
      businessName: membership.account.businessName,
      ownerUserId: membership.account.ownerUserId,
    };
  }

  const owned = await prisma.advertiserAccount.findFirst({
    where: { ownerUserId: userId },
    orderBy: { createdAt: 'asc' },
  });
  if (!owned) return null;
  return {
    accountId: owned.id,
    role: 'OWNER',
    status: owned.status,
    balance: owned.balance,
    currency: owned.currency,
    businessName: owned.businessName,
    ownerUserId: owned.ownerUserId,
  };
}

/** Require membership with one of the given roles. */
export async function requireAdvertiserRole(
  userId: string,
  roles: AdvertiserMemberRole[],
): Promise<
  | { ok: true; access: AdvertiserAccess }
  | { ok: false; code: string; message: string; httpStatus: number; access?: AdvertiserAccess }
> {
  const access = await getAdvertiserAccess(userId);
  if (!access) {
    return { ok: false, code: 'NO_ACCOUNT', message: 'Create an advertiser account first.', httpStatus: 403 };
  }
  if (!roles.includes(access.role)) {
    return {
      ok: false,
      code: 'FORBIDDEN',
      message: `Requires ${roles.join(' or ')} role.`,
      httpStatus: 403,
      access,
    };
  }
  return { ok: true, access };
}

/** Campaign create / go-live require an approved advertiser account. */
export async function requireApprovedAdvertiser(userId: string) {
  const access = await getAdvertiserAccess(userId);
  if (!access) {
    return { ok: false as const, code: 'NO_ACCOUNT', message: 'Create an advertiser account first.', httpStatus: 403 };
  }
  if (access.status !== 'APPROVED') {
    return {
      ok: false as const,
      code: 'NOT_APPROVED',
      message: `Advertiser account is ${access.status}. Admin approval is required before creating live campaigns.`,
      httpStatus: 403,
      access,
    };
  }
  if (access.role === 'VIEWER') {
    return {
      ok: false as const,
      code: 'FORBIDDEN',
      message: 'Viewer role cannot modify campaigns.',
      httpStatus: 403,
      access,
    };
  }
  return { ok: true as const, access };
}

export async function isAdvertiserApprovedForServing(advertiserUserId: string): Promise<boolean> {
  const account = await prisma.advertiserAccount.findFirst({
    where: { ownerUserId: advertiserUserId, status: 'APPROVED' },
    select: { id: true, balance: true },
  });
  // If no advertiser account row yet (legacy campaigns), allow serve in non-prod only.
  if (!account) return process.env.NODE_ENV !== 'production';
  return true;
}

export async function getApprovedAccountWallet(
  advertiserUserId: string,
): Promise<{ balance: number; currency: string } | null> {
  const account = await prisma.advertiserAccount.findFirst({
    where: { ownerUserId: advertiserUserId, status: 'APPROVED' },
    select: { balance: true, currency: true },
  });
  if (!account) return null;
  return { balance: account.balance, currency: account.currency };
}

export async function getApprovedAccountBalance(advertiserUserId: string): Promise<number | null> {
  const wallet = await getApprovedAccountWallet(advertiserUserId);
  return wallet?.balance ?? null;
}
