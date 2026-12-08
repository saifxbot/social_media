import React from 'react';
import { getTranslations } from 'next-intl/server';
import { FriendsHub } from '@/components/friends';
import { DashboardNavbar } from '@/components/shared/dashboard';
import {
  NotificationBellButton,
  MessageButton,
  ProfileIconDropdown,
  SettingsButton,
  SupportButton,
} from '@/components/shared/layouts';
import { ThemeSwitch } from '@/components/shared/misc';
import { FriendsSearchInput } from '@/components/friends/FriendsSearchInput';
import { FeedSidebar } from '@/components/shared/ui/FeedSidebar';

export async function generateMetadata() {
  const t = await getTranslations('friends');
  return {
    title: `${t('pageTitle')} | Amanah`,
    description: t('pageDescription'),
  };
}

export default async function FriendsPage() {
  const t = await getTranslations('friends');

  const navIcons = (
    <>
      <SettingsButton />
      <SupportButton />
      <NotificationBellButton />
      <MessageButton />
      <ThemeSwitch />
      <ProfileIconDropdown />
    </>
  );

  return (
    <div className="flex min-h-screen flex-col">
      <DashboardNavbar title={t('pageTitle')} actions={<FriendsSearchInput />} trailing={navIcons} />
      <div className="flex flex-col gap-4 p-4 md:p-6 lg:flex-row lg:items-start">
        <div className="min-w-0 flex-1">
          <FriendsHub />
        </div>
        <FeedSidebar />
      </div>
    </div>
  );
}
