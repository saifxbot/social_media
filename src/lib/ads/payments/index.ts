import { MockPaymentProvider } from './mockProvider';
import type { AdsPaymentProvider, PaymentProviderId } from './types';

export type { AdsPaymentProvider, PaymentProviderId, TopUpRequest, TopUpResult } from './types';

/**
 * Active provider from env.
 * - MOCK (default): instant fake charges — use until a real gateway is chosen
 * - STRIPE: reserved; throws until implemented
 * - MANUAL: admin-only credits (no self-serve provider)
 */
export function getAdsPaymentProvider(): AdsPaymentProvider {
  const raw = (process.env.ADS_PAYMENT_PROVIDER || 'MOCK').toUpperCase();
  const id = raw as PaymentProviderId;

  if (id === 'STRIPE') {
    throw new Error(
      'Stripe payment provider is not wired yet. Set ADS_PAYMENT_PROVIDER=MOCK for now.',
    );
  }

  if (id === 'MANUAL') {
    throw new Error(
      'Self-serve top-up disabled (ADS_PAYMENT_PROVIDER=MANUAL). Use admin credit instead.',
    );
  }

  return new MockPaymentProvider();
}

export function getConfiguredPaymentProviderId(): PaymentProviderId {
  const raw = (process.env.ADS_PAYMENT_PROVIDER || 'MOCK').toUpperCase();
  if (raw === 'STRIPE' || raw === 'MANUAL' || raw === 'MOCK') return raw;
  return 'MOCK';
}
