/**
 * Scheduler entrypoint for POST /api/admin/cron/expire-suspensions.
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
  console.error('[expire-suspensions] CRON_SECRET is not set — refusing to call the cron route.');
  process.exit(1);
}

const base = (
  process.env.APP_URL ||
  process.env.AUTH_URL ||
  process.env.NEXTAUTH_URL ||
  process.env.URL ||
  'http://localhost:3000'
).replace(/\/$/, '');

const url = `${base}/api/admin/cron/expire-suspensions`;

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
  console.error(`[expire-suspensions] ${res.status} from ${url}`, json);
  process.exit(1);
}

console.log(
  `[expire-suspensions] ok restoredCount=${json.restoredCount ?? '?'} message=${json.message ?? ''}`,
);
