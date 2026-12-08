import { BackgroundCircles, ProfilePageHeader } from '@/components/new-profile';
import MyProfileSettingsTabs from '@/components/new-profile/MyProfileSettingsTabs';
import { getTranslations } from 'next-intl/server';
import React from 'react';

export default async function MyProfileLayout({ children }: { children: React.ReactNode }) {
  const t = await getTranslations('profileMenu');
  return (
    <main className="relative flex min-w-0 flex-1 flex-col overflow-x-hidden">
      <BackgroundCircles />
      <ProfilePageHeader title={t('myProfile')} />
      <div className="relative z-10 flex-1 space-y-6 overflow-y-auto px-3 py-4 sm:px-6 sm:py-6 lg:px-10">
        <MyProfileSettingsTabs />
        {children}
      </div>
    </main>
  );
}
