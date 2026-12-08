# Evidence sheet — SEC-008 + NFR-002

Single place to attach/link compliance evidence. Update the **Operator run** rows after you execute the steps.

---

## SEC-008 — Backup / restore

**Requirement:** Postgres/Neon backup exists, is encrypted at rest, restore drill succeeded.

### Checklist

| # | Criterion | Status | Evidence link |
|---|-----------|--------|---------------|
| 1 | Backup procedure documented | ✅ | [`infra/README-backup-restore.md`](../README-backup-restore.md) |
| 2 | Backup exists (logical dump or Neon PITR) | ✅ (drill dump) | Restore drill used `pg_dump -Fc` from live `amana` (see log) |
| 3 | Backup encrypted (AES-256 / age / provider at-rest) | ✅ (drill) | SHA-256 of GPG AES256 ciphertext: [`sec008-encrypted-backup.sha256`](./sec008-encrypted-backup.sha256); decrypt round-trip verified `ENCRYPT_VERIFY=OK` in session notes |
| 4 | Restore to scratch DB succeeded | ✅ | [`infra/restore-drills/2026-10-18-local.log`](../restore-drills/2026-10-18-local.log) — `RESULT=PASS` |
| 5 | App/admin can read restored data | ✅ | Same log: Prisma `{ users:101, admins:1, appReadOk:true }`; admin `superadmin@platform.com` |

### SEC-008 sign-off

| Field | Value |
|-------|--------|
| Date (UTC) | 2026-10-18 |
| Result | **PASS** |
| RPO/RTO targets | See runbook (RPO ≤24h dump / ≤1h PITR; RTO ≤4h) |
| Observed RTO (local drill) | &lt; 5 minutes |

**Re-create encrypted artifact (do not commit dumps):**

```bash
# inside matching pg major version (e.g. docker exec amanah-postgres …)
pg_dump -Fc -U amana -d amana -f /tmp/amanah.dump
gpg --batch --symmetric --cipher-algo AES256 -o amanah.dump.gpg /tmp/amanah.dump
sha256sum amanah.dump.gpg | tee infra/evidence/sec008-encrypted-backup.sha256
```

---

## NFR-002 — Load test

**Requirement:** Load script stored; run at agreed concurrency; capture p95/errors; pass/fail vs thresholds.

### Agreed thresholds

| Metric | Target |
|--------|--------|
| VUs | 10 |
| Duration | 60s |
| p95 (iteration / http_req_duration) | &lt; 2000 ms |
| Error rate | &lt; 1% |

### Scripts (committed)

| File | Role |
|------|------|
| [`infra/load-tests/admin-nfr002.k6.js`](../load-tests/admin-nfr002.k6.js) | k6 |
| [`infra/load-tests/admin-nfr002.node.mjs`](../load-tests/admin-nfr002.node.mjs) | Node fallback |
| [`infra/load-tests/README.md`](../load-tests/README.md) | How to run |
| `npm run loadtest:admin` | Convenience |

Paths: admin login → MFA → dashboard → media list → auth/me.

### Operator run (fill after you execute)

```bash
# Ensure app is up (prod-like or staging), then:
export BASE_URL=http://127.0.0.1:3000   # or staging URL
export MFA_CODE="$TEST_MFA_SECRET"        # or real TOTP
export LOAD_VUS=10 LOAD_DURATION_SEC=60
npm run loadtest:admin
# or: k6 run infra/load-tests/admin-nfr002.k6.js
```

| Field | Value |
|-------|--------|
| Date (UTC) | _pending — operator run_ |
| Target env | _e.g. local / staging_ |
| Report JSON | [`infra/evidence/nfr002-load-YYYY-MM-DD.json`](./) (written by script) |
| p95 (ms) | _from report_ |
| Error rate | _from report_ |
| **Pass/fail** | _PASS if p95&lt;2000 and errRate&lt;0.01_ |

### NFR-002 sign-off

| Field | Value |
|-------|--------|
| Date | _pending_ |
| Result | _pending_ |
| Linked report | `infra/evidence/nfr002-load-*.json` |

---

## Sheet index

| Control | Artifact |
|---------|----------|
| SEC-008 | This sheet + runbook + restore log + sha256 |
| NFR-002 | This sheet + load-tests/* + evidence JSON after run |
