'use client';

import { useEffect } from 'react';
import { useSession } from 'next-auth/react';
import { eventTracker } from '@/lib/event-tracker';

export function useSessionLifecycle(): void {
  const { data: session } = useSession();

  useEffect(() => {
    const createdAt = session?.user?.createdAt ?? null;
    eventTracker.setUserContext(createdAt);
  }, [session?.user?.createdAt]);

  useEffect(() => {
    eventTracker.initSessionLifecycle();
    return () => {
      eventTracker.destroy();
    };
  }, []);
}
