import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { DashboardNavbar } from '@/components/shared/dashboard';
import { ThemeSwitch } from '@/components/shared/misc';
import {
  MessageButton,
  NotificationBellButton,
  ProfileIconDropdown,
  SettingsButton,
  SupportButton,
} from '@/components/shared/layouts';
import { MarketplaceListingDetail } from '@/components/marketplace';
import { getServerUser } from '@/lib/getServerUser';
import prisma from '@/lib/prisma/prisma';
import { selectMarketplaceListing } from '@/lib/prisma/selectMarketplaceListing';
import { toGetMarketplaceListing } from '@/lib/prisma/toGetMarketplaceListing';

export async function generateMetadata() {
  const t = await getTranslations('marketplace');
  return {
    title: t('listingMetaTitle'),
  };
}

async function findRealListing(listingId: number, userId: string) {
  const res = await prisma.marketplaceListing.findUnique({
    where: { id: listingId },
    select: selectMarketplaceListing(userId),
  });

  if (!res || (res.status === 'DELETED' && res.sellerId !== userId)) return null;

  return toGetMarketplaceListing(res);
}

export default async function MarketplaceListingPage(props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const t = await getTranslations('marketplace');
  const [user] = await getServerUser();
  if (!user) notFound();

  const listingId = parseInt(params.id, 10);
  if (Number.isNaN(listingId)) notFound();

  const listing = await findRealListing(listingId, user.id);
  if (!listing) notFound();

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
      <DashboardNavbar title={t('listing')} trailing={navIcons} />
      <div className="px-4 py-5 sm:px-6 lg:px-8">
        <MarketplaceListingDetail initialListing={listing} />
      </div>
    </div>
  );
}
