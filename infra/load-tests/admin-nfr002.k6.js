/**
 * NFR-002 load test — admin login + MFA + dashboard + key admin reads.
 *
 * Agreed targets (prod-like / staging):
 *   - VUs: 10 (env LOAD_VUS)
 *   - Duration: 60s (env LOAD_DURATION)
 *   - http_req_failed < 1%
 *   - http_req_duration p95 < 2000ms
 *
 * Usage:
 *   BASE_URL=http://localhost:3000 \
 *   ADMIN_ID=superadmin@platform.com \
 *   ADMIN_PASSWORD='…' \
 *   MFA_CODE=123456 \
 *   k6 run infra/load-tests/admin-nfr002.k6.js
 *
 * Node fallback (no k6 binary): npm run loadtest:admin
 */
import http from 'k6/http';
import { check, sleep, group } from 'k6';
import { Trend, Rate } from 'k6/metrics';

const BASE = (__ENV.BASE_URL || 'http://localhost:3000').replace(/\/$/, '');
const ADMIN_ID = __ENV.ADMIN_ID || 'superadmin@platform.com';
const ADMIN_PASSWORD = __ENV.ADMIN_PASSWORD || 'Admin@123456';
const MFA_CODE = __ENV.MFA_CODE || '123456';

const dashboardTrend = new Trend('admin_dashboard_ms');
const mediaTrend = new Trend('admin_media_ms');
const errorRate = new Rate('admin_errors');

export const options = {
  vus: Number(__ENV.LOAD_VUS || 10),
  duration: __ENV.LOAD_DURATION || '60s',
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<2000'],
    admin_errors: ['rate<0.01'],
  },
};

function cookieHeader(res) {
  const raw = res.headers['Set-Cookie'] || res.headers['set-cookie'];
  if (!raw) return '';
  const parts = Array.isArray(raw) ? raw : [raw];
  return parts.map((c) => String(c).split(';')[0]).join('; ');
}

export default function () {
  let jarCookie = '';

  group('admin_login_mfa', () => {
    const login = http.post(
      `${BASE}/api/admin/auth/login`,
      JSON.stringify({ identifier: ADMIN_ID, password: ADMIN_PASSWORD }),
      { headers: { 'Content-Type': 'application/json' }, tags: { name: 'admin_login' } },
    );
    const loginOk = check(login, {
      'login 200': (r) => r.status === 200,
      'login has adminId': (r) => {
        try {
          return !!r.json('adminId');
        } catch {
          return false;
        }
      },
    });
    errorRate.add(!loginOk);
    if (!loginOk) return;

    const adminId = login.json('adminId');
    const mfa = http.post(
      `${BASE}/api/admin/auth/mfa`,
      JSON.stringify({ adminId, mfaCode: MFA_CODE }),
      { headers: { 'Content-Type': 'application/json' }, tags: { name: 'admin_mfa' } },
    );
    const mfaOk = check(mfa, { 'mfa 200': (r) => r.status === 200 });
    errorRate.add(!mfaOk);
    jarCookie = cookieHeader(mfa);
  });

  if (!jarCookie) {
    errorRate.add(true);
    sleep(1);
    return;
  }

  const authHeaders = { Cookie: jarCookie };

  group('admin_reads', () => {
    const dash = http.get(`${BASE}/api/admin/dashboard?period=7d`, {
      headers: authHeaders,
      tags: { name: 'admin_dashboard' },
    });
    dashboardTrend.add(dash.timings.duration);
    errorRate.add(!check(dash, { 'dashboard 200': (r) => r.status === 200 }));

    const media = http.get(`${BASE}/api/admin/media?limit=20`, {
      headers: authHeaders,
      tags: { name: 'admin_media' },
    });
    mediaTrend.add(media.timings.duration);
    errorRate.add(!check(media, { 'media 200': (r) => r.status === 200 }));

    const me = http.get(`${BASE}/api/admin/auth/me`, {
      headers: authHeaders,
      tags: { name: 'admin_me' },
    });
    errorRate.add(!check(me, { 'me 200': (r) => r.status === 200 }));
  });

  // Lightweight write path: audit-safe refresh (GET-only admin surfaces already above).
  // Cancel/retry are destructive — not included in default NFR-002 mix.

  sleep(1);
}
