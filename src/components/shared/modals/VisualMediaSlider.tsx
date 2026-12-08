/* eslint-disable react-perf/jsx-no-new-object-as-prop */
import 'swiper/css';
import 'swiper/css/zoom';
import 'swiper/css/navigation';
import 'swiper/css/pagination';
import { Swiper, SwiperSlide, SwiperClass } from 'swiper/react';
import { Zoom, Navigation, Pagination, Keyboard } from 'swiper';
import { useCallback, useMemo, useEffect, useState } from 'react';
import { cn } from '@/lib/cn';
import { motion } from 'framer-motion';
import { Close } from '@/svg_components';
import { useFocusManager } from 'react-aria';
import { GetVisualMedia } from '@/types/definitions';
import Button from '@/components/shared/ui/button';
import { VisualMediaModalNavigationButton } from '@/components/shared/modals/VisualMediaModalNavigationButton';
import { VideoPlayer } from '@/components/videos';
import { VideoPolicyGate } from '@/components/videos/VideoPolicyGate';
import { AmanahImage } from '@/components/shared/amanah';

export default function VisualMediaSlider({
  visualMedia,
  initialSlide,
  postId,
  onClose,
  videoTitle,
  creatorName,
  creatorId,
}: {
  visualMedia: GetVisualMedia[];
  initialSlide: number;
  postId?: number;
  onClose: () => void;
  videoTitle?: string;
  creatorName?: string;
  creatorId?: string;
}) {
  const [isBeginning, setIsBeginning] = useState(true);
  const [isEnd, setIsEnd] = useState(false);
  const focusManager = useFocusManager();

  useEffect(() => {
    // When disabling a button, the focus should be manually set
    // to not lose the focus scope trap within the dialog:
    // https://github.com/adobe/react-spectrum/issues/1164#issuecomment-717394520
    if (isBeginning) focusManager?.focusLast(); // focus the next button
    if (isEnd) focusManager?.focusPrevious(); // focus the previous button
  }, [isBeginning, isEnd, focusManager]);

  const onSlideChange = useCallback((swiper: SwiperClass) => {
    setIsBeginning(swiper.isBeginning);
    setIsEnd(swiper.isEnd);
  }, []);
  const swiperModules = useMemo(() => [Zoom, Navigation, Pagination, Keyboard], []);

  return (
    <Swiper
      onSlideChange={onSlideChange}
      className={cn('h-full w-full transition-opacity duration-500')}
      zoom
      pagination={{
        clickable: true,
      }}
      keyboard={{ enabled: true }}
      modules={swiperModules}
      initialSlide={initialSlide}>
      <motion.div
        initial={{ top: '-56px' }}
        animate={{ top: '16px' }}
        exit={{ top: '-56px' }}
        className="fixed right-4 z-20">
        <Button onPress={onClose} Icon={Close} mode="ghost" className="bg-secondary" />
      </motion.div>
      {visualMedia.length > 1 && (
        <>
          <VisualMediaModalNavigationButton type="prev" isBeginning={isBeginning} isEnd={isEnd} />
          <VisualMediaModalNavigationButton type="next" isBeginning={isBeginning} isEnd={isEnd} />
        </>
      )}

      {visualMedia.map((media, i) => {
        const { type, url, videoId } = media;
        return (
          <SwiperSlide key={url || `blocked-${i}`}>
            <div className="swiper-zoom-container">
              {type === 'PHOTO' ? (
                <AmanahImage
                  src={url}
                  alt="Post media"
                  variant="media"
                  className="h-full max-h-full w-full object-contain text-transparent"
                />
              ) : (
                <VideoPolicyGate policy={media} thumbnail={media.thumbnail} className="max-h-[75%]">
                  <VideoPlayer
                    src={url}
                    sources={media.sources}
                    videoId={videoId}
                    qualifiedContentId={postId === undefined ? undefined : `post:${postId}:media:${i}`}
                    videoTitle={videoTitle}
                    creatorName={creatorName}
                    creatorId={creatorId}
                    className="max-h-[75%]"
                    autoPlay
                    controls
                  />
                </VideoPolicyGate>
              )}
            </div>
          </SwiperSlide>
        );
      })}
    </Swiper>
  );
}
