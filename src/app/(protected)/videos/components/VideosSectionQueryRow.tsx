'use client';

import React from 'react';
import { useVideoCategoryQuery } from '../quries/useVideoCategoryQuery';
import { VideosCarouselRow } from './VideosCarouselRow';
import { VideoCarouselSkeleton } from '@/components/shared/loading/VideosPageSkeleton';
import { LoadingSkeleton } from '@/components/shared/loading/LoadingSkeleton';
import { ApiVideo } from '../types';

interface VideosSectionQueryRowProps {
  heading: string;
  category?: string;
  filter?: 'trending' | 'latest';
  searchQuery?: string;
}

export function VideosSectionQueryRow({ heading, category, filter, searchQuery }: VideosSectionQueryRowProps) {
  const { data, isLoading } = useVideoCategoryQuery({ category, filter, limit: 12, enabled: true });

  let videos: ApiVideo[] = data?.videos ?? [];

  // If search query is provided, filter videos in real time
  if (searchQuery && searchQuery.trim() !== '') {
    const query = searchQuery.toLowerCase().trim();
    videos = videos.filter(
      (v) => v.title.toLowerCase().includes(query) || v.description?.toLowerCase().includes(query),
    );
  }

  if (isLoading) {
    return (
      <LoadingSkeleton>
        <VideoCarouselSkeleton heading={heading} />
      </LoadingSkeleton>
    );
  }

  if (videos.length === 0) return null;

  return <VideosCarouselRow heading={heading} videos={videos} />;
}
