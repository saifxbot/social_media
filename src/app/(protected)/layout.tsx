import {
  MenuBar,
  MessageButton,
  MessagingDockProvider,
  NotificationBellButton,
  ProfileIconDropdown,
  ProtectedLayoutWrapper,
  ResponsiveContainer,
} from '@/components/shared/layouts';

import { PendingDeletionModal } from '@/components/shared/modals/PendingDeletionModal';
import { AnalyticsTracker, LogoText, ThemeSwitch } from '@/components/shared/misc';
import ChannelProviderWrapper from '@/components/providers/ChannelProviderWrapper';
import { Feather } from '@/svg_components';
import Link from 'next/link';

import React from 'react';
import { requireInterestsOnboarding } from '@/lib/interests/onboardingGuard';
import { requireTermsAcceptance } from '@/lib/terms-guard';

export default async function Layout({ children }: { children: React.ReactNode }) {
  await requireTermsAcceptance();
  await requireInterestsOnboarding();
  return (
    <ChannelProviderWrapper>
      <MessagingDockProvider>
        <div className="min-h-screen min-w-0 max-w-full bg-[#F0F2F5] px-0 dark:bg-background md:flex md:justify-start md:gap-5 md:px-4">
          <AnalyticsTracker />
          <PendingDeletionModal />
          <MenuBar />

          <ResponsiveContainer className="pb-20 md:pb-20 md:pt-2">
            <ProtectedLayoutWrapper>
              {/* Top-left cool blue gradient */}
              <div className="pointer-events-none absolute left-0 top-0 h-[500px] w-[70%] rounded-tl-2xl md:rounded-tl-[20px] bg-[radial-gradient(ellipse_at_top_left,_#C8DEFA_0%,_#D8EBFC_20%,_#E8F2FD_45%,_transparent_75%)] dark:bg-[radial-gradient(ellipse_at_top_left,_#1e2a3a_0%,_#1a2535_25%,_#141d2b_50%,_transparent_75%)]" />
              {/* Top-right warm orange gradient */}
              <div className="pointer-events-none absolute right-0 top-0 h-[500px] w-[70%] rounded-tr-2xl md:rounded-tr-[20px] bg-[radial-gradient(ellipse_at_top_right,_#F8DFC0_0%,_#FAE8CC_20%,_#FCF0DC_45%,_transparent_75%)] dark:bg-[radial-gradient(ellipse_at_top_right,_#3a2a1a_0%,_#2e2015_25%,_#22180f_50%,_transparent_75%)]" />
              <div className="relative z-10">
                <div className="flex min-h-14 items-center justify-between gap-3 border-b border-border/40 px-3 py-2 md:hidden">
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
              </div>
            </ProtectedLayoutWrapper>
          </ResponsiveContainer>
        </div>
      </MessagingDockProvider>
    </ChannelProviderWrapper>
  );
}
