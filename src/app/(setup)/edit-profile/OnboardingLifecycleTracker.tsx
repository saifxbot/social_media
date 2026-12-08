'use client';

import { useEffect, useRef } from 'react';

export default function OnboardingLifecycleTracker() {
  const trackedRef = useRef(false);

  useEffect(() => {
    if (trackedRef.current) return;

    trackedRef.current = true;

    void fetch('/api/analytics/lifecycle/onboarding-started', {
      method: 'POST',
    }).catch((error) => {
      console.error(
        '[Onboarding] Failed to record ONBOARDING_STARTED lifecycle event:',
        error,
      );
    });
  }, []);

  return null;
}