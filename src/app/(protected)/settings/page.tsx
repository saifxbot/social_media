'use client';
import React from 'react';
import { useTranslations } from 'next-intl';
import SettingTabs from './SettingTabs';
import { DashboardNavbar } from '@/components/shared/dashboard';
import { MessageButton, NotificationBellButton, ThemeSwitch } from '@/components/shared';
import { SupportButton } from '@/components/shared/layouts';
import Link from 'next/link';

const navIcons = (
  <>
    <SupportButton />
    <NotificationBellButton />
    <MessageButton />
    <ThemeSwitch />
    <Link
      href="/my-profile"
      className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-full border border-border/60 bg-muted shadow-sm transition-shadow hover:shadow-md">
      <span className="text-xs font-semibold text-muted-foreground">?</span>
    </Link>
  </>
);

const page = () => {
  const t = useTranslations('settings');
  return (
    <div className="p-4">
      <div className="mb-8">
        <DashboardNavbar title={t('title')} trailing={navIcons} />
      </div>
      <SettingTabs />
    </div>
  );
};

export default page;
