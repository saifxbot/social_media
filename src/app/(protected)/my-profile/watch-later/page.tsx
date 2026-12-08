import WatchlaterSetting from '@/app/(protected)/settings/WatchlaterSetting';

export const metadata = {
  title: 'Watch Later | My Profile',
  description: 'Videos you saved to watch later',
};

export default function WatchLaterTabPage() {
  return <WatchlaterSetting />;
}
