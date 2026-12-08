'use client';

import { useTranslations } from 'next-intl';
import { VideoData } from '../types';
import { secondsToHours } from '../utils';
import { useRouter } from 'next/navigation';

interface TopVideosTableProps {
  videos: VideoData[];
  onVideoClick: (video: VideoData) => void;
}

export function TopVideosTable({ videos, onVideoClick }: TopVideosTableProps) {
  const t = useTranslations('channels');
  const router = useRouter();

  const formatNumber = (num: number) => {
    if (num >= 1000000) return `${(num / 1000000).toFixed(1)}M`;
    if (num >= 1000) return `${(num / 1000).toFixed(1)}K`;
    return num?.toString();
  };

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card shadow-sm">
      <div className="border-b border-border px-6 py-4">
        <h3 className="text-lg text-foreground">{t('analyticsTopPerformingVideos')}</h3>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full">
          <thead>
            <tr className="border-b border-border bg-muted/50">
              <th className="px-6 py-3 text-start text-xs uppercase tracking-wider text-muted-foreground">
                {t('analyticsVideo')}
              </th>
              <th className="px-6 py-3 text-end text-xs uppercase tracking-wider text-muted-foreground">
                {t('analyticsViews')}
              </th>
              <th className="px-6 py-3 text-end text-xs uppercase tracking-wider text-muted-foreground">
                {t('analyticsWatchTime')}
              </th>
              <th className="px-6 py-3 text-end text-xs uppercase tracking-wider text-muted-foreground">
                {t('analyticsLikes')}
              </th>
              <th className="px-6 py-3 text-end text-xs uppercase tracking-wider text-muted-foreground">
                {t('analyticsComments')}
              </th>
              <th className="px-6 py-3 text-end text-xs uppercase tracking-wider text-muted-foreground">
                {t('analyticsEngagement')}
              </th>
            </tr>
          </thead>
          <tbody>
            {videos.map((video) => (
              <tr
                key={video.videoId}
                onClick={() => router.push(`/videos/${video.videoId}`)}
                className="cursor-pointer border-b border-border transition-colors hover:bg-muted/50">
                <td className="px-6 py-4">
                  <div className="flex items-center gap-4">
                    <img src={video.thumbnail} alt={video.title} className="h-18 w-32 rounded-lg object-cover" />
                    <span className="line-clamp-2 max-w-md text-sm text-foreground">{video.title}</span>
                  </div>
                </td>
                <td className="px-6 py-4 text-end text-sm text-foreground">{formatNumber(video.views)}</td>
                <td className="px-6 py-4 text-end text-sm text-foreground">
                  {t('analyticsHoursValue', { hours: secondsToHours(video.watchTimeSeconds) })}
                </td>
                <td className="px-6 py-4 text-end text-sm text-foreground">{formatNumber(video.likes)}</td>
                <td className="px-6 py-4 text-end text-sm text-foreground">{video.comments}</td>
                <td className="px-6 py-4 text-end text-sm text-foreground">{video.engagementRate.toFixed(2)}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
