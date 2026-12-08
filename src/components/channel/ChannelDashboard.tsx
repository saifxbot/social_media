'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ModerationStatus } from '@/types/definitions';
import { Check, Ban, EyeOff, CircleQuestionMark, XCircle } from 'lucide-react';
import { ChannelBannerFallback } from './ChannelBannerFallback';
import { DashboardActionCard } from './DashboardActionCard';
import { ChannelSubscribersDialog } from './ChannelSubscribersDialog';
import { useDialogs } from '@/hooks/useDialogs';

interface ChannelData {
  id: number;
  name: string;
  handle: string;
  about: string | null;
  avatar: string | null;
  banner: string | null;
  subscriberCount: number;
  videoCount: number;
  createdAt: string;
  moderationStatus: string;
  moderationReason: string | null;
  moderatedAt: string | null;
}

interface ChannelDashboardProps {
  channel: ChannelData;
  onChannelDeleted: () => void;
}

export function ChannelDashboard({ channel, onChannelDeleted }: ChannelDashboardProps) {
  const router = useRouter();
  const { alert } = useDialogs();
  const [isDeleting, setIsDeleting] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [showSubscribers, setShowSubscribers] = useState(false);

  function getChannelStatus(moderationStatus: string) {
    if (moderationStatus === ModerationStatus.REMOVED_BY_ADMIN) {
      return {
        status: 'Terminated',
        icon: <XCircle className="h-5 w-5 text-red-500" />,
        color: 'text-red-500',
      };
    }

    if (moderationStatus === ModerationStatus.ACTIVE) {
      return {
        status: 'Active',
        icon: <Check className="h-5 w-5 text-green-500" />,
        color: 'text-green-500',
      };
    }

    if (moderationStatus === ModerationStatus.SUSPENDED) {
      return {
        status: 'Suspended',
        icon: <Ban className="h-5 w-5 text-yellow-500" />,
        color: 'text-yellow-500',
      };
    }

    if (moderationStatus === ModerationStatus.HIDDEN) {
      return {
        status: 'Hidden',
        icon: <EyeOff className="h-5 w-5 text-gray-500" />,
        color: 'text-gray-500',
      };
    }
    return {
      status: 'Unknown',
      icon: <CircleQuestionMark className="h-5 w-5 text-gray-500" />,
      color: 'text-gray-500',
    };
  }

  const handleDelete = async () => {
    setIsDeleting(true);
    try {
      const response = await fetch(`/api/channels/delete?id=${channel.id}`, {
        method: 'DELETE',
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to delete channel');
      }

      // Success - notify parent to refresh
      onChannelDeleted();
    } catch (error) {
      console.error('Error deleting channel:', error);
      alert({
        title: 'Could not delete channel',
        message: error instanceof Error ? error.message : 'Please try again.',
      });
      setIsDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Channel Header */}
      <div className="overflow-hidden rounded-xl border border-border bg-card shadow-sm">
        {/* Banner */}
        <div className="relative h-32 bg-gradient-to-r from-primary/20 to-primary/5 sm:h-40">
          {channel.banner ? (
            <img src={channel.banner} alt="Channel banner" className="h-full w-full object-cover" />
          ) : (
            <ChannelBannerFallback name={channel.name} textClassName="text-3xl" />
          )}
        </div>

        {/* Channel Info */}
        <div className="px-6 pb-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
            {/* Avatar — overlaps the banner edge */}
            <div className="relative z-10 -mt-12 h-24 w-24 flex-shrink-0 overflow-hidden rounded-full bg-card ring-4 ring-card sm:-mt-14 sm:h-28 sm:w-28">
              {channel.avatar ? (
                <img src={channel.avatar} alt={channel.name} className="h-full w-full object-cover" />
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-primary/10 text-3xl font-bold text-primary">
                  {channel.name[0].toUpperCase()}
                </div>
              )}
            </div>

            {/* Details */}
            <div className="min-w-0 flex-1 sm:pb-1">
              <h2 className="truncate text-2xl font-bold">{channel.name}</h2>
              <p className="text-sm text-muted-foreground">@{channel.handle}</p>
              {channel.about && <p className="mt-2 text-sm">{channel.about}</p>}

              <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
                <button
                  type="button"
                  onClick={() => setShowSubscribers(true)}
                  className="rounded hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  aria-label="View subscribers">
                  <span className="font-semibold">{channel.subscriberCount}</span>
                  <span className="ml-1 text-muted-foreground">
                    {channel.subscriberCount === 1 ? 'subscriber' : 'subscribers'}
                  </span>
                </button>
                <div>
                  <span className="font-semibold">{channel.videoCount}</span>
                  <span className="ml-1 text-muted-foreground">videos</span>
                </div>
                <div className="inline-flex items-center gap-1.5">
                  <span className={`font-semibold ${getChannelStatus(channel.moderationStatus).color}`}>
                    {getChannelStatus(channel.moderationStatus).status}
                  </span>
                  <span className="inline-flex [&>svg]:h-4 [&>svg]:w-4">
                    {getChannelStatus(channel.moderationStatus).icon}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Dashboard Actions */}
      {channel.moderationStatus === ModerationStatus.ACTIVE && (
        <div className="grid gap-4 md:grid-cols-3">
          <DashboardActionCard
            title="Videos"
            description="Manage your uploaded videos"
            buttonText="View Videos"
            buttonVariant="primary"
            onButtonClick={() => router.push(`/${channel.handle}/my-channel`)}
          />

          <DashboardActionCard
            title="Playlists"
            description="Organize your content"
            buttonText="View Playlists"
            onButtonClick={() => router.push('/channel/playlists')}
          />

          <DashboardActionCard
            title="About"
            description="Edit channel information"
            buttonText="View About"
            onButtonClick={() => router.push('/channel/about')}
          />
        </div>
      )}

      {/* Delete Channel Section */}
      {channel.moderationStatus === ModerationStatus.ACTIVE && (
        <div className="rounded-xl border border-red-500/20 bg-red-500/5 p-6">
          <h3 className="font-semibold text-red-500">Danger Zone</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Permanently delete this channel and all associated content. This action cannot be undone.
          </p>

          {!showDeleteConfirm ? (
            <button
              onClick={() => setShowDeleteConfirm(true)}
              className="mt-4 rounded-lg border border-red-500 px-4 py-2 text-sm font-medium text-red-500 transition-colors hover:bg-red-500/10">
              Delete Channel
            </button>
          ) : (
            <div className="mt-4 space-y-3">
              <p className="text-sm font-medium text-red-500">Are you sure? This cannot be undone!</p>
              <div className="flex gap-2">
                <button
                  onClick={handleDelete}
                  disabled={isDeleting}
                  className="rounded-lg bg-red-500 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-red-600 disabled:opacity-50">
                  {isDeleting ? 'Deleting...' : 'Yes, Delete Permanently'}
                </button>
                <button
                  onClick={() => setShowDeleteConfirm(false)}
                  disabled={isDeleting}
                  className="rounded-lg border border-border px-4 py-2 text-sm font-medium transition-colors hover:bg-accent disabled:opacity-50">
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      <ChannelSubscribersDialog channelId={channel.id} open={showSubscribers} onOpenChange={setShowSubscribers} />
    </div>
  );
}
