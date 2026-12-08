import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getServerUser } from '@/lib/getServerUser';
import { getAdvertiserAccess } from '@/lib/ads/advertiserAccount';
import { topUpAdvertiserWallet } from '@/lib/ads/billing';
import { getConfiguredPaymentProviderId } from '@/lib/ads/payments';

export const dynamic = 'force-dynamic';

const bodySchema = z.object({
  amount: z.number().positive().max(50_000),
  note: z.string().max(200).optional(),
});

/**
 * POST /api/ads-manager/account/top-up
 * Self-serve prepaid wallet credit via ADS_PAYMENT_PROVIDER (default MOCK).
 */
export async function POST(request: NextRequest) {
  const [user] = await getServerUser();
  if (!user) return NextResponse.json({}, { status: 401 });

  try {
    const access = await getAdvertiserAccess(user.id);
    if (!access) {
      return NextResponse.json({ error: 'Create an advertiser account first.' }, { status: 404 });
    }
    if (access.status !== 'APPROVED') {
      return NextResponse.json(
        { error: 'Account must be approved before adding funds.' },
        { status: 403 },
      );
    }
    if (access.role !== 'OWNER') {
      return NextResponse.json(
        { error: 'Only the account owner can add funds.' },
        { status: 403 },
      );
    }

    const body = bodySchema.parse(await request.json());
    const result = await topUpAdvertiserWallet({
      accountId: access.accountId,
      amount: body.amount,
      initiatedByUserId: user.id,
      note: body.note,
    });

    return NextResponse.json({
      balance: result.account.balance,
      currency: result.account.currency,
      provider: getConfiguredPaymentProviderId(),
      transaction: result.txn,
      invoice: result.invoice,
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: error.issues[0]?.message ?? 'Invalid body' },
        { status: 422 },
      );
    }
    const message = error instanceof Error ? error.message : 'Top-up failed.';
    console.error('[POST /api/ads-manager/account/top-up]', error);
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

/** GET — which payment provider is active (for UI badges). */
export async function GET() {
  const [user] = await getServerUser();
  if (!user) return NextResponse.json({}, { status: 401 });

  const provider = getConfiguredPaymentProviderId();
  return NextResponse.json({
    provider,
    mock: provider === 'MOCK',
    selfServeEnabled: provider === 'MOCK' || provider === 'STRIPE',
  });
}
