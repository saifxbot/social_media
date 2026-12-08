import { cn } from '@/lib/cn';
import { isOdd } from '@/lib/isOdd';
import { useVisualMediaModal } from '@/hooks/useVisualMediaModal';
import { GetVisualMedia } from '@/types/definitions';
import { useCallback } from 'react';
import { PostVisualMedia } from './PostVisualMedia';
import { type ContentSource } from '@/lib/analytics-events';

export function PostVisualMediaContainer({
  postId,
  creatorId,
  visualMedia,
  videoTitle,
  creatorName,
  contentSource,
}: {
  postId: number;
  creatorId: string;
  visualMedia: GetVisualMedia[];
  videoTitle?: string;
  creatorName?: string;
  contentSource: ContentSource;
}) {
  const { showVisualMediaModal } = useVisualMediaModal();
  const numOfVisualMedia = visualMedia.length;
  const onClick = useCallback(
    (initialSlide: number) => () => {
      showVisualMediaModal({ visualMedia, initialSlide, postId, videoTitle, creatorName, creatorId });
    },
    [showVisualMediaModal, visualMedia, postId, videoTitle, creatorName, creatorId],
  );

  return (
    <div className={cn('relative grid', numOfVisualMedia > 2 ? 'grid-cols-2' : 'grid-cols-1')}>
      {numOfVisualMedia > 0 &&
        visualMedia.map((item, i) => {
          // Only display four images.
          if (i > 3) return false;
          return (
            <PostVisualMedia
              fallbackContentId={`post:${postId}:media:${i}`}
              creatorId={creatorId}
              key={item.url}
              visualMedia={item}
              height={numOfVisualMedia > 1 ? '300px' : '480px'}
              // If odd and numOfVisualMedia is < 4, the first image must take the full width.
              colSpan={isOdd(numOfVisualMedia) && numOfVisualMedia < 4 && i === 0 ? 2 : 1}
              onClick={onClick(i)}
              contentSource={contentSource}
            />
          );
        })}
      {numOfVisualMedia > 4 && (
        <p className="absolute left-[50%] top-[50%] translate-x-[-50%] translate-y-[-50%] text-5xl font-semibold text-white">
          +{numOfVisualMedia - 4}
        </p>
      )}
    </div>
  );
}
