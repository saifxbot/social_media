import prisma from '@/lib/prisma/prisma';
import { getAdsPaymentProvider, type PaymentProviderId } from '@/lib/ads/payments';

/**
 * Charge prepaid wallet + campaign spent, and write spend ledger.
 * Returns actual charged amount (may be 0 if insufficient funds / budget).
 *
 * Campaign `budget` <= 0 means no lifetime cap (daily budget still enforced separately).
 * Wallet debit uses conditional update so concurrent impressions cannot push balance below 0.
 */
export async function chargeAdDelivery(params: {
  advertiserUserId: string;
  campaignId: number;
  adSetId?: string | null;
  creativeId?: number | null;
  impressionId?: number | null;
  amount: number;
  currency?: string;
  reason: 'IMPRESSION' | 'CLICK';
}): Promise<{ charged: number; walletDebited: boolean }> {
  const amount = Math.max(0, Number(params.amount.toFixed(4)));
  if (amount <= 0) return { charged: 0, walletDebited: false };

  const account = await prisma.advertiserAccount.findFirst({
    where: { ownerUserId: params.advertiserUserId, status: 'APPROVED' },
    select: { id: true, currency: true },
  });

  // Legacy advertisers without an account: soft campaign spend only.
  if (!account) {
    const campaign = await prisma.adCampaign.findUnique({
      where: { id: params.campaignId },
      select: { budget: true, spent: true, currency: true },
    });
    if (!campaign) return { charged: 0, walletDebited: false };

    let charge = amount;
    if (campaign.budget > 0) {
      charge = Math.min(amount, Math.max(0, campaign.budget - campaign.spent));
    }
    if (charge <= 0) return { charged: 0, walletDebited: false };

    await prisma.$transaction([
      prisma.adCampaign.update({
        where: { id: params.campaignId },
        data: { spent: { increment: charge } },
      }),
      prisma.adSpendLedger.create({
        data: {
          campaignId: params.campaignId,
          adSetId: params.adSetId ?? null,
          creativeId: params.creativeId ?? null,
          impressionId: params.impressionId ?? null,
          advertiserId: params.advertiserUserId,
          amount: charge,
          currency: params.currency || campaign.currency,
          reason: params.reason,
        },
      }),
    ]);
    return { charged: charge, walletDebited: false };
  }

  return prisma.$transaction(async (tx) => {
    const campaign = await tx.adCampaign.findUnique({
      where: { id: params.campaignId },
      select: { budget: true, spent: true, currency: true },
    });
    if (!campaign) return { charged: 0, walletDebited: false };

    const wallet = await tx.advertiserAccount.findUnique({
      where: { id: account.id },
      select: { balance: true, currency: true },
    });
    if (!wallet) return { charged: 0, walletDebited: false };

    // Fail closed: never debit PKR wallet against a USD-labeled campaign (no FX).
    if (campaign.currency.toUpperCase() !== wallet.currency.toUpperCase()) {
      console.error(
        `[chargeAdDelivery] currency mismatch campaign=#${params.campaignId} campaign=${campaign.currency} wallet=${wallet.currency}`,
      );
      return { charged: 0, walletDebited: false };
    }

    let charge = amount;
    if (campaign.budget > 0) {
      charge = Math.min(amount, Math.max(0, campaign.budget - campaign.spent));
    }
    if (charge <= 0) return { charged: 0, walletDebited: false };

    charge = Math.min(charge, Math.max(0, wallet.balance));
    if (charge <= 0) return { charged: 0, walletDebited: false };

    // Atomic guard: only debit if balance still covers `charge` (prevents negative wallet under load).
    const debited = await tx.advertiserAccount.updateMany({
      where: { id: account.id, balance: { gte: charge } },
      data: { balance: { decrement: charge } },
    });
    if (debited.count === 0) return { charged: 0, walletDebited: false };

    await tx.adPaymentTransaction.create({
      data: {
        advertiserAccountId: account.id,
        amount: charge,
        currency: wallet.currency,
        type: 'SPEND',
        status: 'COMPLETED',
        provider: 'WALLET',
        note: `${params.reason} campaign #${params.campaignId}`,
      },
    });
    await tx.adCampaign.update({
      where: { id: params.campaignId },
      data: { spent: { increment: charge } },
    });
    await tx.adSpendLedger.create({
      data: {
        campaignId: params.campaignId,
        adSetId: params.adSetId ?? null,
        creativeId: params.creativeId ?? null,
        impressionId: params.impressionId ?? null,
        advertiserId: params.advertiserUserId,
        amount: charge,
        currency: wallet.currency,
        reason: params.reason,
      },
    });

    return { charged: charge, walletDebited: true };
  });
}

