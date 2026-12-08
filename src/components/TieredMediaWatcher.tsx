'use client';

import { useEffect } from 'react';
import { watchTieredMedia } from '@/lib/media/mediaWatcher';

/** Failover and watch-time reporting for tiered videos in every player (see mediaWatcher). */
export function TieredMediaWatcher() {
  useEffect(() => watchTieredMedia(document), []);
  return null; // renders nothing
}
