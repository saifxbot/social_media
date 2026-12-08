/**
 * backfill-ad-campaign-currency.ts
 *
 * Fixes campaigns/ad sets created before commit 4033665 (Aug 7 2026), which
 * could be persisted with a client-form default currency ('PKR') that never
 * matched the advertiser's actual wallet currency (AdvertiserAccount.currency,
 * default 'USD'). Since that commit, src/lib/ads/delivery/eligibility.ts
 * silently excludes any ad whose campaign/ad-set currency doesn't match the
 * wallet currency — so drifted rows stop serving even with status=ACTIVE and
 * a funded wallet.
 *
 * This runs the same self-heal (`syncOwnerCampaignCurrencies`) that already
 * fires when an advertiser opens their Ads Manager account page, but does it
 * up front for every advertiser account, so drifted campaigns don't sit
 * unserved until someone happens to load that page.
 *
 * Usage:
 *   npx tsx scripts/backfill-ad-campaign-currency.ts [--dry-run]
 */
import { loadEnvConfig } from '@next/env';
loadEnvConfig(process.cwd());

async function main() {
  const dryRun = process.argv.includes('--dry-run');

  // Import the Prisma client directly rather than via src/lib/ads/currency.ts —
  // that module is marked 'server-only', which throws when required outside
  // Next's server runtime (as happens under a plain tsx/node script).
  const { default: prisma } = await import('../src/lib/prisma/prisma');

  const accounts = await prisma.advertiserAccount.findMany({
    select: { id: true, ownerUserId: true, currency: true },
  });

  let mismatched = 0;
  let healed = 0;

  for (const account of accounts) {
    const campaigns = await prisma.adCampaign.findMany({
      where: { advertiserId: account.ownerUserId },
      select: { id: true, currency: true },
    });
    const drifted = campaigns.filter(
      (c) => c.currency.toUpperCase() !== account.currency.toUpperCase(),
    );
    if (drifted.length === 0) continue;

    mismatched += drifted.length;
    console.log(
      `advertiser ${account.ownerUserId}: wallet=${account.currency}, ` +
        `${drifted.length} campaign(s) drifted (${drifted.map((c) => `#${c.id}:${c.currency}`).join(', ')})`,
    );

    if (!dryRun) {
      // Same logic as syncOwnerCampaignCurrencies() in src/lib/ads/currency.ts.
      const campaignIds = campaigns.map((c) => c.id);
      await prisma.$transaction([
        prisma.adCampaign.updateMany({
          where: { advertiserId: account.ownerUserId },
          data: { currency: account.currency },
        }),
        ...(campaignIds.length
          ? [
              prisma.adSet.updateMany({
                where: { campaignId: { in: campaignIds } },
                data: { currency: account.currency },
              }),
            ]
          : []),
      ]);
      healed += drifted.length;
    }
  }

  console.log(
    dryRun
      ? `\nDry run: ${mismatched} campaign(s) across ${accounts.length} account(s) would be healed.`
      : `\nHealed ${healed} campaign(s) across ${accounts.length} account(s).`,
  );
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => process.exit(0));
