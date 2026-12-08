# Next.js Security Assessment & Upgrade Recommendation Project: Amanah

## 1. Executive Summary
The Amanah project is currently running Next.js 14.2.35, which is no longer receiving security fixes for the latest publicly disclosed vulnerabilities. Recent official security releases addressed multiple vulnerabilities affecting unsupported Next.js branches, including middleware/proxy bypass, denial-of-service conditions, cache poisoning, SSRF-related scenarios, and XSS-related fixes. Although the application appears functionally stable, it is operating outside the supported security branch.

**Executive Risk: HIGH**
**Reasoning:**
- Unsupported security branch
- Publicly disclosed vulnerabilities
- Authentication relies on Middleware
- Administrative routes protected through Middleware
- Production deployment

---

## 2. Environment Overview
**Current Stack:**
- Next.js 14.2.35
- App Router
- Middleware
- Route Handlers
- `next/image`
- Server / Client Components

*This assessment evaluates framework-related security exposure only and is not a penetration test.*

---

## 3. Security Status
Official Next.js security releases indicate that multiple vulnerabilities affecting Next.js 13.x and 14.x have been patched. Supported fixes begin from 15.5.18+, with additional fixes released in 15.5.21. Active support currently continues in 16.2.11. Remaining on 14.2.35 places the project outside the actively maintained security branch.

---

## 4. Risk Assessment
- **Middleware / Proxy bypass** — Potentially Critical if authorization depends solely on Middleware.
- **RSC / Server Function DoS** — High.
- **CSP Nonce Validation** — High.
- **Cache Poisoning** — Medium.
- **Image Optimization DoS** — Medium.
- **WebSocket Upgrade Review** — Medium (if WebSockets are used).

---

## 5. Upgrade Benefits
- Continued official security support
- Better long-term framework stability
- Future React compatibility
- Ongoing bug fixes
- Easier migration path to Next.js 16

---

## 6. Upgrade Plan

### Phase 1 – Preparation
- Create a dedicated Security PR / work plan.
- Keep feature work separate.
- Prepare production-like staging environment.
- Establish baseline tests.

### Phase 2 – Upgrade
- Upgrade Next.js to **15.5.21**.
- Upgrade compatible packages only (`eslint-config-next`, etc.).
- Review React compatibility before upgrading React (`react` / `react-dom` 18.3.1 vs 19).
- Regenerate the lockfile.
- Resolve breaking changes involving `cookies()`, `headers()`, `params`, and Route Handlers.

### Phase 3 – Security Hardening
- Validate authorization inside every sensitive Route Handler and Server Action.
- Restrict remote image sources in `next.config.js`.
- Review Cache-Control configuration.
- Review CDN behavior.
- Apply rate limiting.
- Monitor abnormal resource usage.

### Phase 4 – Validation
- Verify Build, Authentication, OAuth, Feed, Posts, Admin, Messaging, Uploads, and `next/image`.
- Deploy Canary, monitor, then release to production.

---

## 7. Compatibility Checklist
- [x] Authentication
- [x] Middleware
- [x] Route Handlers
- [x] Server Actions
- [x] OAuth
- [x] Cookies
- [x] Headers
- [x] Dynamic Routes
- [x] `next/image`
- [x] File Uploads
- [x] Admin Dashboard

---

## 8. Rollback Plan
- Keep the current production image available.
- Deploy using Canary.
- Monitor for at least 30 minutes.
- Roll back immediately if Login fails, Admin becomes unavailable, 5xx errors increase, CPU usage spikes, or authorization failures are detected.

---

## 9. Final Recommendation
Approve a dedicated Security Upgrade Pull Request targeting **Next.js 15.5.21**. The PR should contain security-related changes only, without introducing new application features. After production validation and stabilization, schedule a separate migration to Next.js 16.2.11.

---

## 10. References
- Next.js May 2026 Security Release
- Next.js July 2026 Security Release
- Next.js Security Update (December 2025)
