import { useQuery } from '@tanstack/react-query';
import { ApiVideo } from '../types';

export function useVideosQuery() {
  return useQuery<{ videos: ApiVideo[] }>({
    queryKey: ['videos'],
    queryFn: async () => {
      const res = await fetch('/api/videos');
      if (!res.ok) throw new Error('Failed to load videos');
      return res.json();
    },
    staleTime: 60_000,
  });
}
