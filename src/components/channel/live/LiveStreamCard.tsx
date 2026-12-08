'use client';

import { Radio, Users } from 'lucide-react';

interface LiveStreamCardProps {
  streamId: string;
  title: string;
  viewerCount: number;
  channelName: string;
  channelHandle: string;
  channelAvatar?: string | null;
  startedAt?: string;
  onClick?: () => void;
}

export function LiveStreamCard({
  streamId,
  title,
  viewerCount,
  channelName,
  channelHandle,
  channelAvatar,
  startedAt,
  onClick,
}: LiveStreamCardProps) {
  const getElapsed = () => {
    if (!startedAt) return '';
    const seconds = Math.floor((Date.now() - new Date(startedAt).getTime()) / 1000);
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    if (h > 0) return `${h}h ${m}m`;
    return `${m}m`;
  };

  return (
    <div
      onClick={onClick}
      className="group cursor-pointer overflow-hidden rounded-xl border border-border/40 bg-white shadow-sm transition-all hover:border-primary/30 hover:shadow-md">
      {/* Thumbnail area — gradient placeholder with LIVE badge */}
      <div className="relative aspect-video w-full bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900">
        {/* Animated gradient */}
        <div className="absolute inset-0 bg-gradient-to-r from-primary/20 via-transparent to-primary/20 opacity-50" />

        {/* Live pulse animation */}
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="relative">
            <div
              className="absolute inset-0 animate-ping rounded-full bg-red-500/30"
              style={{ animationDuration: '2s' }}
            />
            <Radio className="relative h-10 w-10 text-white/70" />
          </div>
        </div>

        {/* LIVE badge */}
        <div className="absolute left-3 top-3 flex items-center gap-2">
          <span className="flex items-center gap-1.5 rounded-md bg-red-600 px-2.5 py-1 text-[11px] font-bold text-white shadow-lg">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" />
            LIVE
          </span>
        </div>

        {/* Viewer count */}
        <div className="absolute bottom-3 right-3">
          <span className="flex items-center gap-1 rounded-md bg-black/60 px-2 py-1 text-[11px] font-medium text-white backdrop-blur-sm">
            <Users className="h-3 w-3" />
            {viewerCount}
          </span>
        </div>

        {/* Elapsed time */}
        {startedAt && (
          <div className="absolute bottom-3 left-3">
            <span className="rounded-md bg-black/60 px-2 py-1 text-[11px] font-medium text-white backdrop-blur-sm">
              {getElapsed()}
            </span>
          </div>
        )}
      </div>

      {/* Info */}
      <div className="p-3">
        <div className="flex items-start gap-2.5">
          {channelAvatar ? (
            <img src={channelAvatar} alt={channelName} className="h-8 w-8 flex-shrink-0 rounded-full object-cover" />
          ) : (
            <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">
              {channelName.charAt(0).toUpperCase()}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <h4 className="line-clamp-2 text-sm font-semibold leading-tight text-foreground transition-colors group-hover:text-primary">
              {title}
            </h4>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {channelName} • {viewerCount} watching
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
