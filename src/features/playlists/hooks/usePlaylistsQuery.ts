import { useQuery } from '@tanstack/react-query';

export interface Playlist {
  id: number;
  channelId: number | null;
  userId?: string | null;
  title: string;
  description: string | null;
  createdAt: string;
  visibility: 'PUBLIC' | 'PRIVATE' | 'UNLISTED';
  _count?: {
    items: number;
  };
}

export function usePlaylistsQuery() {
  return useQuery<{ playlists: Playlist[] }>({
    queryKey: ['my-playlists'],
    queryFn: async () => {
      const response = await fetch('/api/playlists');
      if (!response.ok) {
        throw new Error('Failed to fetch playlists');
      }
      return response.json();
    },
    staleTime: 5 * 60 * 1000, // Cache for 5 minutes
    enabled: typeof window !== 'undefined', // Only run on client
  });
}
