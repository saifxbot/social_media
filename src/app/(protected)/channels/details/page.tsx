import { DashboardNavbar } from '@/components/shared/dashboard';
import { ThemeSwitch } from '@/components/shared/misc';
import {
  MessageButton,
  NotificationBellButton,
  ProfileIconDropdown,
  SettingsButton,
  SupportButton,
} from '@/components/shared/layouts';
import { getTranslations } from 'next-intl/server';

export default async function ChannelDetails() {
  const t = await getTranslations('channels');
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
    <div className="flex flex-col">
      <DashboardNavbar title={t('pageTitle')} trailing={navIcons} />

      <div className="flex flex-col gap-6 p-6">{/* Channel details content goes here */}</div>
    </div>
  );
}
