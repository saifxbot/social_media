// Channel Overview
import { useQuery } from '@tanstack/react-query';

export const useChannelAnalytics = () =>
  useQuery({
    queryKey: ['channel-analytics'],
    queryFn: () => fetch(`/api/analytics/channel/me/overview`).then((r) => r.json()),
  });

// Top Videos
export const useChannelVideosAnalytics = () =>
  useQuery({
    queryKey: ['channel-video-analytics'],
    queryFn: () => fetch(`/api/analytics/channel/me/videos`).then((r) => r.json()),
  });
