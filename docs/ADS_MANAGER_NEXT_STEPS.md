# Ads Manager — What to do next

Working plan aligned with the Ad Management Center roadmap and the current Facebook-style clone direction.

## Money model (locked for MVP)

| Layer | Meaning | Amanah today |
|-------|---------|--------------|
| **Funds** | Can we pay? | Prepaid `AdvertiserAccount.balance` |
| **Currency** | One unit for wallet + budgets | `AdvertiserAccount.currency` only (no FX). Campaign/ad-set currency is forced to match. |
| **Budget** | How much may we spend? | Daily on ad set; optional lifetime on campaign |
| **Charge** | When money leaves | On impression / click delivery |

Budgets are **not** charged at create or publish. Publish = content review + billing *readiness* check.

Changing wallet currency requires **balance = 0** (amounts are never converted).
Payment provider is abstracted:

- `ADS_PAYMENT_PROVIDER=MOCK` (default) — self-serve top-up via mock gateway
- `MANUAL` — admin credit only
- `STRIPE` — reserved; implement `StripePaymentProvider` later behind the same interface

Code: `src/lib/ads/payments/*`, `topUpAdvertiserWallet` in `src/lib/ads/billing.ts`, `POST /api/ads-manager/account/top-up`.

---

## Status vs roadmap phases

| Phase | Status | Notes |
|-------|--------|--------|
| **0** Foundations | Partial | Schema live; gateway = MOCK for now; policy rules exist in review |
| **1** Advertiser identity | Done (MVP) | KYC + admin approve + roles |
| **2** Campaign creation | Done (MVP) | Wizard: objective → budget → audience → creative → review |
| **3** Budget & billing | MVP mock | Prepaid wallet, mock top-up, ledger, invoices; **no real gateway** |
| **4** Compliance / review | Done (MVP) | Admin queue before ACTIVE (human review only) |
| **5** Serving + impressions/clicks | Done (MVP) | Feed/sidebar serve; Postgres charge; Kafka analytics events |
| **6** Conversions | Partial | Pixel + last-click style attribution |
| **7** Reporting | Partial | Campaign performance + admin analytics |
| **8** Hardening | Todo | Load test, payment security when Stripe lands |
| **9+** Fast follows | Later | Lookalike, carousel, advanced auction |

---

## Do next (priority order)

### Now / this sprint

1. **Use mock payments end-to-end**
   - Approve advertiser → Add funds on Account (mock) → create campaign → review shows wallet → admin approve ads → serve & spend
2. **Keep daily ≠ lifetime**
   - Daily budget → ad set only
   - Lifetime → optional campaign `budget` (`0` = unlimited)
3. **Kafka only for analytics events** (no app → ClickHouse writes); wire ClickHouse sync later
4. **Content policy** — human reviewers enforce Islamic platform rules in the admin queue

### Next (still MVP)

5. **Publish gate (optional hard block)** — refuse submit when wallet = 0 (UI already warns)
6. **Real payment gateway** — implement Stripe (or chosen provider) as `AdsPaymentProvider`; set `ADS_PAYMENT_PROVIDER=STRIPE`
7. **Payment method on file** UI (Facebook Billing clone) once gateway exists
8. **Even pacing / daily budget** race hardening under concurrent impressions

### After soft launch

9. Attribution polish, advertiser reporting export
10. Lookalike / custom audiences, more formats, advanced bidding

---

## Facebook Ad Manager mapping

| Facebook | Amanah |
|----------|--------|
| Payment method / credits | Prepaid wallet + mock (then Stripe) top-up |
| Daily / lifetime budget | Ad set daily + optional campaign lifetime |
| Publish billing confirmation | Review step Billing panel (readiness, not charge) |
| Charge as ads run | `chargeAdDelivery` on impression/click |
| Ad review | Admin review queue before ACTIVE |

---

## Env

```bash
ADS_PAYMENT_PROVIDER=MOCK   # MOCK | MANUAL | STRIPE
ADS_MOCK_TOPUP_MAX=50000    # soft cap for mock top-ups
```
