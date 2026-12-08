'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { DashboardNavbar } from '@/components/shared/dashboard';
import { ThemeSwitch } from '@/components/shared/misc';
import {
  NotificationBellButton,
  MessageButton,
  ProfileIconDropdown,
  SettingsButton,
  SupportButton,
} from '@/components/shared/layouts';
import { CampaignWizard } from '@/components/ads-manager/CampaignWizard';
import { useAdvertiserAccessQuery } from '@/features/ads-manager/hooks';
import { useTranslations } from 'next-intl';

function NewCampaignNavbar() {
  const t = useTranslations('adsManager');
  return (
    <DashboardNavbar
      title={t('title')}
      trailing={
        <>
          <SettingsButton />
          <SupportButton />
          <NotificationBellButton />
          <MessageButton />
          <ThemeSwitch />
          <ProfileIconDropdown />
        </>
      }
    />
  );
}

export default function NewCampaignPage() {
  const router = useRouter();
  const { data: access, isLoading } = useAdvertiserAccessQuery();
  const isApproved = access?.status === 'APPROVED';

  // No advertiser account, or one that hasn't been approved by an admin yet —
  // send the user to create/finish their account instead of the campaign wizard.
  useEffect(() => {
    if (!isLoading && !isApproved) {
      router.replace('/ads-manager/account');
    }
  }, [isLoading, isApproved, router]);

  if (isLoading || !isApproved) {
    return (
      <div className="flex flex-col">
        <NewCampaignNavbar />
        <div className="flex flex-1 items-center justify-center p-12 text-sm text-muted-foreground">
          Checking advertiser account…
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col">
      <NewCampaignNavbar />
      <CampaignWizard />
    </div>
  );
}
