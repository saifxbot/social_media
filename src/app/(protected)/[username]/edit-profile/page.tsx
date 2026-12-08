import { MyProfileForm, ProfileLayout } from '@/components/new-profile';
import { getTranslations } from 'next-intl/server';
import { getProfile } from '../getProfile';

export async function generateMetadata(props: { params: Promise<{ username: string }> }) {
  const params = await props.params;
  const profile = await getProfile(params.username);
  const t = await getTranslations('profileMenu');
  const tSettings = await getTranslations('settings');
  return {
    title: `${t('editProfile')} | ${profile?.name || tSettings('profileAlt')}`,
  };
}

export default async function Page(props: { params: Promise<{ username: string }> }) {
  const params = await props.params;
  const profile = await getProfile(params.username);
  const t = await getTranslations('profileMenu');
  return (
    <ProfileLayout profile={profile}>
      <div className="mx-auto mb-4 w-full min-w-0 px-0 sm:px-2 md:px-0">
        <h1 className="my-4 text-2xl font-bold sm:text-3xl">{t('editProfile')}</h1>
        <MyProfileForm />
      </div>
    </ProfileLayout>
  );
}
