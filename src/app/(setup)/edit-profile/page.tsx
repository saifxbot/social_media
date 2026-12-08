import { MyProfileForm } from '@/components/new-profile';
import { ProfilePageHeader } from '@/components/new-profile';
import MyProfileSettingsTabs from '@/components/new-profile/MyProfileSettingsTabs';
import { ResponsiveContainer } from '@/components/shared/layouts';
import OnboardingLifecycleTracker from './OnboardingLifecycleTracker';
import { getTranslations } from 'next-intl/server';

export async function generateMetadata() {
  const t = await getTranslations('profileMenu');
  return {
    title: `Amanah | ${t('editProfile')}`,
  };
}

export default async function Page() {
  const t = await getTranslations('profileMenu');
  const tSettings = await getTranslations('settings');
  return (
    <div className="min-h-screen bg-[#F0F2F5] dark:bg-background md:flex md:justify-center">
      <OnboardingLifecycleTracker />

      <ResponsiveContainer className="pb-20 md:pb-4 md:pt-4">
        <div className="relative min-h-screen overflow-hidden bg-white shadow-sm dark:bg-card md:rounded-xl">
          {/* Top-left cool blue gradient */}
          <div className="pointer-events-none absolute left-0 top-0 h-[500px] w-[70%] bg-[radial-gradient(ellipse_at_top_left,_#C8DEFA_0%,_#D8EBFC_20%,_#E8F2FD_45%,_transparent_75%)] dark:bg-[radial-gradient(ellipse_at_top_left,_#1e2a3a_0%,_#1a2535_25%,_#141d2b_50%,_transparent_75%)]" />

          {/* Top-right warm orange gradient */}
          <div className="pointer-events-none absolute right-0 top-0 h-[500px] w-[70%] bg-[radial-gradient(ellipse_at_top_right,_#F8DFC0_0%,_#FAE8CC_20%,_#FCF0DC_45%,_transparent_75%)] dark:bg-[radial-gradient(ellipse_at_top_right,_#3a2a1a_0%,_#2e2015_25%,_#22180f_50%,_transparent_75%)]" />

          <div className="relative z-10 flex flex-col">
            <ProfilePageHeader title={t('editProfile')} />

            <div className="mx-auto mb-4 w-full min-w-0 px-3 sm:px-4 md:px-8">
              <div className="py-4">
                <MyProfileSettingsTabs
                  activeSegment="account"
                  accountHref="/edit-profile"
                />
              </div>

              <div className="mb-6">
                <h1 className="text-xl font-bold text-foreground">
                  {tSettings('accountTitle')}
                </h1>

                <p className="mt-1 text-sm text-muted-foreground">
                  {tSettings('accountDescription')}
                </p>
              </div>

              <MyProfileForm hideBackButton />
            </div>
          </div>
        </div>
      </ResponsiveContainer>
    </div>
  );
}