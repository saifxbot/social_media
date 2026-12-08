'use client';

import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { LivePlayer } from '@/components/channel/live/LivePlayer';
import { LiveChat } from '@/components/channel/live/LiveChat';
import { ArrowLeft } from 'lucide-react';

interface StreamData {
  id: string;
  title: string;
  description?: string;
  viewerCount: number;
  startedAt?: string;
  playbackUrl: string;
  webrtcPlaybackUrl: string;
  postId?: number | null;
}

interface ChannelData {
  name: string;
  handle: string;
  avatar: string | null;
}

export default function LiveStreamPage() {
  const params = useParams<{ streamId: string }>();
  const router = useRouter();
  const [stream, setStream] = useState<StreamData | null>(null);
  const [channel, setChannel] = useState<ChannelData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  // Bootstrap socket server on mount
  useEffect(() => {
    fetch('/api/socket')
      .then((res) => {
        if (!res.ok) console.error('Failed to bootstrap socket server');
      })
      .catch((err) => console.error('Error bootstrapping socket server:', err));
  }, []);

  useEffect(() => {
    const fetchStream = async () => {
      try {
        // We need to find the stream by ID — use the streams API with single stream ID query
        const res = await fetch(`/api/live/streams?id=${params.streamId}`);
        if (!res.ok) throw new Error('Failed to fetch stream');

        const data = await res.json();
        const found = data.stream;

        if (!found) {
          setError('This live stream has ended or does not exist.');
          setIsLoading(false);
          return;
        }

        const llhlsBase = process.env.NEXT_PUBLIC_OME_LLHLS_BASE_URL || 'http://localhost:3335';
        const webrtcBase = process.env.NEXT_PUBLIC_OME_WEBRTC_SIGNALING_URL || 'ws://localhost:3334';

        setStream({
          id: found.id,
          title: found.title,
          description: found.description,
          viewerCount: found.viewerCount,
          startedAt: found.startedAt,
          playbackUrl: found.playbackUrl || `${llhlsBase}/live/${found.streamKey}/llhls.m3u8`,
          webrtcPlaybackUrl: `${webrtcBase}/live/${found.streamKey}`,
          postId: found.postId,
        });

        setChannel({
          name: found.channel.name,
          handle: found.channel.handle,
          avatar: found.channel.avatar,
        });
      } catch (err: any) {
        console.error('Error fetching stream:', err);
        setError('Failed to load stream. Please try again.');
      } finally {
        setIsLoading(false);
      }
    };

    fetchStream();
  }, [params.streamId]);

  // Poll active stream status to keep the viewer count in sync
  useEffect(() => {
    if (!stream?.id || !channel?.handle) return;

    const interval = setInterval(async () => {
      try {
        const res = await fetch(`/api/live/active?channelHandle=${channel.handle}`);
        if (res.ok) {
          const data = await res.json();
          if (data.isLive && data.stream) {
            setStream((prev) =>
              prev
                ? {
                    ...prev,
                    viewerCount: data.stream.viewerCount,
                    postId: data.stream.postId || prev.postId,
                  }
                : null,
            );
          } else {
            setError('This live stream has ended.');
          }
        }
      } catch (err) {
        console.error('Error polling stream stats:', err);
      }
    }, 10000); // Poll every 10 seconds

    return () => clearInterval(interval);
  }, [stream?.id, channel?.handle]);

  if (isLoading) {
    return (
      <div className="flex min-h-[400px] items-center justify-center">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      </div>
    );
  }

  if (error || !stream) {
    return (
      <div className="flex min-h-[400px] flex-col items-center justify-center gap-4">
        <p className="text-lg font-semibold text-foreground">{error || 'Stream not found'}</p>
        <button
          onClick={() => router.back()}
          className="flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-primary/90">
          <ArrowLeft className="h-4 w-4" />
          Go Back
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1300px] space-y-4 px-4 py-6">
      {/* Back button */}
      <button
        onClick={() => router.back()}
        className="flex items-center gap-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground">
        <ArrowLeft className="h-4 w-4" />
        Back
      </button>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[1fr_380px]">
        {/* Left Side: Player & Info */}
        <div className="space-y-6">
          {/* Player */}
          <LivePlayer
            playbackUrl={stream.playbackUrl}
            webrtcPlaybackUrl={stream.webrtcPlaybackUrl}
            title={stream.title}
            channelName={channel?.name}
            channelAvatar={channel?.avatar}
            viewerCount={stream.viewerCount}
            startedAt={stream.startedAt}
            onStreamEnd={() => setError('This live stream has ended.')}
          />

          {/* Description */}
          {stream.description && (
            <div className="rounded-xl border border-slate-100 bg-white p-5 shadow-sm">
              <h3 className="mb-2 text-sm font-semibold text-foreground">About this stream</h3>
              <p className="whitespace-pre-wrap text-sm text-muted-foreground">{stream.description}</p>
            </div>
          )}
        </div>

        {/* Right Side: Real-time Live Chat */}
        <div className="h-[600px] overflow-hidden rounded-2xl border border-slate-200 shadow-sm lg:sticky lg:top-20 lg:h-[calc(100vh-160px)]">
          {stream.postId ? (
            <LiveChat postId={stream.postId} />
          ) : (
            <div className="flex h-full items-center justify-center bg-slate-900 text-sm text-slate-500">
              Connecting to live chat...
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
