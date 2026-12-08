import { buildCreatorCsv } from '../export';

describe('Creator dashboard CSV export', () => {
  it('exports aggregate watch time and visible creator rows without treating unavailable metrics as zero', () => {
    const csv = buildCreatorCsv({
      generatedAt: '2026-11-01T12:00:00.000Z',
      watchTimeTrend: [{ date: '2026-11-01', watchSeconds: 5400 }],
      creators: [
        {
          name: 'Example "channel"',
          handle: '=HYPERLINK("bad")',
          subscriberCount: 5,
          videoCount: 2,
          totalViews: 100,
          watchHours30d: 2,
          avgAttentionScore: 0.8,
          avgCompletionRate: 0.5,
        },
      ],
      platformAverages: { attentionScore: 0.6, completionRate: 0.5, engagementRate: 0.1, totalScoredVideos: 3 },
      creatorHealth: {
        eligibleCreators: 10,
        activeCreators: 4,
        activeCreatorRate: 0.4,
        previousActiveCreators: 0,
        retainedCreators: 0,
        creatorRetentionRate: null,
      },
      followerConversionRate: {
        status: 'not_armed',
        partialCoverage: false,
        eligibleViewerCreatorPairs: 0,
        convertedViewerCreatorPairs: 0,
        followerConversionRate: null,
      },
      reachConcentration: {
        status: 'ready',
        partialCoverage: true,
        creatorsWithQualifiedViews: 2,
        attributedQualifiedViews: 20,
        top1PercentShare: 0.7,
        top5PercentShare: 0.8,
        top10PercentShare: 0.9,
      },
    });

    expect(csv).toContain('"watch_time_trend","Watch Time","2026-11-01","","","5400","seconds"');
    expect(csv).toContain('"follower","Follower Conversion Rate","","","","","percent","30-day cohort","not_armed"');
    expect(csv).toContain('"reach","Top 1% Reach Share","","","","70","percent","30 days","partial"');
    expect(csv).toContain('"\'=HYPERLINK(""bad"")","Example ""channel"""');
    expect(csv).not.toContain('"RPM"');
  });
});
