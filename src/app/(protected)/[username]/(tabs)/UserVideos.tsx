'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Play } from 'lucide-react';
import { ApiVideo } from '@/app/(protected)/videos/types';
import { AmanahImage } from '@/components/shared/amanah';

function formatDuration(seconds: number | null): string {
  if (!seconds) return '';
  const m = Math.floor(seconds / 60);
  const s = String(Math.floor(seconds % 60)).padStart(2, '0');
  return `${m}:${s}`;
}

export function UserVideos({ userId }: { userId: string }) {
  const router = useRouter();
  const [videos, setVideos] = useState<ApiVideo[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    fetch(`/api/users/${userId}/videos`)
      .then((r) => r.json())
      .then((d) => setVideos(d.videos ?? []))
      .catch(() => {})
      .finally(() => setIsLoading(false));
  }, [userId]);

  if (isLoading) {
    return (
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="aspect-video animate-pulse rounded-xl bg-muted" />
        ))}
      </div>
    );
  }

  if (videos.length === 0) return null;

  return (
    <div className="flex flex-col gap-3">
      <h2 className="text-base font-semibold text-foreground">Videos</h2>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
        {videos.map((video) => (
          <button
            type="button"
            title={video.title}
            key={video.id}
            onClick={() => {
              const currentPath = typeof window !== 'undefined' ? window.location.pathname : '/videos';
              const targetPostId = video.postId || video.id;
              router.push(`${currentPath}?post=${targetPostId}`, { scroll: false });
            }}
            className="group relative overflow-hidden rounded-xl bg-muted text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-primary">
            <div className="aspect-video w-full overflow-hidden">
              <AmanahImage
                src={video.thumbnail}
                alt={video.title}
                variant="video"
                className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
              />
            </div>

            {/* Hover overlay */}
            <div className="absolute inset-0 flex items-center justify-center bg-black/0 transition-colors group-hover:bg-black/25">
              <Play className="h-8 w-8 text-white opacity-0 transition-opacity group-hover:opacity-100" fill="white" />
            </div>

            {/* Duration badge */}
            {video.duration != null && (
              <span className="absolute bottom-1.5 right-1.5 rounded bg-black/80 px-1.5 py-0.5 text-xs text-white">
                {formatDuration(video.duration)}
              </span>
            )}

            {/* Title */}
            <div className="p-2">
              <p className="line-clamp-2 text-xs font-medium text-foreground">{video.title}</p>
              {video.stats.views > 0 && (
                <p className="mt-0.5 text-xs text-muted-foreground">{video.stats.views.toLocaleString()} views</p>
              )}
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}
