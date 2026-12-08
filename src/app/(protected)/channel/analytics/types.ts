export interface TimeseriesDataPoint {
  date: string;
  value: number;
}

export interface VideoData {
  videoId: number;
  title: string;
  thumbnail: string;
  views: number;
  watchTimeSeconds: number;
  likes: number;
  comments: number;
  engagementRate: number;
  uniqueViewers?: number;
  avgWatchDuration?: string;
  completionRate?: number;
}

export interface AnalyticsData {
  overview: {
    totalViews: number;
    totalWatchTimeSeconds: number;
    subscribers: number;
    totalVideos: number;
    engagementRate: number;
    viewsDelta: number;
    watchTimeDelta: number;
    subscribersDelta: number;
    videosDelta: number;
    engagementDelta: number;
  };
  timeseries: {
    views: TimeseriesDataPoint[];
    watchTime: TimeseriesDataPoint[];
  };
  topVideos: VideoData[];
}

export type DateRange = '7' | '28' | '90';
