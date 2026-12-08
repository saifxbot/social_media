'use client';

import { NoChannelView } from '@/components/channel';
import { ChannelDashboard } from '@/components/channel';
import { useEffect, useState } from 'react';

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

export default function ChannelPage() {
  const [channelData, setChannelData] = useState<ChannelData | null>(null);
  const [hasChannel, setHasChannel] = useState<boolean | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const checkChannel = async () => {
    try {
      const response = await fetch('/api/channels/me');
      const data = await response.json();
      setHasChannel(data.hasChannel);
      setChannelData(data.channel);
    } catch (error) {
      console.error('Error checking channel:', error);
      setHasChannel(false);
      setChannelData(null);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    checkChannel();
  }, []);

  const handleChannelCreated = () => {
    // Refresh the channel status
    checkChannel();
  };

  const handleChannelDeleted = () => {
    // Refresh the channel status
    checkChannel();
  };

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="text-center">
          <div className="mx-auto h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
          <p className="mt-2 text-muted-foreground">Loading...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="px-4 pt-4">
      {hasChannel && channelData ? (
        <ChannelDashboard channel={channelData} onChannelDeleted={handleChannelDeleted} />
      ) : (
        <NoChannelView onChannelCreated={handleChannelCreated} />
      )}
    </div>
  );
}
