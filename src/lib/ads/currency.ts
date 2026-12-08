import 'server-only';
import prisma from '@/lib/prisma/prisma';
import { isSupportedCurrency } from '@/lib/formatPrice';
import { getAdvertiserAccess } from '@/lib/ads/advertiserAccount';

/** Normalize ISO currency codes used by ads wallet + budgets. */
export function normalizeAdsCurrency(code: string | null | undefined): string {
  const c = (code || 'USD').trim().toUpperCase();
  return isSupportedCurrency(c) ? c : 'USD';
}

/** Account wallet currency for this user (owner or teammate). */
export async function getBillingCurrencyForUser(userId: string): Promise<string> {
  const access = await getAdvertiserAccess(userId);
  return normalizeAdsCurrency(access?.currency);
}

/**
 * Currency may only change when the prepaid wallet is empty.
 * We do not convert balances — mixing PKR top-ups with USD budgets would over/under-charge.
 */
export async function assertAccountCurrencyChangeAllowed(accountId: string): Promise<void> {
  const account = await prisma.advertiserAccount.findUnique({
    where: { id: accountId },
    select: { balance: true },
  });
  if (!account) throw new Error('Advertiser account not found');
  if (Math.abs(account.balance) > 0.0001) {
    throw new Error(
      'Empty the wallet (balance must be 0) before changing currency. Funds are not converted between currencies.',
    );
  }
}

/** Keep every campaign / ad set under this owner on the same currency as the wallet. */
export async function syncOwnerCampaignCurrencies(ownerUserId: string, currency: string) {
  const code = normalizeAdsCurrency(currency);
  const campaigns = await prisma.adCampaign.findMany({
    where: { advertiserId: ownerUserId },
    select: { id: true },
  });
  const campaignIds = campaigns.map((c) => c.id);

  await prisma.$transaction([
    prisma.adCampaign.updateMany({
      where: { advertiserId: ownerUserId },
      data: { currency: code },
    }),
    ...(campaignIds.length
      ? [
          prisma.adSet.updateMany({
            where: { campaignId: { in: campaignIds } },
            data: { currency: code },
          }),
        ]
      : []),
  ]);
}
