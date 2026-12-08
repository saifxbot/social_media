/** Scheduler entrypoint for the authenticated schema drift check. */
import { config } from 'dotenv';
config({ path: '.env' });
config({ path: '.env.local', override: false });
config({ path: '.env.dev', override: false });

const secret = process.env.CRON_SECRET;
if (!secret) {
  console.error('[schema-drift] CRON_SECRET is not set');
  process.exit(1);
}

const base = (
  process.env.APP_URL ||
  process.env.AUTH_URL ||
  process.env.NEXTAUTH_URL ||
  'http://localhost:3000'
).replace(/\/$/, '');
const response = await fetch(`${base}/api/admin/cron/check-schema-drift`, {
  method: 'POST',
  headers: { authorization: `Bearer ${secret}` },
  signal: AbortSignal.timeout(25_000),
});
if (!response.ok) {
  console.error(`[schema-drift] Check failed with HTTP ${response.status}`);
  process.exit(1);
}
const result = await response.json();
console.log(
  `[schema-drift] clickhouse=${result.clickhouseAvailable} kafka=${result.kafkaAvailable} messages=${result.kafkaMessagesChecked} findings=${result.findingCount}`,
);
