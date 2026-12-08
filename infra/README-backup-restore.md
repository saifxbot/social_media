# Backup & restore runbook (Postgres / Neon)

SEC-008 style ops guide: how we back up Amanah’s primary Postgres, encrypt backups at rest, restore, and what RPO/RTO to expect.

## Scope

| In scope | Out of scope (separate runbooks) |
|----------|----------------------------------|
| Primary app DB (`DATABASE_URL` — Prisma / Postgres or Neon) | ClickHouse analytics volumes |
| Encrypted off-host dump copies | Redis / Qdrant / object storage (Bunny, HostBrr, R2) |
| Scratch restore drills | Full multi-region failover |

Media binaries are **not** in the DB dump. After a DB-only restore, CDN / HostBrr paths must still resolve or uploads will 404 until media is restored separately.

---

## RPO / RTO targets

| Metric | Target (production) | Notes |
|--------|---------------------|--------|
| **RPO** (max data loss) | **≤ 24 hours** for file dumps; **≤ 1 hour** if Neon PITR / continuous WAL is enabled | File dump cadence drives dump-only RPO |
| **RTO** (time to usable DB) | **≤ 4 hours** for restore to a known-good instance + app point-at-scratch verification | Large DB dumps may need longer; record actuals in the drill log |

Staging / local drills use the same procedure; RTO is usually minutes.

---

## Backup

### A. Managed Neon (preferred for hosted prod)

1. Neon console → project → **Branches** / **Restore** (PITR).
2. Confirm PITR retention matches the RPO target (e.g. ≥ 24h history).
3. Optional: schedule a daily logical dump as a second copy (section B) to encrypted object storage — defense in depth if the Neon project is deleted.

Neon encrypts data at rest (provider-managed). Treat connection strings and dump files as secrets.

### B. Self-hosted / Docker Postgres (and dump copies from Neon)

Logical dump (custom format, compressed):

```bash
export PGPASSWORD='…'   # or use a URL with percent-encoded password
STAMP=$(date -u +%Y%m%dT%H%M%SZ)
OUT="amanah-pg-${STAMP}.dump"

pg_dump -Fc -h "$PGHOST" -U "$PGUSER" -d "$PGDATABASE" -f "$OUT"
```

**`pg_dump` must be the same major version as the server** (or newer). If the host client is older (e.g. 16 vs server 18), run dump/restore inside the Postgres container:

```bash
docker exec -e PGPASSWORD="$PGPASSWORD" amanah-postgres \
  pg_dump -Fc -U amana -d amana -f /tmp/amanah.dump
docker cp amanah-postgres:/tmp/amanah.dump "./amanah-pg-${STAMP}.dump"
```

From discrete env vars (password may contain `@` — do not embed raw `@` in a URL without encoding):

```bash
pg_dump -Fc -h localhost -U amana -d amana -f "amanah-pg-$(date -u +%Y%m%dT%H%M%SZ).dump"
```

### Encryption at rest (dump files)

Encrypt before shipping off-box. Prefer age or GPG; store the private key in a secrets manager, not the app repo.

```bash
# age (recommended)
age -r "$AGE_RECIPIENT" -o "${OUT}.age" "$OUT"
shred -u "$OUT"   # or rm after verifying the .age file

# decrypt later
age -d -i "$AGE_IDENTITY_FILE" -o "$OUT" "${OUT}.age"
```

Upload `${OUT}.age` to encrypted object storage (S3/GCS/R2 bucket with SSE + restricted IAM). Keep at least **7 daily** and **4 weekly** copies for production.

---

## Restore

### 1. Prepare a scratch database (never restore over prod on the first try)

```bash
# Local / Docker example
createdb -h localhost -U amana amana_restore_drill
# or: psql -h localhost -U amana -d postgres -c 'CREATE DATABASE amana_restore_drill;'
```

Neon: create a **new branch** from a PITR timestamp, or create an empty DB and `pg_restore` into it.

### 2. Decrypt (if applicable) then restore

```bash
age -d -i "$AGE_IDENTITY_FILE" -o amanah-pg.dump amanah-pg-….dump.age

pg_restore -h localhost -U amana -d amana_restore_drill --no-owner --no-acl -v amanah-pg.dump
# Exit code 1 with only "errors ignored on restore" warnings can still be OK — check row counts.
```

### 3. Point a throwaway app / Prisma at the scratch DB

```bash
DATABASE_URL="postgresql://USER:PASS@HOST:5432/amana_restore_drill?schema=public" \
  npx prisma migrate status
```

Smoke checks (read-only):

```bash
psql -h localhost -U amana -d amana_restore_drill -c 'SELECT COUNT(*) AS users FROM "User";'
psql -h localhost -U amana -d amana_restore_drill -c 'SELECT id, email, "adminRole" FROM "User" WHERE "adminRole" IS NOT NULL LIMIT 5;'
psql -h localhost -U amana -d amana_restore_drill -c 'SELECT COUNT(*) AS videos FROM "Video";'
psql -h localhost -U amana -d amana_restore_drill -c 'SELECT COUNT(*) AS transcodes FROM "VideoTranscode";'
```

App/admin: start Next with the scratch `DATABASE_URL` (or a second PM2 app on another port), open `/admin/login`, confirm dashboard / media list load without 500s.

### 4. Promote (production only, after a successful scratch verify)

1. Take a final prod dump.
2. Restore into the failover instance **or** swap Neon branch / connection string.
3. Update `DATABASE_URL` on app + workers; rolling restart.
4. Confirm writes (create a harmless audit or health row).
5. Keep the pre-cutover dump encrypted for ≥ 30 days.

### 5. Tear down scratch

```bash
dropdb -h localhost -U amana amana_restore_drill
```

---

## Restore drill log

Record every drill here (or append a dated section). **Do not** paste connection secrets.

| Date (UTC) | Operator | Source | Scratch target | Result | Notes |
|------------|----------|--------|----------------|--------|-------|
| _(see below)_ | | | | | |

### Drill: 2026-10-18

| Field | Value |
|-------|--------|
| Date (UTC) | 2026-10-18T20:54:44Z |
| Operator | local restore drill (agent-assisted) |
| Source | Live Postgres `amana` in Docker `amanah-postgres` (`pg_dump` **18** inside the container — host `pg_dump` 16 fails with version mismatch) |
| Scratch target | `amana_restore_drill` on `localhost:5432` |
| Encryption | N/A for local drill (plaintext dump on disk, deleted after); production dumps must use age/GPG per above |
| Verify | psql counts: `User`=101, admin=`superadmin@platform.com` SUPER_ADMIN, `Video`/`VideoTranscode`=0, `AuditLog`=1; Prisma scratch URL `{ users:101, admins:1, appReadOk:true }` |
| **Result** | **PASS** — signed off; log: `infra/restore-drills/2026-10-18-local.log` |
| RTO observed | &lt; 5 minutes (local ~383KB dump) |

---

## Checklist (before signing off a drill)

- [ ] Dump created (or Neon PITR branch chosen)
- [ ] Scratch DB restored without using production connection string for writes
- [ ] App or Prisma/psql can **read** core tables (users, admin roles, videos)
- [ ] Dump artifact encrypted or deleted; scratch DB dropped or retained only in a locked project
- [ ] This runbook table updated with date + PASS/FAIL
