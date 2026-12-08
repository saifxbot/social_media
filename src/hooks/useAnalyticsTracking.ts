'use client';

import { useEffect, useRef } from 'react';
import { useSession } from 'next-auth/react';
import { usePathname } from 'next/navigation';

let sessionId: string | null = null;

/**
 * Hook to automatically track user sessions and page views
 * Add this to your root layout
 */
export function useAnalyticsTracking() {
  const { data: session } = useSession();
  const pathname = usePathname();
  const isInitialized = useRef(false);

  useEffect(() => {
    if (!session?.user) return;

    const trackSession = async () => {
      try {
        const response = await fetch('/api/analytics/track/session', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            sessionId,
            entryPage: sessionId ? undefined : pathname,
            referrer: sessionId ? undefined : document.referrer,
          }),
        });

        const data = await response.json();
        if (data.sessionId) {
          sessionId = data.sessionId;
          localStorage.setItem('analyticsSessionId', sessionId ?? '');
        }
      } catch (error) {
        console.error('Failed to track session:', error);
      }
    };

    // Initialize session ID from localStorage
    if (!isInitialized.current) {
      const storedSessionId = localStorage.getItem('analyticsSessionId');
      if (storedSessionId) {
        sessionId = storedSessionId;
      }
      isInitialized.current = true;
    }

    // Track session/page view
    trackSession();
  }, [session, pathname]);
}
