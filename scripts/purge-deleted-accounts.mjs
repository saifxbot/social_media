/**
 * Scheduler entrypoint for POST /api/admin/cron/purge-deleted-accounts.
 * Used by PM2 cron_restart and infra/analytics.crontab (supercronic).
 *
 * Requires:
 *   CRON_SECRET — Bearer token the route expects
 *   APP_URL | AUTH_URL | NEXTAUTH_URL | URL — app origin (default http://localhost:3000)
 */
import { config } from 'dotenv';
config({ path: '.env' });
config({ path: '.env.local', override: false });
config({ path: '.env.dev', override: false });

const secret = process.env.CRON_SECRET;
if (!secret) {
  console.error('[purge-deleted-accounts] CRON_SECRET is not set — refusing to call the cron route.');
  process.exit(1);
}

const base = (
  process.env.APP_URL ||
  process.env.AUTH_URL ||
  process.env.NEXTAUTH_URL ||
  process.env.URL ||
  'http://localhost:3000'
).replace(/\/$/, '');

const url = `${base}/api/admin/cron/purge-deleted-accounts`;

const res = await fetch(url, {
  method: 'POST',
  headers: {
    authorization: `Bearer ${secret}`,
    'content-type': 'application/json',
  },
});

const body = await res.text();
let json;
try {
  json = JSON.parse(body);
} catch {
  json = { raw: body };
}

if (!res.ok) {
  console.error(`[purge-deleted-accounts] ${res.status} from ${url}`, json);
  process.exit(1);
}

console.log(
  `[purge-deleted-accounts] ok purgedCount=${json.purgedCount ?? '?'} message=${json.message ?? ''}`,
);
