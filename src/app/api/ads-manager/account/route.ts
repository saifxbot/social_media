import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma/prisma';
import { getServerUser } from '@/lib/getServerUser';
import { ensureAdvertiserAccount, getAdvertiserAccess } from '@/lib/ads/advertiserAccount';
import { notifyAdvertiserAccountOwner } from '@/lib/notifications/advertiserAccountNotification';
import {
  assertAccountCurrencyChangeAllowed,
  normalizeAdsCurrency,
  syncOwnerCampaignCurrencies,
} from '@/lib/ads/currency';
import { isSupportedCurrency } from '@/lib/formatPrice';
import { assertAllowedKycDocumentUrls } from '@/lib/ads/uploadKycDocument';

export const dynamic = 'force-dynamic';

/** Empty or a URL — allowlist checked in the handler (must be our KYC upload CDN path). */
const optionalDocUrl = z.string().max(2048).optional().nullable().or(z.literal(''));

const upsertSchema = z.object({
  businessName: z.string().min(2).max(120),
  website: z.string().url().optional().nullable().or(z.literal('')),
  country: z.string().max(80).optional().nullable(),
  category: z.string().max(80).optional().nullable(),
  contactEmail: z.string().email().optional().nullable().or(z.literal('')),
  contactPhone: z.string().max(40).optional().nullable(),
  currency: z.string().min(3).max(10).optional(),
  submitForReview: z.boolean().optional(),
  verification: z
    .object({
      businessRegistrationDoc: optionalDocUrl,
      idType: z.enum(['national_id', 'passport', 'drivers_license']).optional().nullable(),
      idDocumentFront: optionalDocUrl,
      idDocumentBack: optionalDocUrl,
      taxIdNumber: z.string().max(80).optional().nullable(),
      taxRegistrationDoc: optionalDocUrl,
      notes: z.string().max(1000).optional().nullable(),
    })
    .optional(),
});

async function loadAccount(id: string, txnLimit = 20) {
  return prisma.advertiserAccount.findUnique({
    where: { id },
    include: {
      verifications: { orderBy: { submittedAt: 'desc' }, take: 10 },
      transactions: { orderBy: { createdAt: 'desc' }, take: txnLimit },
      invoices: { orderBy: { createdAt: 'desc' }, take: 10 },
      members: {
        include: { user: { select: { id: true, name: true, email: true, username: true } } },
      },
      memberInvites: {
        where: { acceptedAt: null, revokedAt: null, expiresAt: { gt: new Date() } },
        orderBy: { createdAt: 'desc' },
        select: { id: true, email: true, role: true, createdAt: true, expiresAt: true },
      },
    },
  });
}

function buildWalletSeries(
  transactions: Array<{ type: string; amount: number; createdAt: Date }>,
  days = 14,
) {
  const out: Array<{ date: string; label: string; spend: number; topUp: number }> = [];
  const now = new Date();
  for (let i = days - 1; i >= 0; i -= 1) {
    const d = new Date(now);
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - i);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    out.push({
      date: key,
      label: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
      spend: 0,
      topUp: 0,
    });
  }
  const byDate = new Map(out.map((r) => [r.date, r]));
  for (const t of transactions) {
    const d = new Date(t.createdAt);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const bucket = byDate.get(key);
    if (!bucket) continue;
    if (t.type === 'SPEND') bucket.spend += t.amount;
    if (t.type === 'TOP_UP') bucket.topUp += t.amount;
  }
  return out.map((r) => ({
    ...r,
    spend: Number(r.spend.toFixed(4)),
    topUp: Number(r.topUp.toFixed(4)),
  }));
}

/** GET /api/ads-manager/account */
export async function GET(request: NextRequest) {
  const [user] = await getServerUser();
  if (!user) return NextResponse.json({}, { status: 401 });

  try {
    let access = await getAdvertiserAccess(user.id);
    if (!access) {
      await ensureAdvertiserAccount(user.id);
      access = await getAdvertiserAccess(user.id);
    }
    if (!access) return NextResponse.json({ error: 'Account missing' }, { status: 404 });

    const fullHistory = request.nextUrl.searchParams.get('history') === '1';
    const account = await loadAccount(access.accountId, fullHistory ? 500 : 100);
    if (!account) return NextResponse.json({ error: 'Account missing' }, { status: 404 });

    // Heal drifted campaign/ad-set currencies so wallet and budgets stay aligned.
    await syncOwnerCampaignCurrencies(account.ownerUserId, account.currency);
    // Chart uses last 14 days — fetch enough history regardless of list length.
    const since = new Date();
    since.setDate(since.getDate() - 14);
    const chartTxns = await prisma.adPaymentTransaction.findMany({
      where: { advertiserAccountId: account.id, createdAt: { gte: since } },
      select: { type: true, amount: true, createdAt: true },
      orderBy: { createdAt: 'asc' },
    });

    const spendTotal = account.transactions
      .filter((t) => t.type === 'SPEND')
      .reduce((s, t) => s + t.amount, 0);
    const topUpTotal = account.transactions
      .filter((t) => t.type === 'TOP_UP')
      .reduce((s, t) => s + t.amount, 0);

    return NextResponse.json({
      account,
      access,
      wallet: {
        series: buildWalletSeries(chartTxns, 14),
        recentSpend: Number(spendTotal.toFixed(4)),
        recentTopUp: Number(topUpTotal.toFixed(4)),
        transactionCount: account.transactions.length,
      },
    });
  } catch (error) {
    console.error('[GET /api/ads-manager/account]', error);
    return NextResponse.json(
      {
        error:
          'Failed to load advertiser account. Restart the Next.js server after the latest Prisma migration.',
      },
      { status: 500 },
    );
  }
}

