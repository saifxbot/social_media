import { useQuery } from '@tanstack/react-query';

export function useVideoCommentsQuery(videoId: number) {
  return useQuery({
    queryKey: ['video-comments', videoId],
    queryFn: async () => {
      const res = await fetch(`/api/videos/${videoId}/comments`);
      if (!res.ok) throw new Error('Failed to fetch comments');
      return res.json();
    },
  });
}
