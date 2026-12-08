import React from 'react';
import { getTranslations } from 'next-intl/server';
import { getProfile } from '../../getProfile';
import { DiscoverProfiles, DiscoverSearch } from '@/components/discovery';

export async function generateMetadata(props: { params: Promise<{ username: string }> }) {
  const params = await props.params;
  const profile = await getProfile(params.username);
  return {
    title: `Friends | ${profile?.name || 'User'}`,
  };
}

export default async function ProfileFriendsPage(props: { params: Promise<{ username: string }> }) {
  const params = await props.params;
  const profile = await getProfile(params.username);
  const t = await getTranslations('friends');

  return (
    <div className="space-y-6 p-4">
      <div>
        <h2 className="text-xl font-bold text-foreground">{t('friendsOfName', { name: profile?.name ?? '' })}</h2>
        <p className="text-xs text-muted-foreground">{t('usersConnectedWith', { name: profile?.name ?? '' })}</p>
      </div>

      <DiscoverSearch label={t('searchFriendsLabel')} />
      <DiscoverProfiles followingOf={profile?.id} />
    </div>
  );
}
