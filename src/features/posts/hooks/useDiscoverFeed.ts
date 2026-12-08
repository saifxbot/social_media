'use client';

import { InfiniteData, QueryKey, useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';
import { GetPost } from '@/types/definitions';

const DISCOVER_PAGE_SIZE = 18;

export function useDiscoverFeed({ category, search }: { category: string; search: string }) {
  const qc = useQueryClient();
  const queryKey = useMemo(() => ['posts', 'discover', { category, search, type: 'VIDEO' }], [category, search]);

  const query = useInfiniteQuery<GetPost[], Error, InfiniteData<GetPost[]>, QueryKey, number>({
    queryKey,
    initialPageParam: 0,
    queryFn: async ({ pageParam: cursor }) => {
      const params = new URLSearchParams();
      params.set('limit', DISCOVER_PAGE_SIZE.toString());
      params.set('cursor', cursor.toString());
      params.set('sort-direction', 'desc');
      params.set('type', 'VIDEO');
      if (category && category !== 'ALL') params.set('category', category);
      if (search) params.set('search', search);

      const res = await fetch(`/api/posts/discover?${params.toString()}`);
      if (!res.ok) throw new Error('Failed to load discover posts.');
      const posts = (await res.json()) as GetPost[];

      posts.forEach((post) => qc.setQueryData(['posts', post.id], post));
      return posts;
    },
    getNextPageParam: (lastPage) => {
      if (!lastPage || !lastPage.length || lastPage.length < DISCOVER_PAGE_SIZE) return undefined;
      return lastPage[lastPage.length - 1].id;
    },
    refetchOnWindowFocus: false,
    staleTime: 60_000,
    retry: false,
  });

  return query;
}

export function useDiscoverShorts({ category, search }: { category: string; search: string }) {
  const qc = useQueryClient();
  const queryKey = useMemo(() => ['posts', 'discover', 'shorts', { category, search }], [category, search]);

  return useQuery<GetPost[]>({
    queryKey,
    queryFn: async () => {
      const params = new URLSearchParams();
      params.set('limit', '10');
      params.set('type', 'SHORT');
      params.set('scope', 'unfollowed');
      if (category && category !== 'ALL') params.set('category', category);
      if (search) params.set('search', search);

      const res = await fetch(`/api/posts/discover?${params.toString()}`);
      if (!res.ok) return [];
      const posts = (await res.json()) as GetPost[];
      posts.forEach((post) => qc.setQueryData(['posts', post.id], post));
      return posts;
    },
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });
}

const MIXED_PAGE_SIZE = 10;

/** Mixed Discover feed: posts of every type from people, pages and channels the viewer doesn't follow. */
export function useDiscoverMixedFeed({ category, search }: { category: string; search: string }) {
  const qc = useQueryClient();
  const queryKey = useMemo(() => ['posts', 'discover', 'mixed', { category, search }], [category, search]);

  return useInfiniteQuery<GetPost[], Error, InfiniteData<GetPost[]>, QueryKey, number>({
    queryKey,
    initialPageParam: 0,
    queryFn: async ({ pageParam: cursor }) => {
      const params = new URLSearchParams();
      params.set('limit', MIXED_PAGE_SIZE.toString());
      params.set('cursor', cursor.toString());
      params.set('sort-direction', 'desc');
      params.set('scope', 'unfollowed');
      if (category && category !== 'ALL') params.set('category', category);
      if (search) params.set('search', search);

      const res = await fetch(`/api/posts/discover?${params.toString()}`);
      if (!res.ok) throw new Error('Failed to load discover posts.');
      const posts = (await res.json()) as GetPost[];

      // <Post> reads each post from this cache entry.
      posts.forEach((post) => qc.setQueryData(['posts', post.id], post));
      return posts;
    },
    getNextPageParam: (lastPage) => {
      if (!lastPage || lastPage.length < MIXED_PAGE_SIZE) return undefined;
      return lastPage[lastPage.length - 1].id;
    },
    refetchOnWindowFocus: false,
    staleTime: 60_000,
    retry: false,
  });
}
