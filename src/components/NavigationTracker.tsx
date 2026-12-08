// app/components/NavigationTracker.tsx
'use client';
import { useNavigationTracking } from '@/hooks/useNavigationTracking';

export function NavigationTracker({ userId }: { userId?: string | null }) {
  useNavigationTracking(userId);
  return null; // renders nothing
}
