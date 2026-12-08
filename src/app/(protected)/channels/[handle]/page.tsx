'use client';

import { useSession } from 'next-auth/react';
import Link from 'next/link';
import { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';
import { useSessionUserData } from '@/hooks/useSessionUserData';
import { DashboardNavbar } from '@/components/shared/dashboard';
import { ThemeSwitch } from '@/components/shared/misc';
import {
  MessageButton,
  NotificationBellButton,
  ProfileIconDropdown,
  SettingsButton,
  SupportButton,
} from '@/components/shared/layouts';
import { ChannelBanner } from '@/components/channel/details/Banner';
import { ChannelTabs, ChannelVideo } from '@/components/channel/details/ChannelTabs';
import { ChannelDetailsSkeleton } from '@/components/shared/loading/ChannelDetailsSkeleton';
import { DiscoverPostModal } from '@/components/discovery/DiscoverPostModal';
import { ChevronLeft } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { trackConfirmedAction } from '@/lib/event-tracker';
import {
  getPendingSearchResult,
  reportSearchResultConsumed,
  SEARCH_CONSUMPTION_MS,
} from '@/lib/analytics/search-result-consumption';

interface Channel {
  id: number;
  name: string;
  handle: string;
  about: string | null;
  avatar: string | null;
  banner: string | null;
  owner: {
    id: string;
    name: string;
    username: string | null;
    image: string | null;
  };
  subscriberCount: number;
  videoCount: number;
  createdAt: string;
  isSubscribed: boolean;
}

export default function ChannelPublicPage() {
  const t = useTranslations('channels');
  const tCommon = useTranslations('common');
  const tVideos = useTranslations('videos');
  const params = useParams() as { handle: string };
  const handle = params.handle;
  const [user] = useSessionUserData();
  const { data: session } = useSession();
  const viewerId = session?.user?.id;

  const [channel, setChannel] = useState<Channel | null>(null);
  const channelId = channel?.id;
  const [videos, setVideos] = useState<ChannelVideo[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingVideos, setIsLoadingVideos] = useState(true);
  const [requestHandle, setRequestHandle] = useState(handle);
  const [videoError, setVideoError] = useState(false);
  const [videoRetry, setVideoRetry] = useState(0);
  const [isSubscribed, setIsSubscribed] = useState(false);
  const [isSubscribing, setIsSubscribing] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    setRequestHandle(handle);
    setIsLoading(true);
    setIsLoadingVideos(true);
    setChannel(null);
    setVideos([]);
    setError('');
    setVideoError(false);

    const fetchChannel = async () => {
      try {
        const response = await fetch(`/api/channels/${encodeURIComponent(handle)}`, { signal: controller.signal });
        if (!active) return;
        if (!response.ok) {
          setError(t('channelNotFound'));
          return;
        }
        const data = await response.json();
        if (!active) return;
        setChannel(data.channel);
        setIsSubscribed(data.channel.isSubscribed);
      } catch (err) {
        if (!active) return;
        console.error('Error fetching channel:', err);
        setError(t('failedToLoad'));
      } finally {
        if (active) setIsLoading(false);
      }
    };

    fetchChannel();
    return () => {
      active = false;
      controller.abort();
    };
  }, [handle, t]);

  // Reveal the channel header as soon as it is ready; videos keep their own skeleton.
  const channelHandle = channel?.handle;
  useEffect(() => {
    if (!channelHandle) return;
    const controller = new AbortController();
    let active = true;
    setIsLoadingVideos(true);
    setVideoError(false);

    const fetchVideos = async () => {
      try {
        const response = await fetch(`/api/channels/${encodeURIComponent(channelHandle)}/videos`, {
          signal: controller.signal,
        });
        if (!response.ok) throw new Error('Failed to load channel videos');
        const data = await response.json();
        if (active) setVideos(data.videos || []);
      } catch (err) {
        if (active) {
          console.error('Error fetching channel videos:', err);
          setVideoError(true);
        }
      } finally {
        if (active) setIsLoadingVideos(false);
      }
    };

    fetchVideos();
    return () => {
      active = false;
      controller.abort();
    };
  }, [channelHandle, videoRetry]);

  // A channel result counts as consumed only after 30 foreground seconds on its destination page.
  useEffect(() => {
    if (channelId === undefined || !viewerId || !getPendingSearchResult(viewerId, 'channel', channelId)) return;
    let activeMs = 0;
    let lastTick = performance.now();
    const timer = window.setInterval(() => {
      const now = performance.now();
      const delta = Math.max(0, Math.min(now - lastTick, 1000));
      lastTick = now;
      if (!getPendingSearchResult(viewerId, 'channel', channelId)) {
        window.clearInterval(timer);
        return;
      }
      if (document.visibilityState !== 'visible' || !document.hasFocus()) return;
      activeMs += delta;
      if (activeMs >= SEARCH_CONSUMPTION_MS) {
        reportSearchResultConsumed({
          userId: viewerId,
          resultType: 'channel',
          resultContentId: channelId,
          activeConsumptionMs: activeMs,
        });
        window.clearInterval(timer);
      }
    }, 250);
    return () => window.clearInterval(timer);
  }, [channelId, viewerId]);

  const handleSubscribeToggle = async () => {
    if (!channel) return;
    setIsSubscribing(true);
    try {
      const method = isSubscribed ? 'DELETE' : 'POST';
      const response = await fetch(`/api/channels/${handle}/subscribe`, { method });
      if (!response.ok) return;
      const data = await response.json();
      setIsSubscribed(data.subscribed);
      if (method === 'POST' && data.subscribed === true) trackConfirmedAction('subscribe');
      const channelResponse = await fetch(`/api/channels/${handle}`);
      if (channelResponse.ok) {
        const channelData = await channelResponse.json();
        setChannel(channelData.channel);
      }
    } catch (err) {
      console.error('Error toggling subscription:', err);
    } finally {
      setIsSubscribing(false);
    }
  };

  const navIcons = (
    <>
      <SettingsButton />
      <SupportButton />
      <NotificationBellButton />
      <MessageButton />
      <ThemeSwitch />
      <ProfileIconDropdown />
    </>
  );

  if (isLoading || requestHandle !== handle) {
    return (
      <div className="flex flex-col">
        <DashboardNavbar
          title={
            <div className="flex items-center gap-3">
              <Link href="/channels" className="flex items-center text-muted-foreground hover:text-primary">
                <ChevronLeft className="h-4 w-4" />
              </Link>
              <span>{t('personalProfile')}</span>
            </div>
          }
          trailing={navIcons}
        />
        <ChannelDetailsSkeleton />
      </div>
    );
  }

  if (error || !channel) {
    return (
      <div className="flex flex-col">
        <DashboardNavbar
          title={
            <div className="flex items-center gap-3">
              <Link href="/channels" className="flex items-center text-muted-foreground hover:text-primary">
                <ChevronLeft className="h-4 w-4" />
              </Link>
              <span>{t('personalProfile')}</span>
            </div>
          }
          trailing={navIcons}
        />
        <div className="p-6">
          <div className="rounded-xl border border-red-500 bg-red-500/10 p-8 text-center">
            <h2 className="mb-2 text-xl font-semibold text-red-500">{t('channelNotFoundTitle')}</h2>
            <p className="text-muted-foreground">{t('channelNotFoundDescription')}</p>
          </div>
        </div>
      </div>
    );
  }

  const isOwner = user?.id === channel.owner.id;

  return (
    <div className="flex flex-col">
      <DashboardNavbar
        title={
          <div className="flex items-center gap-3">
            <Link href="/channels" className="flex items-center text-muted-foreground hover:text-primary">
              <ChevronLeft className="h-4 w-4" />
            </Link>
            <span>{t('personalProfile')}</span>
          </div>
        }
        trailing={navIcons}
      />

      <div className="flex flex-col">
        {/* Full-width banner section */}
        <div className="px-3 pt-4">
          <ChannelBanner
            channelId={channel.id}
            name={channel.name}
            handle={channel.handle}
            avatar={channel.avatar}
            banner={channel.banner}
            about={channel.about}
            subscriberCount={channel.subscriberCount}
            videoCount={channel.videoCount}
            isSubscribed={isSubscribed}
            isSubscribing={isSubscribing}
            isOwner={isOwner}
            onSubscribeToggle={handleSubscribeToggle}
          />
        </div>
        <div className="mt-4 px-6">
          {videoError ? (
            <div role="alert" className="my-8 space-y-3 rounded-2xl border border-border bg-card p-6 text-center">
              <p>{tCommon('networkError')}</p>
              <button
                type="button"
                className="rounded-full border border-border px-4 py-2 text-sm font-medium"
                onClick={() => {
                  setVideoError(false);
                  setIsLoadingVideos(true);
                  setVideoRetry((value) => value + 1);
                }}>
                {tVideos('retry')}
              </button>
            </div>
          ) : (
            <ChannelTabs
              videos={videos}
              isLoading={isLoadingVideos}
              handle={handle}
              isOwner={isOwner}
              ownerId={channel.owner.id}
              channel={channel}
              onChannelUpdate={(updated) => setChannel((prev) => (prev ? { ...prev, ...updated } : prev))}
            />
          )}
        </div>
      </div>
      <DiscoverPostModal />
    </div>
  );
}
