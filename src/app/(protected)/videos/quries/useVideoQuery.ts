import { useQuery } from '@tanstack/react-query';
import { ApiVideo } from '../types';

/** The API answered 410: a moderator removed this video for violating the guidelines. */
export class VideoRemovedError extends Error {}

export function useVideoQuery(videoId: number | undefined) {
  return useQuery<{ video: ApiVideo }>({
    queryKey: ['video', videoId],
    queryFn: async () => {
      const res = await fetch(`/api/videos/${videoId}`);
      if (res.status === 410) throw new VideoRemovedError();
      if (!res.ok) throw new Error('Failed to load video');
      return res.json();
    },
    retry: (failureCount, err) => !(err instanceof VideoRemovedError) && failureCount < 3,
    enabled: !!videoId,
    staleTime: 60_000,
  });
}
