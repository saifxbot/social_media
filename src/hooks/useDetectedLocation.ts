import { useEffect, useState } from 'react';

type DetectedLocation = { country: string | null };

/** One best-effort IP lookup per mount. Resolves to nulls when detection isn't possible. */
export function useDetectedLocation(enabled = true) {
  const [detected, setDetected] = useState<DetectedLocation | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    fetch('/api/geo/detect')
      .then((res) => (res.ok ? (res.json() as Promise<DetectedLocation>) : null))
      .then((data) => {
        if (!cancelled) setDetected(data?.country ? data : { country: null });
      })
      .catch(() => {
        if (!cancelled) setDetected({ country: null });
      });
    return () => {
      cancelled = true;
    };
  }, [enabled]);

  return detected;
}
