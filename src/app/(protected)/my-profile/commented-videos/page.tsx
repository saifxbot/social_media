import CommentedVideosSetting from '@/app/(protected)/settings/CommentedVideosSetting';

export const metadata = {
  title: 'Commented Videos | My Profile',
  description: 'Videos you commented on',
};

export default function CommentedVideosTabPage() {
  return (
    <div className="w-full">
      <CommentedVideosSetting />
    </div>
  );
}
