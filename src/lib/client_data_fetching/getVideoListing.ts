import type { ApiVideo } from '@/app/(protected)/videos/types';

export type VideoListingType = 'SHORT' | 'VIDEO';

export interface VideoListingPage {
  videos: ApiVideo[];
  pagination: { page: number; hasMore: boolean };
}

export async function getVideoListing({
  type,
  page = 1,
  limit = 10,
  search = '',
  category = '',
  signal,
}: {
  type: VideoListingType;
  page?: number;
  limit?: number;
  search?: string;
  category?: string;
  signal?: AbortSignal;
}): Promise<VideoListingPage> {
  const params = new URLSearchParams({ filter: 'latest', type, page: String(page), limit: String(limit) });
  if (search.trim()) params.set('search', search.trim());
  if (category && category !== 'ALL') params.set('category', category);
  const response = await fetch(`/api/videos?${params}`, { signal });
  if (!response.ok) throw new Error('Failed to load videos');
  return response.json();
}

export function getNextVideoListingPage(lastPage: VideoListingPage) {
  return lastPage.pagination.hasMore ? lastPage.pagination.page + 1 : undefined;
}
