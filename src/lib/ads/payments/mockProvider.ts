import { randomBytes } from 'crypto';
import type { AdsPaymentProvider, TopUpRequest, TopUpResult } from './types';

/**
 * Dev / MVP payment provider — always succeeds instantly.
 * Swap to Stripe (or another gateway) via ADS_PAYMENT_PROVIDER without changing callers.
 */
export class MockPaymentProvider implements AdsPaymentProvider {
  readonly id = 'MOCK' as const;

  async createTopUp(request: TopUpRequest): Promise<TopUpResult> {
    const amount = Math.max(0, Number(request.amount.toFixed(2)));
    if (amount <= 0) {
      return {
        provider: this.id,
        providerRef: `mock_fail_${Date.now()}`,
        amount,
        currency: request.currency,
        status: 'FAILED',
        raw: { reason: 'Amount must be positive' },
      };
    }

    // Soft caps so mock abuse doesn't create absurd balances in shared envs.
    const maxMockTopUp = Number(process.env.ADS_MOCK_TOPUP_MAX || 50_000);
    if (amount > maxMockTopUp) {
      return {
        provider: this.id,
        providerRef: `mock_fail_${Date.now()}`,
        amount,
        currency: request.currency,
        status: 'FAILED',
        raw: { reason: `Mock top-up max is ${maxMockTopUp}` },
      };
    }

    const providerRef = `mock_${randomBytes(8).toString('hex')}`;
    return {
      provider: this.id,
      providerRef,
      amount,
      currency: request.currency,
      status: 'COMPLETED',
      raw: {
        mode: 'mock',
        initiatedByUserId: request.initiatedByUserId,
        note: request.note ?? null,
        simulatedAt: new Date().toISOString(),
      },
    };
  }
}
