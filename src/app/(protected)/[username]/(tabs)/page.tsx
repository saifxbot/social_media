import { Posts } from '@/components/posts';
import { getProfile } from '../getProfile';

export async function generateMetadata(props: { params: Promise<{ username: string }> }) {
  const params = await props.params;
  const profile = await getProfile(params.username);
  return {
    title: profile?.name || 'Amanah User',
  };
}

export default async function Page(props: { params: Promise<{ username: string }> }) {
  const params = await props.params;
  const profile = await getProfile(params.username);
  if (!profile) return null;

  return (
    <div className="flex flex-col gap-6 py-6">
      <Posts type="profile" userId={profile.id} />
    </div>
  );
}
