# Admin load tests (NFR-002)

## Agreed thresholds

| Metric | Target |
|--------|--------|
| Concurrent VUs | **10** |
| Duration | **60s** |
| `http_req_duration` / iteration p95 | **&lt; 2000 ms** |
| Error rate | **&lt; 1%** |

Paths exercised: admin login → MFA → `GET /api/admin/dashboard` → `GET /api/admin/media` → `GET /api/admin/auth/me`.

## Run with k6

```bash
BASE_URL=http://localhost:3000 \
ADMIN_ID=superadmin@platform.com \
ADMIN_PASSWORD='Admin@123456' \
MFA_CODE="${TEST_MFA_SECRET:-123456}" \
k6 run infra/load-tests/admin-nfr002.k6.js
```

## Run without k6 (Node fallback)

```bash
npm run loadtest:admin
# or
BASE_URL=http://localhost:3000 MFA_CODE=123457 LOAD_VUS=10 LOAD_DURATION_SEC=60 \
  node infra/load-tests/admin-nfr002.node.mjs
```

Report JSON lands in `infra/evidence/nfr002-load-YYYY-MM-DD.json` and is linked from the evidence sheet.
