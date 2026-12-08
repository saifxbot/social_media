'use client';

import { signIn } from 'next-auth/react';
import { useCallback } from 'react';
import { useTranslations } from 'next-intl';
import { trackEvent } from '@/lib/event-tracker';
import { EVENTS, AUTH_METHOD } from '@/lib/analytics-events';

export function AppleSignInButton() {
  const t = useTranslations('auth');

  const handleAppleSignIn = useCallback(async () => {
    // Same as Google: signup vs signin is only known server-side, so track as sign-in.
    trackEvent({
      event_name: EVENTS.ACCOUNT_SIGNED_IN,
      properties: { signin_method: AUTH_METHOD.APPLE },
    });
    await signIn('apple', { redirectTo: '/feed' });
  }, []);

  return (
    <button
      type="button"
      onClick={handleAppleSignIn}
      className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-black px-4 text-sm font-normal text-white transition-opacity hover:opacity-90">
      <svg className="h-5 w-5" viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
        <path d="M16.37 12.62c-.03-2.7 2.2-4 2.3-4.06-1.25-1.83-3.2-2.08-3.9-2.11-1.66-.17-3.24.98-4.08.98-.85 0-2.15-.96-3.53-.93-1.82.03-3.49 1.06-4.43 2.69-1.89 3.28-.48 8.14 1.36 10.8.9 1.3 1.97 2.76 3.37 2.71 1.36-.05 1.87-.88 3.5-.88 1.64 0 2.1.88 3.54.85 1.46-.02 2.38-1.32 3.27-2.63 1.03-1.51 1.46-2.97 1.48-3.04-.03-.01-2.84-1.09-2.88-4.38zM13.7 4.64c.75-.9 1.25-2.16 1.11-3.41-1.07.04-2.37.71-3.14 1.61-.69.8-1.29 2.08-1.13 3.31 1.2.09 2.41-.61 3.16-1.51z" />
      </svg>
      <span>{t('appleSignIn')}</span>
    </button>
  );
}
