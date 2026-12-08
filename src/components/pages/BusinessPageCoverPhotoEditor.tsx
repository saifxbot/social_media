'use client';

import { Camera } from 'lucide-react';
import { ChannelBannerFallback } from '@/components/channel/ChannelBannerFallback';
import { useUpdateBusinessPagePhoto } from '@/hooks/useUpdateBusinessPagePhoto';
import { useVisualMediaModal } from '@/hooks/useVisualMediaModal';
import { useCallback } from 'react';
import { AmanahButton, AmanahImage } from '@/components/shared/amanah';
import { useTranslations } from 'next-intl';

type BusinessPageCoverPhotoEditorProps = {
  pageId: string;
  coverPhoto: string | null;
  /** Shown centered as the banner when there is no cover photo. */
  pageName: string;
  isOwner: boolean;
  onUpdated: (url: string) => void;
};

export function BusinessPageCoverPhotoEditor({
  pageId,
  coverPhoto,
  pageName,
  isOwner,
  onUpdated,
}: BusinessPageCoverPhotoEditorProps) {
  const t = useTranslations('pages');
  const { showVisualMediaModal } = useVisualMediaModal();
  const { inputRef, openFilePicker, handleFileChange, isUploading } = useUpdateBusinessPagePhoto({
    pageId,
    field: 'coverPhoto',
    onSuccess: onUpdated,
  });

  const viewCoverPhoto = useCallback(() => {
    if (!coverPhoto) return;
    showVisualMediaModal({
      visualMedia: [{ type: 'PHOTO', url: coverPhoto }],
      initialSlide: 0,
    });
  }, [coverPhoto, showVisualMediaModal]);

  return (
    <div className="relative h-56 w-full overflow-hidden bg-muted/30 sm:h-72 md:h-80">
      {coverPhoto ? (
        <AmanahImage src={coverPhoto} alt={t('pageCoverAlt')} variant="cover" className="h-full w-full object-cover" />
      ) : (
        <ChannelBannerFallback name={pageName} textClassName="text-3xl sm:text-4xl" />
      )}

      {coverPhoto && !isOwner && (
        <button
          type="button"
          aria-label={t('viewCoverPhoto')}
          onClick={viewCoverPhoto}
          className="absolute inset-0 z-10 cursor-pointer bg-black/0 hover:bg-black/10"
        />
      )}

      {isOwner && (
        <>
          <input
            ref={inputRef}
            type="file"
            accept="image/png,image/jpeg,image/jpg"
            className="hidden"
            onChange={handleFileChange}
            disabled={isUploading}
          />
          <AmanahButton
            variant="secondary"
            size="small"
            onClick={openFilePicker}
            loading={isUploading}
            leadingIcon={<Camera className="h-4 w-4" />}
            className="absolute bottom-4 right-4 z-10 shadow-md">
            {t('editCoverPhoto')}
          </AmanahButton>
        </>
      )}
    </div>
  );
}
