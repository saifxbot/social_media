import { useQuery } from '@tanstack/react-query';

export function useVideoPostsCategoryQuery(category: string, enabled: boolean = true) {
  return useQuery({
    queryKey: ['video-posts', 'category', category],
    queryFn: async () => {
      const params = new URLSearchParams({ limit: '6' });
      if (category !== 'ALL') params.set('category', category);
      const res = await fetch(`/api/posts/videos?${params}`);
      if (!res.ok) throw new Error('Failed to load videos');
      return res.json();
    },
    staleTime: 60_000,
    enabled,
  });
}
