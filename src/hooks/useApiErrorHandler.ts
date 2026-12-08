'use client';

import { isApiError } from '@/lib/client/apiError';
import { usePathname, useRouter } from 'next/navigation';
import { useCallback } from 'react';
import { useToast } from './useToast';

export function useApiErrorHandler() {
  const router = useRouter();
  const pathname = usePathname();
  const { showToast } = useToast();

  return useCallback(
    (error: unknown) => {
      if (!isApiError(error)) {
        showToast({
          type: 'error',
          title: 'Request failed',
          message: error instanceof Error ? error.message : 'Something went wrong. Please try again.',
        });
        return;
      }

      if (error.status === 401) {
        showToast({ type: 'warning', title: 'Sign in required', message: error.message });

        if (pathname !== '/login') {
          router.push(`/login?callbackUrl=${encodeURIComponent(pathname)}`);
        }
        return;
      }

      if (error.status === 403) {
        showToast({ type: 'error', title: 'Access denied', message: error.message });
        return;
      }

      if (error.status === 404) {
        showToast({ type: 'warning', title: 'Not found', message: error.message });
        return;
      }

      showToast({ type: 'error', title: 'Request failed', message: error.message });
    },
    [pathname, router, showToast],
  );
}
