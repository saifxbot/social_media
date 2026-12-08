# Expire-suspensions cron

Auto-restores users whose temporary suspension window (`User.suspendedUntil`) has passed.

## Endpoint

| | |
|---|---|
| Method / path | `POST /api/admin/cron/expire-suspensions` |
| Auth (scheduler) | `Authorization: Bearer $CRON_SECRET` |
| Auth (manual) | Admin session with `users.restore` permission (no Bearer needed) |

Without a matching `CRON_SECRET` Bearer token, the route falls back to admin RBAC and returns `401`/`403` for anonymous callers.

## Schedule

| Environment | Mechanism | Cron expression | Meaning |
|-------------|-----------|-----------------|---------|
| PM2 host | `ecosystem.config.js` → app `expire-suspensions` | `5 * * * *` | Minute 5 of every hour |
| Docker Compose (`analytics-scheduler`) | `infra/analytics.crontab` via supercronic | `5 * * * *` | Same (container `TZ=UTC`) |

Entrypoint script (both paths): `scripts/expire-suspensions.mjs`  
Manual one-shot: `npm run cron:expire-suspensions`

## Required environment

| Variable | Required | Purpose |
|----------|----------|---------|
| `CRON_SECRET` | Yes | Shared secret; must match the Bearer value the API checks |
| `APP_URL` | Recommended | Origin the script POSTs to (no trailing slash) |
| `AUTH_URL` / `NEXTAUTH_URL` / `URL` | Fallback | Used if `APP_URL` is unset |
| Default origin | — | `http://localhost:3000` if none of the above are set |

Docker Compose (`infra/docker-compose.dev.yml`) sets `APP_URL` to `http://web:3000` by default so the scheduler container can reach the `web` service on the internal network. Put `CRON_SECRET` in `.env.dev` (or the host `.env` used by PM2).

Generate a secret:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

## Auth header (scheduler)

```http
POST /api/admin/cron/expire-suspensions HTTP/1.1
Host: <app-host>
Authorization: Bearer <CRON_SECRET>
Content-Type: application/json
```

Equivalent curl:

```bash
curl -sS -X POST "$APP_URL/api/admin/cron/expire-suspensions" \
  -H "Authorization: Bearer $CRON_SECRET" \
  -H "Content-Type: application/json"
```

## Expected behavior

1. Selects users with `moderationStatus = SUSPENDED` and `suspendedUntil <= now`.
2. If none: `{ success: true, restoredCount: 0, message: "No expired suspensions found." }` (`200`).
3. If any:
   - Sets `moderationStatus = ACTIVE`, clears `suspendedUntil`, writes a short `moderationNote`.
   - Syncs the sanction/sign-out cache for each restored user.
   - Writes an `auditLog` row per user (`adminId: SYSTEM_CRON`, action `AUTO_RESTORE_EXPIRED_SUSPENSION`).
   - Returns `{ success: true, restoredCount, restoredUserIds, message }` (`200`).
4. Script exits `0` on HTTP success and prints `restoredCount`; exits `1` if `CRON_SECRET` is missing or the HTTP status is not OK.

Users remain suspended until this job runs after `suspendedUntil` — at most about one hour with the current schedule (plus clock skew).

## Ops checklist

1. Set `CRON_SECRET` on the app **and** the scheduler process/container.
2. Confirm `APP_URL` points at a reachable Next.js instance.
3. PM2: `pm2 startOrReload ecosystem.config.js` (ensure `expire-suspensions` is listed).
4. Compose: recreate `analytics-scheduler` after crontab/env changes; it depends on healthy `web`.
5. Smoke-test: `npm run cron:expire-suspensions` and check logs / a user whose `suspendedUntil` is in the past.
