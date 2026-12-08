'use client';

import React, { useCallback, useMemo, useState } from 'react';
import { useSortable, defaultAnimateLayoutChanges, AnimateLayoutChanges } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Delete, FullScreenExpandResize } from '@/svg_components';
import { GetVisualMedia } from '@/types/definitions';
import { ImageAnalyzingOverlay } from '@/components/shared/ui/overlay';
import { AmanahButton } from '@/components/shared/amanah';
import { useTranslations } from 'next-intl';

const animateLayoutChanges: AnimateLayoutChanges = (args) => {
  const { isSorting, wasDragging } = args;

  if (isSorting || wasDragging) {
    return defaultAnimateLayoutChanges(args);
  }

  return true;
};

interface CreatePostSortItemProps extends GetVisualMedia {
  onRemove: (id: string) => void;
  onApplyCaption?: (caption: string) => void;
}

export function CreatePostSortItem({ type, url, onRemove, onApplyCaption, ...props }: CreatePostSortItemProps) {
  const t = useTranslations('posts');
  const [isGenerating, setIsGenerating] = useState(false);
  const { attributes, listeners, setNodeRef, transform, transition } = useSortable({ id: url, animateLayoutChanges });

  const onRemoveClick = useCallback(() => onRemove(url), [onRemove, url]);
  const style = useMemo(
    () => ({
      transform: CSS.Transform.toString(transform),
      transition,
    }),
    [transform, transition],
  );

  const handleApplyCaption = useCallback(
    (caption: string) => {
      onApplyCaption?.(caption);
    },
    [onApplyCaption],
  );
  const handleGenerateMediaCopy = useCallback(async () => {
    if (!onApplyCaption) return;
    setIsGenerating(true);
    try {
      const endpoint = type === 'PHOTO' ? '/api/ai/image-caption' : '/api/ai/video-metadata';
      const body = type === 'PHOTO' ? { imageUrl: url } : { videoUrl: url };
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!response.ok) throw new Error('Unable to generate media copy');
      const result = await response.json();
      if (type === 'PHOTO' && result.caption) {
        const hashtags = Array.isArray(result.hashtags) ? `\n\n${result.hashtags.join(' ')}` : '';
        handleApplyCaption(`${result.caption}${hashtags}`);
      } else if (type === 'VIDEO' && result.descriptions?.short) {
        const tags = Array.isArray(result.tags) ? `\n\n${result.tags.map((tag: string) => `#${tag}`).join(' ')}` : '';
        handleApplyCaption(`${result.titles?.[0] ? `${result.titles[0]}\n\n` : ''}${result.descriptions.short}${tags}`);
      }
    } finally {
      setIsGenerating(false);
    }
  }, [handleApplyCaption, onApplyCaption, type, url]);

  return (
    <div ref={setNodeRef} style={style} className="relative">
      <button
        type="button"
        onClick={onRemoveClick}
        className="absolute right-2 top-2 z-20 rounded-lg bg-destructive p-2 hover:bg-destructive/70">
        <Delete className="stroke-destructive-foreground" />
      </button>

      {/* AI Caption/Metadata Buttons */}
      {onApplyCaption && (
        <div className="absolute left-2 top-2 z-20">
          <AmanahButton
            size="small"
            variant="secondary"
            loading={isGenerating}
            onClick={handleGenerateMediaCopy}
            className="rounded-full bg-black/60 px-2 text-white backdrop-blur-sm">
            {type === 'PHOTO' ? t('aiCaption') : t('aiDescribe')}
          </AmanahButton>
        </div>
      )}

      <div
        {...attributes}
        {...listeners}
        className="absolute left-[50%] top-[50%] z-10 inline-block translate-x-[-50%] translate-y-[-50%] cursor-move touch-none rounded-full bg-black/30 p-6">
        <FullScreenExpandResize stroke="white" strokeWidth={2} width={48} height={48} />
      </div>
      <div className="relative h-[240px]">
        <ImageAnalyzingOverlay isAnalyzing={!!props.isAnalyzing} result={props.modestyResult} />
        {type === 'PHOTO' ? (
          <img src={url} alt="" className="h-full w-full rounded-md object-cover" />
        ) : (
          // eslint-disable-next-line jsx-a11y/media-has-caption
          <video className="z-10 h-full w-full rounded-md object-cover">
            <source src={url} />
          </video>
        )}
      </div>
    </div>
  );
}
