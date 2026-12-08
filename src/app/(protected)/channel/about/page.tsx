'use client';

import { ThemeSwitch } from '@/components/shared/misc';
import { EditChannelForm } from '@/components/channel';
import Link from 'next/link';
import { useState, useEffect } from 'react';

interface ChannelData {
  id: number;
  name: string;
  handle: string;
  about: string | null;
  category: string;
  avatar: string | null;
  banner: string | null;
  subscriberCount: number;
  videoCount: number;
  createdAt: string;
}

export default function ChannelAboutPage() {
  const [channel, setChannel] = useState<ChannelData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isEditing, setIsEditing] = useState(false);

  useEffect(() => {
    const fetchChannel = async () => {
      try {
        const response = await fetch('/api/channels/me');
        const data = await response.json();
        if (data.hasChannel) {
          setChannel(data.channel);
        }
      } catch (error) {
        console.error('Error fetching channel:', error);
      } finally {
        setIsLoading(false);
      }
    };

    fetchChannel();
  }, []);

  const handleEditSuccess = async () => {
    setIsEditing(false);
    setIsLoading(true);
    // Refetch channel data
    try {
      const response = await fetch('/api/channels/me');
      const data = await response.json();
      if (data.hasChannel) {
        setChannel(data.channel);
      }
    } catch (error) {
      console.error('Error fetching channel:', error);
    } finally {
      setIsLoading(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="text-center">
          <div className="mx-auto h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent"></div>
          <p className="mt-2 text-muted-foreground">Loading...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="px-4 pt-4">
      {/* Header */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link
            href="/channel"
            className="mb-2 inline-flex items-center text-sm text-muted-foreground hover:text-foreground">
            <svg className="mr-1 h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
            Back to Channel
          </Link>
          <h1 className="text-4xl font-bold">About</h1>
          <p className="mt-1 text-muted-foreground">Channel information and details</p>
        </div>
        <ThemeSwitch />
      </div>

      {/* Content */}
      {channel && (
        <div className="space-y-6">
          {isEditing ? (
            <div className="rounded-xl border border-border bg-card p-6 shadow-sm">
              <h2 className="mb-4 text-xl font-semibold">Edit Channel Information</h2>
              <EditChannelForm channel={channel} onSuccess={handleEditSuccess} onCancel={() => setIsEditing(false)} />
            </div>
          ) : (
            <div className="rounded-xl border border-border bg-card p-6 shadow-sm">
              <h2 className="mb-4 text-xl font-semibold">Channel Details</h2>

              <div className="space-y-4">
                <div>
                  <label className="text-sm font-medium text-muted-foreground">Channel Name</label>
                  <p className="mt-1 text-lg">{channel.name}</p>
                </div>

                <div>
                  <label className="text-sm font-medium text-muted-foreground">Handle</label>
                  <p className="mt-1 text-lg">@{channel.handle}</p>
                </div>

                <div>
                  <label className="text-sm font-medium text-muted-foreground">Description</label>
                  <p className="mt-1">{channel.about || 'No description provided'}</p>
                </div>

                <div>
                  <label className="text-sm font-medium text-muted-foreground">Category</label>
                  <p className="mt-1">{channel.category}</p>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="text-sm font-medium text-muted-foreground">Subscribers</label>
                    <p className="mt-1 text-2xl font-bold">{channel.subscriberCount}</p>
                  </div>

                  <div>
                    <label className="text-sm font-medium text-muted-foreground">Total Videos</label>
                    <p className="mt-1 text-2xl font-bold">{channel.videoCount}</p>
                  </div>
                </div>

                <div>
                  <label className="text-sm font-medium text-muted-foreground">Created</label>
                  <p className="mt-1">
                    {new Date(channel.createdAt).toLocaleDateString('en-US', {
                      year: 'numeric',
                      month: 'long',
                      day: 'numeric',
                    })}
                  </p>
                </div>
              </div>

              <button
                onClick={() => setIsEditing(true)}
                className="mt-6 rounded-lg bg-primary px-6 py-2.5 font-medium text-primary-foreground transition-colors hover:bg-primary/90">
                Edit Channel Info
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
