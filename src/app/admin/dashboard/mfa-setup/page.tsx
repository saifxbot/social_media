'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

type MFAState = 'not-started' | 'qr-code' | 'verify' | 'done';

export default function MFASetupPage() {
  const router = useRouter();
  const [state, setState] = useState<MFAState>('not-started');
  const [qrCode, setQrCode] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleStartSetup = async () => {
    setError('');
    setLoading(true);

    try {
      const response = await fetch('/api/admin/auth/mfa/setup');
      const data = await response.json();

      if (response.ok) {
        setQrCode(data.qrCode);
        setState('qr-code');
      } else {
        setError(data.error?.message || 'Failed to start MFA setup');
      }
    } catch (error) {
      setError('An error occurred');
    } finally {
      setLoading(false);
    }
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const response = await fetch('/api/admin/auth/mfa/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code }),
      });

      const data = await response.json();

      if (response.ok) {
        setState('done');
      } else {
        setError(data.error?.message || 'Verification failed');
      }
    } catch (error) {
      setError('An error occurred');
    } finally {
      setLoading(false);
    }
  };

  const handleBackToQR = () => {
    setState('qr-code');
    setCode('');
    setError('');
  };

  const handleCancelSetup = async () => {
    setError('');
    setLoading(true);

    try {
      const response = await fetch('/api/admin/auth/mfa/setup/cancel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });

      const data = await response.json();
      if (response.ok) {
        setState('not-started');
        setQrCode('');
        setCode('');
      } else {
        setError(data.error?.message || 'Failed to cancel MFA setup');
      }
    } catch (error) {
      setError('An error occurred');
    } finally {
      setLoading(false);
    }
  };

  const handleDone = () => {
    router.push('/admin?view=dashboard');
  };

  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="mb-6 text-2xl font-bold text-gray-900">Multi-Factor Authentication Setup</h1>

      {error && <div className="mb-4 rounded border border-red-200 bg-red-50 px-4 py-3 text-red-700">{error}</div>}

      {/* State 1: Not Started */}
      {state === 'not-started' && (
        <div className="rounded-lg bg-white p-6 shadow">
          <h2 className="mb-4 text-lg font-semibold">What is MFA?</h2>
          <p className="mb-4 text-gray-600">
            Multi-factor authentication (MFA) adds an extra layer of security to your account. When you log in, you'll
            need to enter a code from an authenticator app on your phone in addition to your password.
          </p>
          <p className="mb-6 text-gray-600">
            We recommend using Google Authenticator, Authy, or any other TOTP-compatible authenticator app.
          </p>
          <button
            onClick={handleStartSetup}
            disabled={loading}
            className="w-full rounded-md bg-blue-600 px-4 py-2 text-white hover:bg-blue-700 disabled:opacity-50">
            {loading ? 'Loading...' : 'Start Setup'}
          </button>
        </div>
      )}

      {/* State 2: QR Code */}
      {state === 'qr-code' && (
        <div className="rounded-lg bg-white p-6 shadow">
          <h2 className="mb-4 text-lg font-semibold">Scan the QR Code</h2>
          <p className="mb-4 text-gray-600">Use your authenticator app to scan this QR code.</p>
          {qrCode && (
            <div className="mb-6 flex justify-center">
              <img src={qrCode} alt="MFA QR Code" className="h-48 w-48" />
            </div>
          )}
          <p className="mb-4 text-center text-sm text-gray-500">
            Can't scan? Contact your administrator for assistance.
          </p>
          <div className="space-y-3">
            <button
              onClick={() => setState('verify')}
              className="w-full rounded-md bg-blue-600 px-4 py-2 text-white hover:bg-blue-700">
              I've scanned the code
            </button>
            <button
              onClick={handleCancelSetup}
              disabled={loading}
              className="w-full rounded-md border border-gray-300 px-4 py-2 text-gray-600 hover:bg-gray-50">
              Cancel setup
            </button>
          </div>
        </div>
      )}

      {/* State 3: Verify */}
      {state === 'verify' && (
        <div className="rounded-lg bg-white p-6 shadow">
          <h2 className="mb-4 text-lg font-semibold">Enter Verification Code</h2>
          <p className="mb-4 text-gray-600">Enter the 6-digit code from your authenticator app to confirm MFA setup.</p>
          <form onSubmit={handleVerify} className="space-y-4">
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">Verification Code</label>
              <input
                type="text"
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                required
                maxLength={6}
                placeholder="123456"
                className="w-full rounded-md border px-3 py-2 text-center text-2xl tracking-widest"
                disabled={loading}
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-md bg-blue-600 px-4 py-2 text-white hover:bg-blue-700 disabled:opacity-50">
              {loading ? 'Verifying...' : 'Confirm and Enable MFA'}
            </button>
            <button
              type="button"
              onClick={handleBackToQR}
              className="w-full px-4 py-2 text-gray-600 hover:text-gray-800">
              Back to QR code
            </button>
            <button
              type="button"
              onClick={handleCancelSetup}
              disabled={loading}
              className="w-full rounded-md border border-gray-300 px-4 py-2 text-gray-600 hover:bg-gray-50">
              Cancel setup
            </button>
          </form>
        </div>
      )}

      {/* State 4: Done */}
      {state === 'done' && (
        <div className="rounded-lg bg-white p-6 shadow">
          <div className="text-center">
            <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-green-100">
              <svg className="h-8 w-8 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
              </svg>
            </div>
            <h2 className="mb-2 text-xl font-bold text-gray-900">MFA Enabled Successfully!</h2>
            <p className="mb-6 text-gray-600">
              Your account is now protected with multi-factor authentication. You'll need to enter a code from your
              authenticator app each time you log in.
            </p>
            <button onClick={handleDone} className="rounded-md bg-blue-600 px-6 py-2 text-white hover:bg-blue-700">
              Return to Dashboard
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