/** Sum of ledger spend for an ad set since start of UTC day (daily budget enforcement). */
export async function getAdSetSpendToday(adSetId: string): Promise<number> {
  const start = new Date();
  start.setUTCHours(0, 0, 0, 0);
  const agg = await prisma.adSpendLedger.aggregate({
    where: { adSetId, createdAt: { gte: start } },
    _sum: { amount: true },
  });
  return agg._sum.amount ?? 0;
}

/** Apply a completed top-up to the wallet + invoice/ledger rows. */
async function applyWalletTopUp(params: {
  accountId: string;
  amount: number;
  provider: PaymentProviderId | string;
  providerRef: string;
  note: string;
}) {
  const amount = Math.max(0, Number(params.amount.toFixed(2)));
  if (amount <= 0) throw new Error('Amount must be positive');

  const account = await prisma.advertiserAccount.update({
    where: { id: params.accountId },
    data: { balance: { increment: amount } },
  });

  const txn = await prisma.adPaymentTransaction.create({
    data: {
      advertiserAccountId: params.accountId,
      amount,
      currency: account.currency,
      type: 'TOP_UP',
      status: 'COMPLETED',
      provider: params.provider,
      providerRef: params.providerRef,
      note: params.note,
    },
  });

  const invoice = await prisma.adInvoice.create({
    data: {
      advertiserAccountId: params.accountId,
      amount,
      currency: account.currency,
      status: 'PAID',
      paidAt: new Date(),
      lineItems: [{ description: 'Prepaid ad credit', amount, provider: params.provider }],
    },
  });

  await prisma.adPaymentTransaction.update({
    where: { id: txn.id },
    data: { invoiceId: invoice.id },
  });

  return { account, txn, invoice };
}

/** Admin/manual prepaid top-up (bypasses payment provider). */
export async function creditAdvertiserWallet(params: {
  accountId: string;
  amount: number;
  adminUserId: string;
  note?: string;
}) {
  return applyWalletTopUp({
    accountId: params.accountId,
    amount: params.amount,
    provider: 'MANUAL',
    providerRef: params.adminUserId,
    note: params.note || 'Admin wallet credit',
  });
}

/**
 * Self-serve prepaid top-up via the configured payment provider (MOCK now, Stripe later).
 * Account must be APPROVED.
 */
export async function topUpAdvertiserWallet(params: {
  accountId: string;
  amount: number;
  initiatedByUserId: string;
  note?: string;
}) {
  const account = await prisma.advertiserAccount.findUnique({
    where: { id: params.accountId },
    select: { id: true, status: true, currency: true, balance: true },
  });
  if (!account) throw new Error('Advertiser account not found');
  if (account.status !== 'APPROVED') {
    throw new Error('Advertiser account must be approved before adding funds.');
  }

  const provider = getAdsPaymentProvider();
  const payment = await provider.createTopUp({
    accountId: account.id,
    amount: params.amount,
    currency: account.currency,
    initiatedByUserId: params.initiatedByUserId,
    note: params.note,
  });

  if (payment.status !== 'COMPLETED') {
    await prisma.adPaymentTransaction.create({
      data: {
        advertiserAccountId: account.id,
        amount: Math.max(0, Number(params.amount.toFixed(2))),
        currency: account.currency,
        type: 'TOP_UP',
        status: 'FAILED',
        provider: payment.provider,
        providerRef: payment.providerRef,
        note: params.note || `Top-up failed (${payment.provider})`,
      },
    });
    const reason =
      typeof payment.raw?.reason === 'string' ? payment.raw.reason : 'Payment provider declined the top-up.';
    throw new Error(reason);
  }

  return applyWalletTopUp({
    accountId: account.id,
    amount: payment.amount,
    provider: payment.provider,
    providerRef: payment.providerRef,
    note: params.note || `Wallet top-up via ${payment.provider}`,
  });
}
