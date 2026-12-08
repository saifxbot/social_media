import {
  MenuBar,
  MessageButton,
  MessagingDockProvider,
  NotificationBellButton,
  ProfileIconDropdown,
  ResponsiveContainer,
} from '@/components/shared/layouts';
import { AnalyticsTracker, LogoText, ThemeSwitch } from '@/components/shared/misc';
import ChannelProviderWrapper from '@/components/providers/ChannelProviderWrapper';
import { Feather } from '@/svg_components';
import Link from 'next/link';

import React from 'react';
import { requireInterestsOnboarding } from '@/lib/interests/onboardingGuard';

export default async function Layout({ children }: { children: React.ReactNode }) {
  await requireInterestsOnboarding();
  return (
    <ChannelProviderWrapper>
      <MessagingDockProvider>
        <div className="min-h-screen min-w-0 overflow-x-clip bg-[#F0F2F5] px-0 dark:bg-background md:flex md:justify-start md:gap-5 md:px-4">
          <AnalyticsTracker />
          <MenuBar />

          <ResponsiveContainer className="pb-20 md:pb-4 md:pt-4">
            <div className="flex min-h-14 items-center justify-between gap-3 border-b border-border/40 bg-background px-3 py-2 md:hidden">
              <Link href="/feed" aria-label="Amanah home" className="inline-flex items-center gap-2">
                <Feather className="h-8 w-8 shrink-0 stroke-primary" />
                <LogoText className="text-xl" />
              </Link>
              <div className="flex shrink-0 items-center gap-1.5">
                <NotificationBellButton />
                <MessageButton />
                <ThemeSwitch />
                <ProfileIconDropdown />
              </div>
            </div>
            {children}
          </ResponsiveContainer>
        </div>
      </MessagingDockProvider>
    </ChannelProviderWrapper>
  );
}
