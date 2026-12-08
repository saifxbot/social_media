'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { ChannelTabs, ChannelVideo } from '@/components/channel/details/ChannelTabs';
import { useSessionUserData } from '@/hooks/useSessionUserData';
import NoChannelView from '@/components/new-profile/NoChannelView';
import { UploadVideoForm } from '@/components/channel';
import { ChannelBannerFallback } from '@/components/channel/ChannelBannerFallback';
import { DiscoverPostModal } from '@/components/discovery/DiscoverPostModal';
import { Camera, BadgeCheck, Pencil } from 'lucide-react';
import { useSession } from 'next-auth/react';
import { useTranslations } from 'next-intl';
import { cn } from '@/lib/cn';
import { ChannelSubscribersDialog } from '@/components/channel/ChannelSubscribersDialog';

interface ChannelData {
  id: number;
  name: string;
  handle: string;
  about: string | null;
  category?: string | null;
  avatar: string | null;
  banner: string | null;
  createdAt?: string | null;
  subscriberCount: number;
  videoCount: number;
  owner?: {
    id: string;
    name: string;
    username: string;
    image: string | null;
  } | null;
}

export default function MyChannelPage() {
  const router = useRouter();
  const params = useParams<{ username: string }>();
  const { data: session } = useSession();
  const tChannels = useTranslations('channels');
  const [user] = useSessionUserData();
  const isOwnProfile = session?.user && (session.user as any).username === params.username;
  const [channel, setChannel] = useState<ChannelData | null>(null);
  const [videos, setVideos] = useState<ChannelVideo[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingVideos, setIsLoadingVideos] = useState(false);
  const [showSubscribers, setShowSubscribers] = useState(false);
  const [hasChannel, setHasChannel] = useState<boolean | null>(null);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [isUploadingBanner, setIsUploadingBanner] = useState(false);
  const [showUploadForm, setShowUploadForm] = useState(false);
  const [activeTab, setActiveTab] = useState('home');
  const [isEditingAbout, setIsEditingAbout] = useState(false);
  const [aboutDraft, setAboutDraft] = useState('');
  const [isSavingAbout, setIsSavingAbout] = useState(false);
  const [aboutExpanded, setAboutExpanded] = useState(false);
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const bannerInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const load = async () => {
      try {
        let channelData: ChannelData | null = null;
        let foundChannel = false;

        if (isOwnProfile) {
          const res = await fetch('/api/channels/me');
          const data = await res.json();
          foundChannel = data.hasChannel;
          channelData = data.hasChannel ? data.channel : null;
        } else {
          // Visiting someone else's profile — fetch their channel by handle
          const res = await fetch(`/api/channels/${params.username}`);
          if (res.ok) {
            const data = await res.json();
            channelData = data.channel ?? null;
            foundChannel = !!channelData;
          }
        }

        setHasChannel(foundChannel);
        if (foundChannel && channelData) {
          setChannel(channelData);
          setIsLoadingVideos(true);
          const vRes = await fetch(`/api/channels/${channelData.handle}/videos`);
          if (vRes.ok) {
            const vData = await vRes.json();
            setVideos(vData.videos || []);
          }
          setIsLoadingVideos(false);
        }
      } catch (err) {
        console.error('Error loading channel:', err);
        setHasChannel(false);
      } finally {
        setIsLoading(false);
      }
    };
    if (isOwnProfile !== undefined) load();
  }, [isOwnProfile, params.username]);

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !channel) return;

    setIsUploadingAvatar(true);
    try {
      const formData = new FormData();
      formData.append('channelId', String(channel.id));
      formData.append('name', channel.name);
      formData.append('avatar', file);

      const res = await fetch('/api/channels/update', { method: 'PUT', body: formData });
      const data = await res.json();
      if (res.ok && data.channel) {
        setChannel((prev) => (prev ? { ...prev, avatar: data.channel.avatar } : prev));
      }
    } catch (err) {
      console.error('Failed to update avatar', err);
    } finally {
      setIsUploadingAvatar(false);
    }
  };

  const handleBannerChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !channel) return;

    setIsUploadingBanner(true);
    try {
      const formData = new FormData();
      formData.append('channelId', String(channel.id));
      formData.append('name', channel.name);
      formData.append('banner', file);

      const res = await fetch('/api/channels/update', { method: 'PUT', body: formData });
      const data = await res.json();
      if (res.ok && data.channel) {
        setChannel((prev) => (prev ? { ...prev, banner: data.channel.banner } : prev));
      }
    } catch (err) {
      console.error('Failed to update banner', err);
    } finally {
      setIsUploadingBanner(false);
    }
  };

  const handleSaveAbout = async () => {
    if (!channel) return;

    setIsSavingAbout(true);
    try {
      const formData = new FormData();
      formData.append('channelId', String(channel.id));
      formData.append('name', channel.name);
      formData.append('about', aboutDraft.trim());

      const res = await fetch('/api/channels/update', { method: 'PUT', body: formData });
      const data = await res.json();
      if (res.ok && data.channel) {
        setChannel((prev) => (prev ? { ...prev, about: data.channel.about } : prev));
        setIsEditingAbout(false);
      }
    } catch (err) {
      console.error('Failed to update channel description', err);
    } finally {
      setIsSavingAbout(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex min-h-[200px] items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      </div>
    );
  }

  if (!hasChannel || !channel) {
    if (!isOwnProfile) {
      return (
        <div className="flex min-h-[200px] items-center justify-center text-muted-foreground">
          This user doesn&apos;t have a channel yet.
        </div>
      );
    }
    return <NoChannelView onChannelApproved={(handle) => router.push(`/${handle}/my-channel`)} />;
  }

  // Only show banner + avatar on the Home tab
  const showHeader = activeTab === 'home';

  return (
    <div className="flex flex-col gap-4 py-4">
      {/* Channel banner — only on Home tab */}
      {showHeader && (
        <div className="group/banner relative mb-2 h-[200px] w-full overflow-hidden rounded-3xl bg-gradient-to-br from-primary/30 to-primary/10 drop-shadow-md sm:h-[240px]">
          {channel.banner ? (
            <img
              src={channel.banner}
              className="h-full w-full object-cover object-top"
              alt={`${channel.name} banner`}
            />
          ) : (
            <ChannelBannerFallback name={channel.name} textClassName="text-3xl sm:text-4xl" />
          )}

          {/* Upload/Change Banner Button overlay */}
          {isOwnProfile && (
            <div className="absolute bottom-4 end-4 z-10">
              <button
                onClick={() => bannerInputRef.current?.click()}
                disabled={isUploadingBanner}
                className="flex items-center gap-2 rounded-full bg-black/60 px-4 py-2 text-xs font-semibold text-white shadow-sm backdrop-blur-sm transition-all hover:bg-black/80">
                {isUploadingBanner ? (
                  <div className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                ) : (
                  <Camera className="h-4 w-4" />
                )}
                <span>{tChannels('changeCover')}</span>
              </button>
              <input
                ref={bannerInputRef}
                type="file"
                accept="image/*"
                onChange={handleBannerChange}
                className="hidden"
              />
            </div>
          )}
        </div>
      )}

      {/* YouTube-style channel header — only on Home tab */}
      {showHeader && (
        <div className="mt-4 flex flex-col gap-5 px-1 md:flex-row md:items-start md:gap-8">
          {/* Avatar */}
          <div className="relative shrink-0">
            <div
              className="relative h-24 w-24 cursor-pointer overflow-hidden rounded-full border border-border bg-muted md:h-32 md:w-32"
              onClick={() => !isUploadingAvatar && avatarInputRef.current?.click()}>
              {channel.avatar ? (
                <img src={channel.avatar} alt={channel.name} className="h-full w-full object-cover" />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-4xl font-bold text-primary">
                  {channel.name.charAt(0).toUpperCase()}
                </div>
              )}
              {isOwnProfile && (
                <div className="absolute inset-0 flex items-center justify-center rounded-full bg-black/40 opacity-0 transition-opacity hover:opacity-100">
                  {isUploadingAvatar ? (
                    <div className="h-5 w-5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                  ) : (
                    <Camera className="h-5 w-5 text-white" />
                  )}
                </div>
              )}
            </div>
            <input ref={avatarInputRef} type="file" accept="image/*" onChange={handleAvatarChange} className="hidden" />
          </div>

          {/* Channel info */}
          <div className="min-w-0 flex-1">
            {/* Name */}
            <h1 className="flex items-center gap-1.5 text-2xl font-bold tracking-tight text-foreground md:text-4xl">
              {channel.name}
              <BadgeCheck className="h-5 w-5 shrink-0 text-primary" />
            </h1>

            {/* Basic details — YouTube-style meta line */}
            <div className="mt-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-sm text-muted-foreground">
              <span className="font-semibold text-foreground">@{channel.handle}</span>
              <span>•</span>
              {isOwnProfile ? (
                <button
                  type="button"
                  onClick={() => setShowSubscribers(true)}
                  className="rounded hover:text-foreground hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  aria-label="View subscribers">
                  {(channel.subscriberCount ?? 0).toLocaleString()} followers
                </button>
              ) : (
                <span>{(channel.subscriberCount ?? 0).toLocaleString()} followers</span>
              )}
              <span>•</span>
              <span>{(channel.videoCount ?? 0).toLocaleString()} videos</span>
              {channel.category && (
                <>
                  <span>•</span>
                  <span>{formatCategory(channel.category)}</span>
                </>
              )}
              {channel.createdAt && (
                <>
                  <span>•</span>
                  <span>
                    Joined{' '}
                    {new Date(channel.createdAt).toLocaleDateString(undefined, {
                      year: 'numeric',
                      month: 'short',
                      day: 'numeric',
                    })}
                  </span>
                </>
              )}
            </div>

            {/* Description */}
            {isEditingAbout ? (
              <div className="mt-3 flex max-w-2xl flex-col gap-2">
                <textarea
                  autoFocus
                  rows={4}
                  maxLength={1000}
                  value={aboutDraft}
                  onChange={(e) => setAboutDraft(e.target.value)}
                  placeholder="Tell viewers about your channel"
                  className={cn(
                    'w-full resize-none rounded-xl border bg-background p-3 text-sm text-foreground outline-none',
                    aboutDraft.length > 1000
                      ? 'border-red-500 focus:border-red-500'
                      : aboutDraft.length === 1000
                        ? 'border-amber-500/80 focus:border-amber-500'
                        : 'border-border focus:border-primary',
                  )}
                />
                <div className="flex items-center justify-between text-xs">
                  <div>
                    {aboutDraft.length > 1000 ? (
                      <p className="font-medium text-red-500">Description cannot exceed 1,000 characters.</p>
                    ) : aboutDraft.length === 1000 ? (
                      <p className="font-medium text-amber-500">Maximum character limit reached (1,000 characters).</p>
                    ) : null}
                  </div>
                  <div className="flex items-center gap-3">
                    <span
                      className={cn(
                        'text-muted-foreground',
                        aboutDraft.length > 1000 && 'font-semibold text-red-500',
                        aboutDraft.length === 1000 && 'font-semibold text-amber-500',
                        aboutDraft.length >= 900 && aboutDraft.length < 1000 && 'text-amber-600 dark:text-amber-400',
                      )}>
                      {aboutDraft.length}/1000
                    </span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setIsEditingAbout(false)}
                        disabled={isSavingAbout}
                        className="rounded-full border border-border px-4 py-1.5 text-xs font-semibold text-muted-foreground transition-colors hover:bg-gray-100 disabled:opacity-50 dark:hover:bg-gray-800">
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={handleSaveAbout}
                        disabled={isSavingAbout || aboutDraft.length > 1000}
                        className="rounded-full bg-primary px-4 py-1.5 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-50">
                        {isSavingAbout ? 'Saving…' : 'Save'}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="mt-2 min-w-0 max-w-2xl">
                {channel.about ? (
                  <>
                    <p
                      className={`whitespace-pre-line break-words break-all [overflow-wrap:anywhere] text-sm leading-relaxed text-muted-foreground ${
                        aboutExpanded ? '' : 'line-clamp-2'
                      }`}>
                      {channel.about}
                    </p>
                    <button
                      type="button"
                      onClick={() => setAboutExpanded((v) => !v)}
                      className="mt-0.5 text-sm font-semibold text-foreground hover:underline">
                      {aboutExpanded ? 'Show less' : '...more'}
                    </button>
                  </>
                ) : (
                  isOwnProfile && <p className="text-sm italic text-muted-foreground">No description yet.</p>
                )}
              </div>
            )}

            {/* Owner actions */}
            {isOwnProfile && !isEditingAbout && (
              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setAboutDraft(channel.about ?? '');
                    setIsEditingAbout(true);
                  }}
                  className="flex items-center gap-1.5 rounded-full bg-gray-100 px-4 py-2 text-sm font-semibold text-foreground transition-colors hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700">
                  <Pencil className="h-3.5 w-3.5" />
                  {channel.about ? 'Edit description' : 'Add description'}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('studio')}
                  className="rounded-full bg-gray-100 px-4 py-2 text-sm font-semibold text-foreground transition-colors hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700">
                  Customize channel
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('videos')}
                  className="rounded-full bg-gray-100 px-4 py-2 text-sm font-semibold text-foreground transition-colors hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700">
                  Manage videos
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {showUploadForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-border bg-card p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-2xl font-bold">Upload Video</h2>
              <button onClick={() => setShowUploadForm(false)} className="rounded-full p-2 hover:bg-accent">
                <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <UploadVideoForm
              channelId={channel.id}
              onSuccess={() => {
                setShowUploadForm(false);
                setIsLoadingVideos(true);
                setChannel((prev) => (prev ? { ...prev, videoCount: prev.videoCount + 1 } : prev));
                fetch(`/api/channels/${channel.handle}/videos`)
                  .then((r) => r.json())
                  .then((d) => setVideos(d.videos || []))
                  .finally(() => setIsLoadingVideos(false));
              }}
              onCancel={() => setShowUploadForm(false)}
            />
          </div>
        </div>
      )}

      <ChannelTabs
        videos={videos}
        isLoading={isLoadingVideos}
        handle={channel.handle}
        isOwner={isOwnProfile}
        ownerId={isOwnProfile ? user?.id || '' : channel.owner?.id || ''}
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        channel={channel}
        onChannelUpdate={(updated) => setChannel((prev) => (prev ? { ...prev, ...updated } : prev))}
      />
      <DiscoverPostModal />
      {isOwnProfile && (
        <ChannelSubscribersDialog channelId={channel.id} open={showSubscribers} onOpenChange={setShowSubscribers} />
      )}
    </div>
  );
}

/** Turns an enum-style category (e.g. "HEALTH_FITNESS") into a readable label ("Health Fitness"). */
function formatCategory(category: string) {
  return category
    .split('_')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(' ');
}
