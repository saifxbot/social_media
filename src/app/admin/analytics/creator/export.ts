import type { CreatorWatchDay } from '@/lib/analytics/creator-watch-trend';

export interface CreatorCsvData {
  generatedAt: string;
  watchTimeTrend: CreatorWatchDay[];
  creators: Array<{
    name: string;
    handle: string;
    subscriberCount: number;
    videoCount: number;
    totalViews: number;
    watchHours30d: number;
    avgAttentionScore: number;
    avgCompletionRate: number;
  }>;
  platformAverages: {
    attentionScore: number;
    completionRate: number;
    engagementRate: number;
    totalScoredVideos: number;
  };
  creatorHealth: {
    eligibleCreators: number;
    activeCreators: number;
    activeCreatorRate: number | null;
    previousActiveCreators: number;
    retainedCreators: number;
    creatorRetentionRate: number | null;
  };
  followerConversionRate: {
    status: string;
    partialCoverage: boolean;
    eligibleViewerCreatorPairs: number;
    convertedViewerCreatorPairs: number;
    followerConversionRate: number | null;
  };
  reachConcentration: {
    status: string;
    partialCoverage: boolean;
    creatorsWithQualifiedViews: number;
    attributedQualifiedViews: number;
    top1PercentShare: number | null;
    top5PercentShare: number | null;
    top10PercentShare: number | null;
  };
}

function csvCell(value: string | number): string {
  const text = String(value);
  const safe = /^\s*[=+@-]/.test(text) ? `'${text}` : text;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function buildCreatorCsv(data: CreatorCsvData): string {
  const rows: Array<Array<string | number>> = [
    ['section', 'metric', 'date', 'channel', 'channel_name', 'value', 'unit', 'window', 'status', 'generated_at_utc'],
  ];
  const add = (
    section: string,
    metric: string,
    value: string | number | null,
    unit: string,
    window: string,
    status = 'ready',
    date = '',
    channel = '',
    channelName = '',
  ) => rows.push([section, metric, date, channel, channelName, value ?? '', unit, window, status, data.generatedAt]);
  const percent = (value: number | null) => (value === null ? null : value * 100);
  const followerReady = data.followerConversionRate.status === 'ready';
  const reachReady = data.reachConcentration.status === 'ready';
  const followerStatus =
    followerReady && data.followerConversionRate.partialCoverage ? 'partial' : data.followerConversionRate.status;
  const reachStatus =
    reachReady && data.reachConcentration.partialCoverage ? 'partial' : data.reachConcentration.status;

  add(
    'overview',
    'Active Creator Rate',
    percent(data.creatorHealth.activeCreatorRate),
    'percent',
    '30 days',
    data.creatorHealth.activeCreatorRate === null ? 'empty' : 'ready',
  );
  add('overview', 'Active Creators', data.creatorHealth.activeCreators, 'creators', '30 days');
  add('overview', 'Eligible Creators', data.creatorHealth.eligibleCreators, 'creators', '30 days');
  add(
    'overview',
    'Creator Retention Rate',
    percent(data.creatorHealth.creatorRetentionRate),
    'percent',
    'adjacent 30-day windows',
    data.creatorHealth.creatorRetentionRate === null ? 'empty' : 'ready',
  );
  add('overview', 'Retained Creators', data.creatorHealth.retainedCreators, 'creators', 'adjacent 30-day windows');
  add(
    'overview',
    'Previous Active Creators',
    data.creatorHealth.previousActiveCreators,
    'creators',
    'previous 30 days',
  );
  add('overview', 'Average Attention Score', data.platformAverages.attentionScore, 'score 0-1', 'all scored videos');
  add(
    'overview',
    'Average Completion Rate',
    percent(data.platformAverages.completionRate),
    'percent',
    'all scored videos',
  );
  add(
    'overview',
    'Average Engagement Rate',
    percent(data.platformAverages.engagementRate),
    'percent',
    'all scored videos',
  );
  add('overview', 'Scored Videos', data.platformAverages.totalScoredVideos, 'videos', 'all time');
  add(
    'overview',
    'Watch Hours (displayed creators)',
    data.creators.reduce((sum, creator) => sum + creator.watchHours30d, 0),
    'hours',
    '30 days',
  );
  add(
    'follower',
    'Eligible Viewer-Creator Pairs',
    followerReady ? data.followerConversionRate.eligibleViewerCreatorPairs : null,
    'pairs',
    '30-day cohort',
    followerStatus,
  );
  add(
    'follower',
    'Converted Viewer-Creator Pairs',
    followerReady ? data.followerConversionRate.convertedViewerCreatorPairs : null,
    'pairs',
    '7-day follow window',
    followerStatus,
  );
  add(
    'follower',
    'Follower Conversion Rate',
    followerReady ? percent(data.followerConversionRate.followerConversionRate) : null,
    'percent',
    '30-day cohort',
    followerStatus,
  );
  add(
    'reach',
    'Creators With Qualified Views',
    reachReady ? data.reachConcentration.creatorsWithQualifiedViews : null,
    'creators',
    '30 days',
    reachStatus,
  );
  add(
    'reach',
    'Attributed Qualified Views',
    reachReady ? data.reachConcentration.attributedQualifiedViews : null,
    'views',
    '30 days',
    reachStatus,
  );
  add(
    'reach',
    'Top 1% Reach Share',
    reachReady ? percent(data.reachConcentration.top1PercentShare) : null,
    'percent',
    '30 days',
    reachStatus,
  );
  add(
    'reach',
    'Top 5% Reach Share',
    reachReady ? percent(data.reachConcentration.top5PercentShare) : null,
    'percent',
    '30 days',
    reachStatus,
  );
  add(
    'reach',
    'Top 10% Reach Share',
    reachReady ? percent(data.reachConcentration.top10PercentShare) : null,
    'percent',
    '30 days',
    reachStatus,
  );

  for (const day of data.watchTimeTrend) {
    add('watch_time_trend', 'Watch Time', day.watchSeconds, 'seconds', '1 UTC day', 'ready', day.date);
  }
  for (const creator of data.creators) {
    const values: Array<[string, number, string, string]> = [
      ['Subscribers', creator.subscriberCount, 'subscribers', 'current'],
      ['Videos', creator.videoCount, 'videos', 'current'],
      ['Total Views', creator.totalViews, 'views', 'all time'],
      ['Watch Hours', creator.watchHours30d, 'hours', '30 days'],
      ['Attention Score', creator.avgAttentionScore, 'score 0-1', 'scored videos'],
      ['Completion Rate', creator.avgCompletionRate * 100, 'percent', 'scored videos'],
    ];
    for (const [metric, value, unit, window] of values) {
      add('creator_leaderboard', metric, value, unit, window, 'ready', '', creator.handle, creator.name);
    }
  }
  return '\uFEFF' + rows.map((row) => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
}
