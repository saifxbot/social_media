'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { useOverlayTriggerState } from 'react-stately';
import { Modal } from '@/components/shared/modals';
import { CreateChannelDialog } from '@/components/channel/CreateChannelDialog';
import { Eye, Clock, Users, Video, TrendingUp } from 'lucide-react';
import { Header } from './components/Header';
import { KPICard } from './components/KPICard';
import { PerformanceCharts } from './components/PerformanceCharts';
import { TopVideosTable } from './components/TopVideosTable';
import { VideoDetailPanel } from './components/VideoDetailPanel';
import { DateRange, VideoData } from './types';
import { useChannelAnalytics, useChannelVideosAnalytics } from './hooks';
import { secondsToHours } from './utils';

export default function ChannelAnalytics() {
  const t = useTranslations('channels');
  const [dateRange, setDateRange] = useState<DateRange>('28');
  const [selectedVideo, setSelectedVideo] = useState<VideoData | null>(null);
  const createChannelModal = useOverlayTriggerState({});

  const { data, isLoading, isError } = useChannelAnalytics();
  const { data: videosData, isLoading: videosLoading, isError: videosError } = useChannelVideosAnalytics();

  if (isLoading || videosLoading) return 'loading';
  if (isError || videosError || !data || !videosData) return 'Error';

  const { channelDetails, timeSeries, totalViews, watchTimeSeconds, subscribers, totalVideos, engagementRate } = data;

  if (!channelDetails?.name) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background text-foreground">
        <div className="max-w-md rounded-2xl border border-border bg-card p-8 text-center shadow-sm">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-muted">
            <Video className="h-6 w-6 text-muted-foreground" />
          </div>

          <h2 className="mb-2 text-xl font-semibold">{t('channelNotFound')}</h2>

          <p className="mb-6 text-sm text-muted-foreground">{t('noChannelLinkedDescription')}</p>

          <div className="flex justify-center gap-3">
            <button
              className="rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground transition hover:opacity-90"
              onClick={() => createChannelModal.open()}>
              {t('createChannelButton')}
            </button>

            <button
              className="rounded-md border border-border px-4 py-2 text-sm transition hover:bg-muted"
              onClick={() => window.history.back()}>
              {t('goBack')}
            </button>
          </div>
        </div>

        {createChannelModal.isOpen && (
          <Modal state={createChannelModal} isKeyboardDismissDisabled>
            <CreateChannelDialog setShown={createChannelModal.setOpen} />
          </Modal>
        )}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header
        name={channelDetails?.name}
        avatar={channelDetails?.avatar}
        subscribersCount={channelDetails?._count?.subscribers}
        handle={channelDetails?.handle}
        dateRange={dateRange}
        onDateRangeChange={setDateRange}
      />

      <main className="mx-auto max-w-[1600px] px-8 py-8">
        {/* KPI Cards */}

        <div className="mb-8 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          <KPICard
            title={t('analyticsTotalViews')}
            value={totalViews.value}
            delta={totalViews.delta}
            icon={<Eye className="h-5 w-5" />}
          />
          <KPICard
            title={t('analyticsWatchTime')}
            value={secondsToHours(watchTimeSeconds.value)}
            delta={watchTimeSeconds.delta}
            suffix={t('analyticsHoursSuffix')}
            icon={<Clock className="h-5 w-5" />}
          />
          <KPICard
            title={t('analyticsSubscribers')}
            value={subscribers.value.toLocaleString()}
            delta={subscribers.delta}
            icon={<Users className="h-5 w-5" />}
          />
          <KPICard
            title={t('analyticsTotalVideos')}
            value={totalVideos.value}
            delta={totalVideos.delta}
            icon={<Video className="h-5 w-5" />}
          />
          <KPICard
            title={t('analyticsEngagementRate')}
            value={engagementRate.value}
            delta={engagementRate.delta}
            suffix="%"
            icon={<TrendingUp className="h-5 w-5" />}
          />
          {/* <KPICard
                        title="Avg View Duration"
                        value="8:42"
                        delta={5.3}
                        icon={<Clock className="w-5 h-5" />}
                    /> */}
        </div>

        {/* Performance Charts */}
        <div className="mb-8">
          <PerformanceCharts data={timeSeries} />
        </div>

        {/* Top Videos Table */}
        <TopVideosTable videos={videosData} onVideoClick={setSelectedVideo} />
      </main>

      {/* Video Detail Panel */}
      <VideoDetailPanel video={selectedVideo} onClose={() => setSelectedVideo(null)} />
    </div>
  );
}
