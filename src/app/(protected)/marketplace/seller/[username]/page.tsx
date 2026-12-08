import { SellerStorefront } from '@/components/marketplace';
import { DashboardNavbar } from '@/components/shared/dashboard';
import { ThemeSwitch } from '@/components/shared/misc';
import {
  MessageButton,
  NotificationBellButton,
  ProfileIconDropdown,
  SettingsButton,
  SupportButton,
} from '@/components/shared/layouts';

export const metadata = {
  title: 'Amanah | Seller',
};

export default async function MarketplaceSellerPage(props: { params: Promise<{ username: string }> }) {
  const params = await props.params;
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
      <DashboardNavbar title="Seller" trailing={navIcons} />

      <div className="p-6">
        <SellerStorefront username={params.username} />
      </div>
    </div>
  );
}
