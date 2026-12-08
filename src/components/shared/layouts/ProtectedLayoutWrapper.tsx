'use client';

import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

export function ProtectedLayoutWrapper({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const isMyProfileRoute = pathname.startsWith('/my-profile');

  return (
    <div
      className={cn(
        'relative min-h-screen min-w-0 max-w-full bg-white p-0 shadow-sm dark:bg-card rounded-2xl md:rounded-[20px] md:p-4',
        isMyProfileRoute && 'bg-transparent p-0 shadow-none',
      )}>
      {children}
    </div>
  );
}
