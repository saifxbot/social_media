import LikedVideosSetting from '@/app/(protected)/settings/LikedVideosSetting';

export const metadata = {
  title: 'Liked Videos | My Profile',
  description: 'Videos you liked',
};

export default function LikedVideosTabPage() {
  return (
    <div className="w-full">
      <LikedVideosSetting />
    </div>
  );
}
