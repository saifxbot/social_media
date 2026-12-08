'use client';

import { GetVisualMedia } from '@/types/definitions';
import { useVisualMediaModal } from '@/hooks/useVisualMediaModal';
import { GalleryItem } from './GalleryItem';

export function Gallery({ visualMedia, creatorName }: { visualMedia: GetVisualMedia[]; creatorName?: string }) {
  const { showVisualMediaModal } = useVisualMediaModal();

  const openVisualMediaModal = (initialSlide: number) => () => {
    showVisualMediaModal({ visualMedia, initialSlide, creatorName });
  };

  return (
    <div className="mt-4 grid grid-cols-2 gap-2 md:grid-cols-3">
      {visualMedia.map(({ type, url, isSensitive, isAgeRestricted }, i) => (
        <GalleryItem
          key={url || `blocked-${i}`}
          type={type}
          url={url}
          obscured={isSensitive || isAgeRestricted}
          onClick={openVisualMediaModal(i)}
        />
      ))}
    </div>
  );
}
