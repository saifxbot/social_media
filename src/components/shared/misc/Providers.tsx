'use client';

import { CreatePostModalContextProvider } from '@/contexts/CreatePostModalContext';
import { BusinessPageCreatePostProvider } from '@/contexts/BusinessPageCreatePostContext';
import { DialogsContextProvider } from '@/contexts/DialogsContext';
import { ReactQueryProvider } from '@/contexts/ReactQueryProvider';
import { ShouldAnimateContextProvider } from '@/contexts/ShouldAnimateContext';
import { ThemeContextProvider } from '@/contexts/ThemeContext';
import { ToastContextProvider } from '@/contexts/ToastContext';
import { VisualMediaModalContextProvider } from '@/contexts/VisualMediaModalContext';
import { SessionProvider } from 'next-auth/react';
import type { Session } from 'next-auth';
import React from 'react';
import { useSessionLifecycle } from '@/hooks/useSessionLifecycle';
import { CommentModerationRealtimeMount } from '@/components/shared/misc/CommentModerationRealtimeMount';

function SessionLifecycleMount() {
  useSessionLifecycle();
  return null;
}

export function Providers({ children, session }: { children: React.ReactNode; session: Session | null }) {
  return (
    <ThemeContextProvider>
      <ToastContextProvider>
        <ReactQueryProvider>
          <SessionProvider session={session}>
            <SessionLifecycleMount />
            <CommentModerationRealtimeMount />
            <DialogsContextProvider>
              <VisualMediaModalContextProvider>
                <CreatePostModalContextProvider>
                  <BusinessPageCreatePostProvider>
                    <ShouldAnimateContextProvider>{children}</ShouldAnimateContextProvider>
                  </BusinessPageCreatePostProvider>
                </CreatePostModalContextProvider>
              </VisualMediaModalContextProvider>
            </DialogsContextProvider>
          </SessionProvider>
        </ReactQueryProvider>
      </ToastContextProvider>
    </ThemeContextProvider>
  );
}
