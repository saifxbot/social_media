import { getTranslations } from 'next-intl/server';
import { MarketplaceSearch, MarketplaceShell } from '@/components/marketplace';
import { DashboardNavbar } from '@/components/shared/dashboard';
import { ThemeSwitch } from '@/components/shared/misc';
import {
  MessageButton,
  NotificationBellButton,
  ProfileIconDropdown,
  SettingsButton,
  SupportButton,
} from '@/components/shared/layouts';

export async function generateMetadata() {
  const t = await getTranslations('marketplace');
  return {
    title: t('metaTitle'),
  };
}

export default async function Marketplace() {
  const t = await getTranslations('marketplace');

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
      <DashboardNavbar title={t('title')} actions={<MarketplaceSearch />} trailing={navIcons} />

      {/* No feed sidebar here — the marketplace has its own left rail, and three columns
          leaves the grid too narrow to show a useful number of items per row. */}
      <MarketplaceShell />
    </div>
  );
}
