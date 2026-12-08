'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Shield, Lock, KeyRound, AlertCircle, ArrowRight, CheckCircle2 } from 'lucide-react';

export const dynamic = 'force-dynamic';

export default function AdminLoginPage() {
  const router = useRouter();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [mfaCode, setMfaCode] = useState('');
  const [step, setStep] = useState<'LOGIN' | 'MFA'>('LOGIN');
  const [adminId, setAdminId] = useState<string | null>(null);
  const [mfaSecret, setMfaSecret] = useState<string | null>(null);
  const [totpUri, setTotpUri] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleCredentialsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const res = await fetch('/api/admin/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier, password }),
      });

      const json = await res.json();
      if (res.ok && json.requireMfa) {
        setAdminId(json.adminId);
        if (json.mfaSecret) setMfaSecret(json.mfaSecret);
        if (json.totpUri) setTotpUri(json.totpUri);
        setStep('MFA');
      } else {
        setError(json.error || 'Invalid credentials');
      }
    } catch (err: any) {
      setError(err.message || 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  const handleMfaSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const res = await fetch('/api/admin/auth/mfa', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ adminId, mfaCode }),
      });

      const json = await res.json();
      if (res.ok) {
        router.replace('/admin');
      } else {
        setError(json.error || 'Invalid MFA code');
      }
    } catch (err: any) {
      setError(err.message || 'MFA authentication failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#0a0a0a] p-4">
      <div className="w-full max-w-md rounded-2xl border border-gray-800 bg-[#111111] p-8 shadow-2xl space-y-6">
        <div className="flex flex-col items-center text-center space-y-2">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-600/20 border border-emerald-500/30 text-emerald-400">
            <Shield className="h-7 w-7" />
          </div>
          <h1 className="text-xl font-bold text-white">Amanah Administrative Control</h1>
          <p className="text-xs text-gray-400">Protected Dedicated Staff Authentication Gateway</p>
        </div>

        {error && (
          <div className="rounded-lg border border-red-500/30 bg-red-950/40 p-3 text-xs text-red-300 flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {step === 'LOGIN' ? (
          <form onSubmit={handleCredentialsSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-gray-300 mb-1">Admin Username / Verified Email</label>
              <input
                type="text"
                required
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="admin@amanah.app"
                autoComplete="username"
                className="admin-login-input w-full rounded-lg border border-gray-800 bg-[#161616] px-3.5 py-2.5 text-xs text-white caret-white placeholder-gray-500 focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-300 mb-1">Staff Access Key / Password</label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••"
                autoComplete="current-password"
                className="admin-login-input w-full rounded-lg border border-gray-800 bg-[#161616] px-3.5 py-2.5 text-xs text-white caret-white placeholder-gray-500 focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition flex items-center justify-center gap-2 shadow-lg shadow-emerald-600/20 disabled:opacity-50"
            >
              {loading ? 'Authenticating...' : 'Proceed to MFA Verification'}
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>
        ) : (
          <form onSubmit={handleMfaSubmit} className="space-y-4">
            <div className="rounded-lg border border-emerald-500/20 bg-emerald-950/30 p-3.5 space-y-2 text-xs">
              <div className="flex items-center gap-2 font-bold text-emerald-400">
                <Lock className="h-4 w-4" />
                MFA Authentication Required (AUTH-002)
              </div>
              {(mfaSecret || totpUri) && (
                <div className="space-y-1 pt-1 border-t border-emerald-800/40 text-[11px] text-gray-300">
                  <p>Initial MFA setup — add this to your authenticator app (shown once):</p>
                  {totpUri && (
                    <p className="font-mono bg-[#141414] p-1.5 rounded text-emerald-300 select-all break-all">
                      {totpUri}
                    </p>
                  )}
                  {mfaSecret && (
                    <p className="font-mono bg-[#141414] p-1.5 rounded text-emerald-300 select-all font-bold">
                      Secret: {mfaSecret}
                    </p>
                  )}
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-300 mb-1">Enter 6-Digit TOTP Passcode</label>
              <input
                type="text"
                required
                maxLength={6}
                value={mfaCode}
                onChange={(e) => setMfaCode(e.target.value)}
                placeholder="123456"
                autoComplete="one-time-code"
                inputMode="numeric"
                className="admin-login-input w-full rounded-lg border border-gray-800 bg-[#161616] px-3.5 py-2.5 text-center font-mono text-lg tracking-widest text-emerald-400 caret-emerald-400 placeholder-gray-600 focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={loading || mfaCode.length !== 6}
              className="w-full py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition flex items-center justify-center gap-2 shadow-lg shadow-emerald-600/20 disabled:opacity-50"
            >
              {loading ? 'Verifying MFA Token...' : 'Verify MFA & Create Session'}
            </button>

            <button
              type="button"
              onClick={() => setStep('LOGIN')}
              className="w-full text-center text-xs text-gray-400 hover:text-white transition"
            >
              &larr; Back to Credentials
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
