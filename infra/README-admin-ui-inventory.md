# Admin UI inventory — SPA vs legacy `/admin/dashboard/*`

Canonical UI: **SPA** at `/admin` (`src/app/admin/page.tsx` + `DashboardLayout` client views).  
Legacy App Router tree: `/admin/dashboard/*` (and mistaken bare `/dashboard/*` links).

## Overlap table

| Capability | SPA view id (`/admin?view=…`) | Legacy route | Disposition |
|------------|-------------------------------|--------------|-------------|
| Executive dashboard | `dashboard` (default) | `/admin/dashboard` | **Redirect → SPA** |
| Channel requests | `channel-reviews` | `/admin/dashboard/channel-requests` | **Redirect → SPA** |
| Business pages | `business-pages` | `/admin/dashboard/business-pages` | **Redirect → SPA** (page module still imported by SPA) |
| Ad reviews | `ads-reviews` | `/admin/dashboard/ads-reviews` | **Redirect → SPA** |
| Ad analytics | _(tab)_ `ads-reviews&tab=analytics` | `/admin/dashboard/ads-analytics` | **Redirect → SPA** (was wrongly `/dashboard/ads-reviews?tab=analytics`) |
| Advertisers | `ads-advertisers` | `/admin/dashboard/ads-advertisers` | **Redirect → SPA** (page module still imported by SPA) |
| Administrators | `administrators` | `/admin/dashboard/admin-users` | **Redirect → SPA** |
| Sessions | `sessions` | `/admin/dashboard/sessions` | **Redirect → SPA** |
| Audit logs | `audit` | `/admin/dashboard/audit-logs` | **Redirect → SPA** |
| MFA setup | _(none in SPA)_ | `/admin/dashboard/mfa-setup` | **Keep page** (only non-SPA surface) |
| Users / content / moderation / appeals / media / settings | SPA-only views | — | SPA only |

SPA-only (no legacy page): `users`, `content`, `moderation`, `review`, `appeals`, `media`, `settings`.

## Bare `/dashboard/*` dead ends

Legacy layout/nav used `/dashboard/...` and `/login` (missing `/admin` prefix). Those are redirected to the SPA / admin login (see `next.config.js`).

## How redirects are applied

`next.config.js` → `redirects()` (temporary, `permanent: false`).  
SPA reads `?view=` and preserves `?tab=` for ad reviews.

## Dead shells removed (2026-10-19)

Deleted unused legacy route pages after SPA redirects:

- `/admin/dashboard/page.tsx`
- `ads-analytics`, `ads-reviews`, `channel-requests`, `admin-users`, `sessions`, `audit-logs`
- Moved SPA-imported UIs to components: `components/ads/AdminAdvertisersPage.tsx`, `components/pages/BusinessPagesReviewPage.tsx`

**Kept:** `/admin/dashboard/mfa-setup` (+ slim layout with **no** `/api/admin/auth/me` consumer — the old layout expected a flat `{ name, role, permissions }` payload that `auth/me` does not return).
