'use client';

import { useCallback, useState } from 'react';

export type ViewerCoords = { lat: number; lng: number };

export type ViewerLocationStatus = 'idle' | 'locating' | 'granted' | 'denied' | 'error';

/**
 * Reads the viewer's coordinates from the browser on demand. Nothing is requested until
 * `request()` is called, so opening Marketplace never triggers a permission prompt —
 * only choosing a distance filter or "Use my location" does.
 */
export function useViewerLocation() {
  const [coords, setCoords] = useState<ViewerCoords | null>(null);
  const [status, setStatus] = useState<ViewerLocationStatus>('idle');

  const request = useCallback((options?: { force?: boolean }) => {
    if (coords && !options?.force) return Promise.resolve(coords);

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setStatus('denied');
      return Promise.resolve(null);
    }

    setStatus('locating');

    return new Promise<ViewerCoords | null>((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          const next = { lat: position.coords.latitude, lng: position.coords.longitude };
          setCoords(next);
          setStatus('granted');
          resolve(next);
        },
        (error) => {
          // Permission denied is sticky; timeout / unavailable should let the seller try again.
          if (error.code === error.PERMISSION_DENIED) {
            setStatus('denied');
          } else {
            setStatus('error');
          }
          resolve(null);
        },
        { enableHighAccuracy: false, timeout: 20_000, maximumAge: 60_000 },
      );
    });
  }, [coords]);

  const clear = useCallback(() => {
    setCoords(null);
    setStatus('idle');
  }, []);

  return { coords, status, request, clear };
}