/** PUT /api/ads-manager/account — update profile / submit KYC */
export async function PUT(request: NextRequest) {
  const [user] = await getServerUser();
  if (!user) return NextResponse.json({}, { status: 401 });

  try {
    const body = upsertSchema.parse(await request.json());
    let access = await getAdvertiserAccess(user.id);
    if (!access) {
      await ensureAdvertiserAccount(user.id, {
        businessName: body.businessName,
        contactEmail: body.contactEmail || null,
      });
      access = await getAdvertiserAccess(user.id);
    }
    if (!access) return NextResponse.json({ error: 'Account missing' }, { status: 404 });

    if (access.role === 'VIEWER') {
      return NextResponse.json({ error: 'Viewer role cannot edit the advertiser account.' }, { status: 403 });
    }

    const account = await prisma.advertiserAccount.findUnique({ where: { id: access.accountId } });
    if (!account) return NextResponse.json({ error: 'Account missing' }, { status: 404 });

    // Only owners may submit KYC / change approval-related status.
    if (body.submitForReview && access.role !== 'OWNER') {
      return NextResponse.json({ error: 'Only the account owner can submit KYC for approval.' }, { status: 403 });
    }

    if (account.status === 'APPROVED' && body.submitForReview) {
      return NextResponse.json({ error: 'Account already approved.' }, { status: 400 });
    }

    const submitting =
      Boolean(body.submitForReview) && account.status !== 'APPROVED' && account.status !== 'PENDING_REVIEW';

    let nextCurrency: string | null = null;
    if (body.currency !== undefined) {
      if (access.role !== 'OWNER') {
        return NextResponse.json({ error: 'Only the account owner can change wallet currency.' }, { status: 403 });
      }
      if (!isSupportedCurrency(body.currency)) {
        return NextResponse.json({ error: 'Unsupported currency.' }, { status: 422 });
      }
      nextCurrency = normalizeAdsCurrency(body.currency);
      if (nextCurrency !== account.currency) {
        try {
          await assertAccountCurrencyChangeAllowed(account.id);
        } catch (err) {
          return NextResponse.json(
            { error: err instanceof Error ? err.message : 'Cannot change currency.' },
            { status: 400 },
          );
        }
      } else {
        nextCurrency = null; // no-op
      }
    }

    const updated = await prisma.advertiserAccount.update({
      where: { id: account.id },
      data: {
        businessName: body.businessName,
        website: body.website || null,
        country: body.country || null,
        category: body.category || null,
        contactEmail: body.contactEmail || null,
        contactPhone: body.contactPhone || null,
        ...(nextCurrency ? { currency: nextCurrency } : {}),
        ...(submitting ? { status: 'PENDING_REVIEW' as const, rejectionReason: null } : {}),
        ...(account.profileCreatedAt ? {} : { profileCreatedAt: new Date() }),
      },
    });

    if (nextCurrency) {
      await syncOwnerCampaignCurrencies(updated.ownerUserId, nextCurrency);
    }
    if (body.verification) {
      if (access.role !== 'OWNER') {
        return NextResponse.json({ error: 'Only the account owner can submit KYC documents.' }, { status: 403 });
      }
      const v = body.verification;
      const urlError = assertAllowedKycDocumentUrls({
        businessRegistrationDoc: v.businessRegistrationDoc,
        idDocumentFront: v.idDocumentFront,
        idDocumentBack: v.idDocumentBack,
        taxRegistrationDoc: v.taxRegistrationDoc,
      });
      if (urlError) {
        return NextResponse.json({ error: urlError }, { status: 422 });
      }
      if (submitting) {
        if (!v.businessRegistrationDoc) {
          return NextResponse.json({ error: 'Business registration certificate is required.' }, { status: 422 });
        }
        if (!v.idType || !v.idDocumentFront) {
          return NextResponse.json({ error: 'ID type and ID document are required.' }, { status: 422 });
        }
        if (v.idType !== 'passport' && !v.idDocumentBack) {
          return NextResponse.json(
            { error: 'Back of ID is required for national ID / driver’s license.' },
            { status: 422 },
          );
        }
      }
      await prisma.advertiserVerification.create({
        data: {
          accountId: account.id,
          businessRegistrationDoc: v.businessRegistrationDoc || null,
          idType: v.idType || null,
          idDocumentFront: v.idDocumentFront || null,
          idDocumentBack: v.idType === 'passport' ? null : v.idDocumentBack || null,
          taxIdNumber: v.taxIdNumber || null,
          taxRegistrationDoc: v.taxRegistrationDoc || null,
          notes: v.notes || null,
          status: 'PENDING',
        },
      });
    }

    if (submitting) {
      try {
        await notifyAdvertiserAccountOwner({
          ownerId: updated.ownerUserId,
          businessName: updated.businessName,
          type: 'ADVERTISER_ACCOUNT_SUBMITTED',
        });
      } catch (err) {
        console.error('Failed to notify advertiser of submission:', err);
      }
    }

    return NextResponse.json({ account: await loadAccount(updated.id) });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.issues[0]?.message ?? 'Invalid body' }, { status: 422 });
    }
    console.error('[PUT /api/ads-manager/account]', error);
    return NextResponse.json({ error: 'Failed to update account.' }, { status: 500 });
  }
}
