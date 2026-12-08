'use client';

import { useQuery, useInfiniteQuery, InfiniteData, QueryKey, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'next/navigation';
import { GetPost, GetUser } from '@/types/definitions';
import { ApiVideo } from '@/app/(protected)/videos/types';

interface SearchAllResponse {
  channels: any[];
  people: GetUser[];
  videos: GetPost[];
  posts: GetPost[];
}

interface SearchPaginatedResponse {
  items: GetPost[];
  nextCursor: number | null;
}

interface SearchPeopleResponse {
  channels: any[];
  people: GetUser[];
}

interface SearchVideoResponse {
  items: ApiVideo[];
  nextCursor: number | null;
}

export function useDashboardSearchAll({ q }: { q: string }) {
  const qc = useQueryClient();
  return useQuery<SearchAllResponse>({
    queryKey: ['search', 'all', q],
    queryFn: async () => {
      const res = await fetch(`/api/search?q=${encodeURIComponent(q)}&type=all`);
      if (!res.ok) throw new Error('Search failed');
      const data = (await res.json()) as SearchAllResponse;

      // Populate query client caches
      data.videos.forEach((post) => qc.setQueryData(['posts', post.id], post));
      data.posts.forEach((post) => qc.setQueryData(['posts', post.id], post));
      data.people.forEach((u) => qc.setQueryData(['users', u.id], u));

      return data;
    },
    enabled: !!q,
    staleTime: 30_000,
  });
}

export function useDashboardSearchPaginated({ q, type }: { q: string; type: 'videos' | 'images' | 'posts' }) {
  const qc = useQueryClient();
  return useInfiniteQuery<
    SearchPaginatedResponse,
    Error,
    InfiniteData<SearchPaginatedResponse>,
    QueryKey,
    number | null
  >({
    queryKey: ['search', type, q],
    initialPageParam: null,
    queryFn: async ({ pageParam }) => {
      const params = new URLSearchParams({
        q,
        type,
        limit: '10',
      });
      if (pageParam) params.set('cursor', String(pageParam));

      const res = await fetch(`/api/search?${params.toString()}`);
      if (!res.ok) throw new Error('Search failed');
      const data = (await res.json()) as SearchPaginatedResponse;

      // Populate post caches for components relying on posts queries
      data.items.forEach((post) => qc.setQueryData(['posts', post.id], post));

      return data;
    },
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    enabled: !!q && !!type,
    staleTime: 30_000,
  });
}

export function useDashboardSearchPeople({ q }: { q: string }) {
  const qc = useQueryClient();
  return useQuery<SearchPeopleResponse>({
    queryKey: ['search', 'people', q],
    queryFn: async () => {
      const res = await fetch(`/api/search?q=${encodeURIComponent(q)}&type=people&limit=20`);
      if (!res.ok) throw new Error('Search failed');
      const data = (await res.json()) as SearchPeopleResponse;

      data.people.forEach((u) => qc.setQueryData(['users', u.id], u));

      return data;
    },
    enabled: !!q,
    staleTime: 30_000,
  });
}

export function useDashboardSearchVideos({ q }: { q: string }) {
  const searchParams = useSearchParams();
  const videoType = searchParams.get('videoType') || 'all';
  const duration = searchParams.get('duration') || 'any';
  const uploadDate = searchParams.get('uploadDate') || 'any';
  const sort = searchParams.get('sort') || 'recent';

  return useInfiniteQuery<SearchVideoResponse, Error, InfiniteData<SearchVideoResponse>, QueryKey, number | null>({
    queryKey: ['search', 'videos', q, videoType, duration, uploadDate, sort],
    initialPageParam: null,
    queryFn: async ({ pageParam }) => {
      const params = new URLSearchParams({ q, type: 'videos', limit: '12' });
      if (pageParam) params.set('cursor', String(pageParam));
      if (videoType !== 'all') params.set('videoType', videoType);
      if (duration !== 'any') params.set('duration', duration);
      if (uploadDate !== 'any') params.set('uploadDate', uploadDate);
      if (sort !== 'recent') params.set('sort', sort);
      const res = await fetch(`/api/search?${params.toString()}`);
      if (!res.ok) throw new Error('Search failed');
      return res.json() as Promise<SearchVideoResponse>;
    },
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    enabled: !!q,
    staleTime: 30_000,
  });
}
