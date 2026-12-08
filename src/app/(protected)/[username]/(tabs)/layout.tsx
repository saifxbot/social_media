import { getServerUser } from '@/lib/getServerUser';
import { UserRoundX } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import React from 'react';
import ProfilePageHeader from '@/components/new-profile/ProfilePageHeader';
import { getProfile, getProfileUnavailableReason } from '../getProfile';
import ProfileHeaderWrapper from './ProfileHeaderWrapper';

export default async function Layout({
  children,
  params: paramsPromise,
}: {
  children: React.ReactNode;
  params: Promise<{ username: string }>;
}) {
  const params = await paramsPromise;
  const [user] = await getServerUser();
  const profile = await getProfile(params.username);
  const tChannels = await getTranslations('channels');
  if (!profile) {
    // If the logged-in user has no username yet, send them to set one up
    if (user?.id && !user.username) {
      const { redirect } = await import('next/navigation');
      redirect('/edit-profile');
    }
    const reason = await getProfileUnavailableReason(params.username);
    const t = await getTranslations('profileUnavailable');
    const copy = {
      NOT_FOUND: { title: t('notFoundTitle'), description: t('notFoundDescription') },
      VIEWER_GENDER_MISSING: { title: t('genderMissingTitle'), description: t('genderMissingDescription') },
      GENDER_RESTRICTED: { title: t('restrictedTitle'), description: t('restrictedDescription') },
    }[reason];
    const action =
      reason === 'VIEWER_GENDER_MISSING'
        ? { href: '/my-profile/account', label: t('completeProfile') }
        : { href: '/', label: t('backHome') };
    return (
      <div className="min-h-full pb-8">
        <ProfilePageHeader title={tChannels('personalProfile')} />
        <main className="mx-auto flex min-h-[calc(100vh-160px)] max-w-3xl items-center justify-center px-4 py-12 sm:px-6">
          <section className="w-full rounded-2xl border border-[var(--amanah-border)] bg-[var(--amanah-surface)] px-6 py-12 text-center shadow-[var(--amanah-shadow-1)] sm:px-12">
            <div className="bg-[var(--amanah-primary)]/10 mx-auto mb-6 grid h-16 w-16 place-items-center rounded-full text-[var(--amanah-primary)]">
              <UserRoundX aria-hidden="true" className="h-8 w-8" strokeWidth={1.75} />
            </div>
            <h2 className="text-2xl font-semibold text-[var(--amanah-text)]">{copy.title}</h2>
            <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-[var(--amanah-text-muted)] sm:text-base">
              {copy.description}
            </p>
            <Link
              href={action.href}
              className="mt-7 inline-flex min-h-11 items-center justify-center rounded-lg bg-[var(--amanah-primary)] px-6 py-2.5 font-semibold text-white transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--amanah-primary)] focus-visible:ring-offset-2">
              {action.label}
            </Link>
          </section>
        </main>
      </div>
    );
  }
  const isOwnProfile = profile.id === user?.id;

  return (
    <ProfileHeaderWrapper isOwnProfile={isOwnProfile} profile={profile}>
      {children}
    </ProfileHeaderWrapper>
  );
}
