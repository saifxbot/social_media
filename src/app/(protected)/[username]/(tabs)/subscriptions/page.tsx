import React from 'react';
import { getProfile } from '../../getProfile';
import prisma from '@/lib/prisma/prisma';
import Link from 'next/link';
import { LockKeyhole } from 'lucide-react';
import { notFound } from 'next/navigation';
import { AmanahEmptyState } from '@/components/shared/amanah';
import { getTranslations } from 'next-intl/server';

export async function generateMetadata(props: { params: Promise<{ username: string }> }) {
  const params = await props.params;
  const profile = await getProfile(params.username);
  const t = await getTranslations('settings');
  return {
    title: profile?.canViewSubscriptions
      ? t('subscriptionsMetaTitle', { name: profile.name })
      : t('subscriptionsMetaTitleFallback'),
  };
}

export default async function ProfileSubscriptionsPage(props: { params: Promise<{ username: string }> }) {
  const params = await props.params;
  const profile = await getProfile(params.username);
  if (!profile) notFound();

  const t = await getTranslations('settings');
  const tVideos = await getTranslations('videos');

  if (!profile.canViewSubscriptions) {
    return (
      <div className="p-4">
        <AmanahEmptyState
          icon={<LockKeyhole className="h-8 w-8" />}
          title={t('subscriptionsArePrivate')}
          description={t('subscriptionsArePrivateDescription', { name: profile.name })}
          className="max-w-none rounded-2xl border border-dashed border-border/70 py-16"
        />
      </div>
    );
  }

  const subscriptions = await prisma.subscription.findMany({
    where: { userId: profile.id },
    include: {
      channel: {
        select: {
          id: true,
          name: true,
          about: true,
          avatar: true,
          handle: true,
          _count: {
            select: { subscribers: true, videos: true },
          },
        },
      },
    },
  });

  return (
    <div className="space-y-6 p-4">
      <div>
        <h2 className="text-xl font-bold text-foreground">{t('subscriptions')}</h2>
        <p className="text-xs text-muted-foreground">{t('subscriptionsByUser', { name: profile.name })}</p>
      </div>

      {subscriptions.length > 0 ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3">
          {subscriptions.map(({ channel }) => {
            const channelHref = channel.handle ? `/channels/${channel.handle}` : `/channel/${channel.id}`;
            return (
              <Link
                key={channel.id}
                href={channelHref}
                className="flex items-center gap-3 rounded-2xl border border-border/60 bg-card/60 p-4 transition-all hover:border-primary/40 hover:shadow-md">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  {channel.avatar ? (
                    <img src={channel.avatar} alt="" className="h-12 w-12 rounded-xl object-cover" />
                  ) : (
                    <span className="text-lg font-bold">{channel.name.trim().charAt(0).toUpperCase()}</span>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <h4 className="truncate text-sm font-semibold text-foreground">{channel.name}</h4>
                  {channel.about && <p className="truncate text-xs text-muted-foreground">{channel.about}</p>}
                  <div className="mt-1 flex items-center gap-2 text-[10px] text-muted-foreground/80">
                    <span>{tVideos('subscribers', { count: channel._count.subscribers })}</span>
                    <span>•</span>
                    <span>{t('videosCount', { count: channel._count.videos })}</span>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-border/70 p-8 text-center text-xs text-muted-foreground">
          {t('noChannelSubscriptionsYet')}
        </div>
      )}
    </div>
  );
}
