'use client';

import { useCallback, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AmanahHeroVideo, AmanahSkeleton, AmanahTypography } from '@/components/shared/amanah';
import type { ApiVideo } from '../types';

interface VideosResponse {
  videos: ApiVideo[];
}

export function VideosHeroSection() {
  const [activeIndex, setActiveIndex] = useState(0);
  const { data, isPending, isError } = useQuery<VideosResponse>({
    queryKey: ['videos-hero'],
    queryFn: async () => {
      const trendingResponse = await fetch('/api/videos?filter=trending&type=VIDEO&limit=5');
      if (trendingResponse.ok) {
        const trending = (await trendingResponse.json()) as VideosResponse;
        if (trending.videos?.length) return trending;
      }

      const latestResponse = await fetch('/api/videos?filter=latest&type=VIDEO&limit=5');
      if (!latestResponse.ok) throw new Error('Failed to load featured videos');
      return latestResponse.json() as Promise<VideosResponse>;
    },
    staleTime: 5 * 60 * 1000,
  });
  const videos = data?.videos ?? [];
  const activeVideo = videos[activeIndex] ?? videos[0];
  const handleNext = useCallback(() => {
    setActiveIndex((current) => (videos.length ? (current + 1) % videos.length : 0));
  }, [videos.length]);

  if (isPending) {
    return <AmanahSkeleton className="aspect-[1049/316] min-h-[178px] w-full rounded-[var(--amanah-radius-media)]" />;
  }

  if (isError || !activeVideo?.url) return null;

  const creator = activeVideo.channel?.name || activeVideo.uploader?.name;

  return (
    <section aria-labelledby="featured-video-heading" className="space-y-3">
      <div className="flex items-end justify-between gap-4">
        <div>
          <AmanahTypography id="featured-video-heading" as="h2" variant="heading">
            Featured video
          </AmanahTypography>
          {creator && (
            <AmanahTypography variant="caption" muted className="mt-1">
              {creator}
            </AmanahTypography>
          )}
        </div>
        {videos.length > 1 && (
          <AmanahTypography variant="metadata" muted>
            {activeIndex + 1} / {videos.length}
          </AmanahTypography>
        )}
      </div>
      <AmanahHeroVideo
        key={activeVideo.id}
        src={activeVideo.url}
        poster={activeVideo.thumbnail || undefined}
        title={activeVideo.title}
        ariaLabel={activeVideo.title}
        onNext={videos.length > 1 ? handleNext : undefined}
      />
    </section>
  );
}
