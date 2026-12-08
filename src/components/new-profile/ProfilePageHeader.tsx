'use client';

import {
  MessageButton,
  NotificationBellButton,
  ProfileIconDropdown,
  SettingsButton,
  SupportButton,
} from '@/components/shared/layouts';
import { ThemeSwitch } from '@/components/shared/misc';
import { DashboardNavbar } from '@/components/shared/dashboard';

interface ProfilePageHeaderProps {
  title?: string;
}

export default function ProfilePageHeader({ title = 'My Profile' }: ProfilePageHeaderProps) {
  const trailing = (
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
    <DashboardNavbar title={title} trailing={trailing} className="relative z-20" />
  );
}
