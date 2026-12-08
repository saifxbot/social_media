import { VisualMediaModalContextApi } from '@/contexts/VisualMediaModalContext';
import { useContext } from 'react';
import { GetVisualMedia } from '@/types/definitions';

export function useVisualMediaModal() {
  const { setModal, show } = useContext(VisualMediaModalContextApi);
  const showVisualMediaModal = ({
    visualMedia,
    initialSlide,
    postId,
    videoTitle,
    creatorName,
    creatorId,
  }: {
    visualMedia: GetVisualMedia[];
    initialSlide: number;
    postId?: number;
    videoTitle?: string;
    creatorName?: string;
    creatorId?: string;
  }) => {
    setModal({
      visualMedia,
      initialSlide,
      postId,
      videoTitle,
      creatorName,
      creatorId,
    });
    show();
  };

  return { showVisualMediaModal };
}
