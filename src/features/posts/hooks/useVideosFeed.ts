'use client';

import { InfiniteData, QueryKey, useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';
import { GetPost } from '@/types/definitions';

const VIDEOS_PAGE_SIZE = 12;

export function useVideosFeed({ search }: { search?: string } = {}) {
  const qc = useQueryClient();
  const queryKey = useMemo(() => ['posts', 'videos', { search }], [search]);

  const query = useInfiniteQuery<GetPost[], Error, InfiniteData<GetPost[]>, QueryKey, number>({
    queryKey,
    initialPageParam: 0,
    queryFn: async ({ pageParam: cursor }) => {
      const params = new URLSearchParams();
      params.set('limit', VIDEOS_PAGE_SIZE.toString());
      params.set('cursor', cursor.toString());
      params.set('sort-direction', 'desc');
      if (search) params.set('search', search);

      const res = await fetch(`/api/posts/videos?${params.toString()}`);
      if (!res.ok) throw new Error('Failed to load videos.');
      const posts = (await res.json()) as GetPost[];

      posts.forEach((post) => qc.setQueryData(['posts', post.id], post));
      return posts;
    },
    getNextPageParam: (lastPage) => {
      if (!lastPage.length) return undefined;
      return lastPage[lastPage.length - 1].id;
    },
    refetchOnWindowFocus: false,
    staleTime: 60_000,
    retry: false,
  });

  return query;
}
