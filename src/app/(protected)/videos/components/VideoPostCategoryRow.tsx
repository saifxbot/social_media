'use client';

import { useVideoPostsCategoryQuery } from '../hooks/useVideoPostsCategoryQuery';
import { VideoCard } from './VideoCard';
import { GetPost } from '@/types/definitions';
import format from 'date-fns/format';

interface VideoCategoryRowProps {
  category: string;
  heading: string;
}

export function VideoCategoryRow({ category, heading }: VideoCategoryRowProps) {
  const { data, isLoading } = useVideoPostsCategoryQuery(category, true);
  const videos: GetPost[] = data || [];

  if (isLoading) {
    return (
      <div className="space-y-3">
        <h3 className="text-base font-medium">{heading}</h3>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i}>
              <div className="aspect-video animate-pulse rounded-2xl bg-muted" />
              <div className="mt-2 space-y-2">
                <div className="h-4 w-full animate-pulse rounded bg-muted" />
                <div className="h-3 w-1/2 animate-pulse rounded bg-muted" />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (!videos.length) {
    return null;
  }

  return (
    <div className="space-y-4">
      <h3 className="text-base font-medium">{heading}</h3>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
        {videos.map((post) => (
          <div key={post.id} className="space-y-2">
            <VideoCard post={post} routePath="/videos" />
            <div className="space-y-1">
              <h4 className="line-clamp-2 text-sm font-medium text-foreground">{post.content || 'Untitled'}</h4>
              <p className="text-xs text-muted-foreground">{format(new Date(post.createdAt), 'MMM dd, yyyy')}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
