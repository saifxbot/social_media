/**
 * NFR-002 Node fallback when k6 is unavailable.
 * Same paths/thresholds as admin-nfr002.k6.js.
 *
 *   BASE_URL=http://localhost:3000 LOAD_VUS=10 LOAD_DURATION_SEC=60 \
 *   MFA_CODE=… node infra/load-tests/admin-nfr002.node.mjs
 *
 * Or: npm run loadtest:admin
 */
import { config } from 'dotenv';
config({ path: '.env' });
config({ path: '.env.local', override: false });

import { writeFileSync, mkdirSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const BASE = (process.env.BASE_URL || 'http://localhost:3000').replace(/\/$/, '');
const ADMIN_ID = process.env.ADMIN_ID || 'superadmin@platform.com';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'Admin@123456';
const MFA_CODE = process.env.MFA_CODE || process.env.TEST_MFA_SECRET || '123456';
const VUS = Number(process.env.LOAD_VUS || 10);
const DURATION_SEC = Number(process.env.LOAD_DURATION_SEC || 60);
const P95_MS = Number(process.env.LOAD_P95_MS || 2000);
const ERR_RATE_MAX = Number(process.env.LOAD_ERR_RATE_MAX || 0.01);

const durations = [];
let errors = 0;
let total = 0;

function percentile(sorted, p) {
  if (!sorted.length) return 0;
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[idx];
}

function sessionCookie(res) {
  if (typeof res.headers.getSetCookie === 'function') {
    const parts = res.headers.getSetCookie();
    if (parts?.length) return parts.map((c) => c.split(';')[0]).join('; ');
  }
  const raw = res.headers.get('set-cookie');
  if (!raw) return '';
  // Prefer amanah_admin_session=… if present in a single header string.
  const m = /(?:^|,\s*)?(amanah_admin_session=[^;]+)/i.exec(raw);
  return m ? m[1] : raw.split(';')[0];
}

async function oneIteration(stopAt) {
  while (Date.now() < stopAt) {
    const t0 = Date.now();
    try {
      const loginRes = await fetch(`${BASE}/api/admin/auth/login`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ identifier: ADMIN_ID, password: ADMIN_PASSWORD }),
      });
      total++;
      if (!loginRes.ok) {
        errors++;
        durations.push(Date.now() - t0);
        continue;
      }
      const login = await loginRes.json();
      if (!login.adminId) {
        errors++;
        durations.push(Date.now() - t0);
        continue;
      }

      const mfaRes = await fetch(`${BASE}/api/admin/auth/mfa`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ adminId: login.adminId, mfaCode: MFA_CODE }),
      });
      total++;
      if (!mfaRes.ok) {
        errors++;
        durations.push(Date.now() - t0);
        continue;
      }
      const cookie = sessionCookie(mfaRes);
      if (!cookie) {
        errors++;
        durations.push(Date.now() - t0);
        continue;
      }

      for (const path of [
        '/api/admin/dashboard?period=7d',
        '/api/admin/media?limit=20',
        '/api/admin/auth/me',
      ]) {
        const r = await fetch(`${BASE}${path}`, { headers: { cookie } });
        total++;
        if (!r.ok) errors++;
      }
      durations.push(Date.now() - t0);
    } catch {
      errors++;
      total++;
      durations.push(Date.now() - t0);
    }
    await new Promise((r) => setTimeout(r, 200));
  }
}

const stopAt = Date.now() + DURATION_SEC * 1000;
console.log(
  `[nfr002] BASE=${BASE} VUs=${VUS} duration=${DURATION_SEC}s thresholds p95<${P95_MS}ms err<${ERR_RATE_MAX} mfaCodeLen=${MFA_CODE.length}`,
);
await Promise.all(Array.from({ length: VUS }, () => oneIteration(stopAt)));

const sorted = [...durations].sort((a, b) => a - b);
const p95 = percentile(sorted, 95);
const errRate = total ? errors / total : 1;
const pass = p95 < P95_MS && errRate < ERR_RATE_MAX;

const report = {
  id: 'NFR-002',
  ranAt: new Date().toISOString(),
  baseUrl: BASE,
  agreed: { vus: VUS, durationSec: DURATION_SEC, p95MsMax: P95_MS, errRateMax: ERR_RATE_MAX },
  results: {
    iterations: durations.length,
    httpCalls: total,
    errors,
    errRate: Number(errRate.toFixed(4)),
    p50Ms: percentile(sorted, 50),
    p95Ms: p95,
    p99Ms: percentile(sorted, 99),
    maxMs: sorted[sorted.length - 1] || 0,
  },
  passFail: pass ? 'PASS' : 'FAIL',
};

const dir = join(dirname(fileURLToPath(import.meta.url)), '../evidence');
mkdirSync(dir, { recursive: true });
const out = join(dir, `nfr002-load-${report.ranAt.slice(0, 10)}.json`);
writeFileSync(out, JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
console.log(`[nfr002] wrote ${out}`);
console.log(`[nfr002] update infra/evidence/SEC-008-NFR-002-evidence-sheet.md with pass/fail`);
process.exit(pass ? 0 : 1);
