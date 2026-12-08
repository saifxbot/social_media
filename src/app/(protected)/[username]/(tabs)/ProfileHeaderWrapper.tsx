'use client';

import React from 'react';
import { useSelectedLayoutSegment } from 'next/navigation';
import { useTranslations } from 'next-intl';
import ProfilePageHeader from '@/components/new-profile/ProfilePageHeader';
import ProfileTabs from '@/components/new-profile/ProfileTabs';
import { useUserQuery } from '@/features/profile';
import { ProfileHeader } from './ProfileHeader';
import { ProfileView } from '../getProfile';

interface ProfileHeaderWrapperProps {
  isOwnProfile: boolean;
  profile: ProfileView;
  children: React.ReactNode;
}

export default function ProfileHeaderWrapper({ isOwnProfile, profile, children }: ProfileHeaderWrapperProps) {
  const segment = useSelectedLayoutSegment();
  const tProfile = useTranslations('profileMenu');
  const tChannels = useTranslations('channels');
  const tCommon = useTranslations('common');

  const { data } = useUserQuery(profile.id);
  const hasChannel = Boolean((data ?? profile).hasChannel);
  const channelHandle = (data ?? profile).channelHandle ?? null;

  // Hide the profile cover banner, stats, and profile intro on channel pages to avoid
  // duplication — but the tab bar below always stays, so there's a way back to the
  // profile from My Channel / Channel Analytics (previously there wasn't one).
  const hideProfileHeader = segment === 'my-channel' || segment === 'channel-analytics';

  // Set the header title based on active tab
  let title = isOwnProfile ? tProfile('myProfile') : tChannels('personalProfile');
  if (segment === 'my-channel') {
    title = isOwnProfile ? tProfile('myChannel') : tCommon('channel');
  } else if (segment === 'channel-analytics') {
    title = tProfile('channelAnalytics');
  }

  return (
    <div className="pb-0">
      <ProfilePageHeader title={title} />
      {!hideProfileHeader && (
        <div className="pr-0 md:pr-4">
          <ProfileHeader isOwnProfile={isOwnProfile} initialProfileData={profile} />
        </div>
      )}
      <div className="px-4 pb-2 pt-4">
        <ProfileTabs
          isOwnProfile={isOwnProfile}
          canViewSubscriptions={Boolean(profile.canViewSubscriptions)}
          hasChannel={hasChannel}
          channelHandle={channelHandle}
        />
      </div>
      <div className="px-4">{children}</div>
    </div>
  );
}
