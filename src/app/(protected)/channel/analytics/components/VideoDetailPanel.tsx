import { X, Eye, Users, Clock, TrendingUp, ThumbsUp, MessageSquare } from 'lucide-react';
import { VideoData } from '../types';

interface VideoDetailPanelProps {
  video: VideoData | null;
  onClose: () => void;
}

export function VideoDetailPanel({ video, onClose }: VideoDetailPanelProps) {
  if (!video) return null;

  const formatNumber = (num: number) => {
    if (num >= 1000000) return `${(num / 1000000).toFixed(1)}M`;
    if (num >= 1000) return `${(num / 1000).toFixed(1)}K`;
    return num.toString();
  };

  const stats = [
    { label: 'Views', value: formatNumber(video.views), icon: Eye },
    { label: 'Unique Viewers', value: formatNumber(video.uniqueViewers || 0), icon: Users },
    { label: 'Watch Time', value: `${formatNumber(video.watchTimeSeconds)} hrs`, icon: Clock },
    { label: 'Avg Watch Duration', value: video.avgWatchDuration || 'N/A', icon: Clock },
    { label: 'Completion Rate', value: `${video.completionRate}%`, icon: TrendingUp },
    { label: 'Likes', value: formatNumber(video.likes), icon: ThumbsUp },
    { label: 'Comments', value: video.comments.toString(), icon: MessageSquare },
    { label: 'Engagement Rate', value: `${video.engagementRate.toFixed(2)}%`, icon: TrendingUp },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-card text-card-foreground shadow-2xl">
        {/* Header */}
        <div className="sticky top-0 flex items-center justify-between border-b border-border bg-card px-6 py-4">
          <h2 className="text-xl text-foreground">Video Details</h2>
          <button onClick={onClose} className="rounded-lg p-2 text-foreground transition-colors hover:bg-muted">
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6">
          {/* Video Preview */}
          <div className="mb-6">
            <img src={video.thumbnail} alt={video.title} className="mb-4 h-64 w-full rounded-xl object-cover" />
            <h3 className="text-lg text-foreground">{video.title}</h3>
          </div>

          {/* Stats Grid */}
          <div className="grid grid-cols-2 gap-4">
            {stats.map((stat, index) => {
              const Icon = stat.icon;
              return (
                <div key={index} className="rounded-lg border border-border bg-muted/50 p-4">
                  <div className="mb-2 flex items-center gap-2 text-muted-foreground">
                    <Icon className="h-4 w-4" />
                    <span className="text-xs uppercase tracking-wider">{stat.label}</span>
                  </div>
                  <p className="text-2xl text-foreground">{stat.value}</p>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
