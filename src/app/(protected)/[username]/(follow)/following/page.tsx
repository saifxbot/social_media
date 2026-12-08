import { DiscoverProfiles } from '@/components/discovery';
import { DiscoverSearch } from '@/components/discovery';
import { DiscoverFilters } from '@/components/discovery';
import { getProfile } from '../../getProfile';

export async function generateMetadata(props: { params: Promise<{ username: string }> }) {
  const params = await props.params;
  const profile = await getProfile(params.username);
  return {
    title: `Following | ${profile?.name}` || 'Following',
  };
}

export default async function Page(props: { params: Promise<{ username: string }> }) {
  const params = await props.params;
  const profile = await getProfile(params.username);

  return (
    <div className="p-4">
      <h1 className="mb-6 mt-1 text-4xl font-bold">{profile?.name}&apos;s Following</h1>
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center">
        <DiscoverSearch label="Search Following" />
        <DiscoverFilters />
      </div>
      <DiscoverProfiles followingOf={profile?.id} />
    </div>
  );
}
