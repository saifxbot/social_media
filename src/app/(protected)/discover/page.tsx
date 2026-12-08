import { DiscoverSearch } from '@/components/discovery';
import { DashboardNavbar } from '@/components/shared/dashboard';
import { ThemeSwitch } from '@/components/shared/misc';
import { getServerUser } from '@/lib/getServerUser';
import {
  MessageButton,
  NotificationBellButton,
  ProfileIconDropdown,
  SettingsButton,
  SupportButton,
} from '@/components/shared/layouts';
import { DiscoverContainer } from '@/components/discovery';
import { AmanahTypography } from '@/components/shared/amanah';
import { getTranslations } from 'next-intl/server';

export async function generateMetadata() {
  const t = await getTranslations('discover');
  return {
    title: `Amanah | ${t('pageTitle')}`,
  };
}

export default async function Discover() {
  const [user] = await getServerUser();
  const t = await getTranslations('discover');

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
    // Same grid as the newsfeed (feed column + a 260px right column), so both pages line up.
    <div className="flex min-h-screen w-full flex-col px-3 md:px-0 lg:grid lg:grid-cols-[minmax(0,1fr)_260px] lg:content-start lg:gap-x-6">
      <DashboardNavbar layout="feed" actions={<DiscoverSearch />} trailing={navIcons} />

      <div className="mx-auto mt-4 w-full min-w-0 max-w-[750px] overflow-x-clip">
        <AmanahTypography
          as="h2"
          variant="title"
          className="mb-3 text-base font-semibold tracking-tight text-[var(--amanah-text)]">
          {t('discoverByCategory')}
        </AmanahTypography>
        <DiscoverContainer />
      </div>
    </div>
  );
}
