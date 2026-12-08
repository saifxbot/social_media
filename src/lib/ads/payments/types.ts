/**
 * Payment provider interface for advertiser wallet top-ups.
 * MVP: MockPaymentProvider. Later: StripePaymentProvider (same shape).
 */

export type PaymentProviderId = 'MOCK' | 'STRIPE' | 'MANUAL';

export type TopUpRequest = {
  accountId: string;
  amount: number;
  currency: string;
  /** User initiating the top-up (advertiser owner/editor). */
  initiatedByUserId: string;
  note?: string;
};

export type TopUpResult = {
  provider: PaymentProviderId;
  /** External/mock charge id — stored as AdPaymentTransaction.providerRef */
  providerRef: string;
  amount: number;
  currency: string;
  /** Always COMPLETED for mock; real gateways may return PENDING. */
  status: 'PENDING' | 'COMPLETED' | 'FAILED';
  raw?: Record<string, unknown>;
};

export interface AdsPaymentProvider {
  readonly id: PaymentProviderId;
  /**
   * Authorize / capture a prepaid wallet top-up.
   * Must not mutate the wallet itself — callers credit via billing helpers.
   */
  createTopUp(request: TopUpRequest): Promise<TopUpResult>;
}
