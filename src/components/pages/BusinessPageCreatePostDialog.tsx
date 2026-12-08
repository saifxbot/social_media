'use client';

/* eslint-disable */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Globe, Lock, Play, X } from 'lucide-react';
import { useDialogs } from '@/hooks/useDialogs';
import { useToast } from '@/hooks/useToast';
import { useVideoUpload } from '@/features/channels/hooks/useVideoUpload';
import { useModestyFilterV2 } from '@/features/ai/hooks/useModestyFilterV2';
import { TextAreaWithMentionsAndHashTags } from '@/components/shared/misc';
import { GenericDialog } from '@/components/shared/modals';
import { CreatePostOptions } from '@/components/posts/CreatePostOptions';
import { VideoUploadProgress } from '@/components/videos/VideoUploadProgress';
import { AIAssistButton } from '@/components/ai/AIAssistButton';
import { AIAutoComplete } from '@/components/ai/AIAutoComplete';
import { BUSINESS_PAGE_VISIBILITY_OPTIONS, type BusinessPagePostVisibility } from '@/lib/businessPagePostVisibility';
import { useWriteBusinessPagePostMutation } from '@/hooks/useWriteBusinessPagePostMutation';
import type { BusinessPagePostTarget } from '@/contexts/BusinessPageCreatePostContext';
import { GetVisualMedia } from '@/types/definitions';
import { revokeVisualMediaObjectUrls } from '@/lib/revokeVisualMediaObjectUrls';
import { AmanahAvatar, AmanahButton, AmanahChip, AmanahImage } from '@/components/shared/amanah';
import { useTranslations } from 'next-intl';

const MAX_MEDIA_ITEMS = 10;

/** Modesty filter may return a blurred Blob; wrap it so blob URLs stay File-typed for upload. */
function toUploadFile(data: File | Blob, original: File): File {
  return data instanceof File
    ? data
    : new File([data], original.name, { type: data.type || original.type, lastModified: Date.now() });
}

function buildInitialMediaItem(file: File, objectUrl: string): GetVisualMedia | null {
  if (file.type.startsWith('video/')) {
    return { type: 'VIDEO', url: objectUrl, isAnalyzing: true };
  }
  if (file.type.startsWith('image/')) {
    return { type: 'PHOTO', url: objectUrl, isAnalyzing: true };
  }
  return null;
}

export function BusinessPageCreatePostDialog({
  target,
  onClose,
}: {
  target: BusinessPagePostTarget;
  onClose: () => void;
}) {
  const t = useTranslations('pages');
  const tCommon = useTranslations('common');
  const [content, setContent] = useState(target.initialContent ?? '');
  const [visibility, setVisibility] = useState<BusinessPagePostVisibility>('PUBLIC');
  const [visualMedia, setVisualMedia] = useState<GetVisualMedia[]>([]);
  const [processedVideos, setProcessedVideos] = useState<Map<string, { cdnUrl: string }>>(new Map());
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { confirm, alert } = useDialogs();
  const { showToast } = useToast();
  const { progress, uploadVideo, resetProgress, isUploading, isProcessing } = useVideoUpload();
  const { processImage: processModesty } = useModestyFilterV2();

  const { mutate: publishPost, isPending } = useWriteBusinessPagePostMutation(target.pageId, () => {
    target.onSuccess?.();
    onClose();
  });

  const removeMediaByUrl = useCallback((url: string) => {
    if (url.startsWith('blob:')) URL.revokeObjectURL(url);
    setVisualMedia((prev) => prev.filter((m) => m.url !== url));
    setProcessedVideos((prev) => {
      if (!prev.has(url)) return prev;
      const next = new Map(prev);
      next.delete(url);
      return next;
    });
  }, []);

  const clearAllMedia = useCallback(() => {
    revokeVisualMediaObjectUrls(visualMedia);
    setVisualMedia([]);
    setProcessedVideos(new Map());
    resetProgress();
    if (fileInputRef.current) fileInputRef.current.value = '';
  }, [resetProgress, visualMedia]);

  const startAsyncProcessing = useCallback(
    async (file: File, objectUrl: string) => {
      if (file.type.startsWith('video/')) {
        const result = await uploadVideo(file);
        if (result) {
          setProcessedVideos((prev) => {
            const next = new Map(prev);
            next.set(objectUrl, { cdnUrl: result.cdnUrls['720p'] });
            return next;
          });

          setVisualMedia((prev) =>
            prev.map((m) =>
              m.url === objectUrl
                ? {
                    ...m,
                    isAnalyzing: false,
                    modestyResult: result.isBlurred ? 'blurred' : 'safe',
                  }
                : m,
            ),
          );
        } else {
          showToast({
            title: t('uploadBlockedTitle'),
            message: t('videoUploadFailed'),
            type: 'error',
          });
          removeMediaByUrl(objectUrl);
        }
        return;
      }

      if (!file.type.startsWith('image/')) return;

      try {
        const result = await processModesty(file);
        setVisualMedia((prev) => {
          const index = prev.findIndex((item) => item.url === objectUrl);
          if (index === -1) return prev;

          const next = [...prev];
          if (result.isBlocked) {
            next[index] = { ...next[index], isAnalyzing: false, modestyResult: 'blocked' };
            showToast({
              title: t('uploadBlockedTitle'),
              message: result.reason ?? t('imageGuidelinesBlocked'),
              type: 'error',
            });
            return next;
          }

          if (result.isModified) {
            const finalFile = toUploadFile(result.file, file);
            const newUrl = URL.createObjectURL(finalFile);
            URL.revokeObjectURL(objectUrl);
            next[index] = {
              ...next[index],
              url: newUrl,
              isAnalyzing: false,
              modestyResult: 'blurred',
              isBlurred: true,
            };
            return next;
          }

          next[index] = { ...next[index], isAnalyzing: false, modestyResult: 'safe' };
          return next;
        });
      } catch (err) {
        console.warn('[BusinessPageCreatePost] Modesty check skipped:', err);
        setVisualMedia((prev) => {
          const index = prev.findIndex((item) => item.url === objectUrl);
          if (index === -1) return prev;
          const next = [...prev];
          next[index] = { ...next[index], isAnalyzing: false, modestyResult: 'safe' };
          return next;
        });
      }
    },
    [alert, processModesty, removeMediaByUrl, showToast, t, uploadVideo],
  );

  const processFiles = useCallback(
    async (files: File[]) => {
      const remaining = MAX_MEDIA_ITEMS - visualMedia.length;
      if (remaining <= 0) {
        alert({
          title: t('mediaLimitTitle'),
          message: t('mediaLimitMessage', { max: MAX_MEDIA_ITEMS }),
        });
        return;
      }

      const toAdd = files.slice(0, remaining);
      if (toAdd.length < files.length) {
        alert({
          title: t('mediaLimitTitle'),
          message: t('mediaLimitPartial', { remaining, max: MAX_MEDIA_ITEMS }),
        });
      }

      for (const file of toAdd) {
        const objectUrl = URL.createObjectURL(file);
        const item = buildInitialMediaItem(file, objectUrl);
        if (!item) {
          URL.revokeObjectURL(objectUrl);
          continue;
        }
        setVisualMedia((prev) => [...prev, item]);
        void startAsyncProcessing(file, objectUrl);
      }
    },
    [alert, startAsyncProcessing, t, visualMedia.length],
  );

  const handleVisualMediaChange: React.ChangeEventHandler<HTMLInputElement> = useCallback(
    async (e) => {
      const { files } = e.target;
      if (!files?.length) return;
      await processFiles([...files]);
      e.target.value = '';
    },
    [processFiles],
  );

  const readyMedia = visualMedia.filter((m) => {
    if (m.isAnalyzing || m.modestyResult === 'blocked') return false;
    if (m.type === 'VIDEO') return processedVideos.has(m.url);
    return true;
  });

  const handlePost = useCallback(() => {
    const hasText = content.trim().length > 0;
    if (!hasText && readyMedia.length === 0) return;

    publishPost({
      content: content.trim(),
      visibility,
      visualMedia: readyMedia,
      processedVideos,
    });
  }, [content, processedVideos, publishPost, readyMedia, visibility]);

  const exit = useCallback(() => {
    clearAllMedia();
    onClose();
  }, [clearAllMedia, onClose]);

  const handleClose = useCallback(() => {
    const isDirty = content.trim() !== (target.initialContent ?? '') || visualMedia.length > 0;
    if (isDirty) {
      confirm({
        title: t('unsavedChangesTitle'),
        message: t('discardPost'),
        onConfirm: () => setTimeout(exit, 200),
      });
      return;
    }
    exit();
  }, [confirm, content, exit, t, target.initialContent, visualMedia.length]);

  useEffect(() => {
    if (target.autoOpenUpload) {
      fileInputRef.current?.click();
    }
  }, [target.autoOpenUpload]);

  useEffect(() => {
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleClose();
    };
    document.addEventListener('keydown', onEsc, false);
    return () => document.removeEventListener('keydown', onEsc, false);
  }, [handleClose]);

  const isAnalyzing = visualMedia.some((m) => m.isAnalyzing);
  const hasBlocked = visualMedia.some((m) => m.modestyResult === 'blocked');
  const videosUploading = visualMedia.some((m) => m.type === 'VIDEO' && m.isAnalyzing);

  const mediaBusy = isPending || isUploading || isProcessing || isAnalyzing;

  const canPost = (content.trim().length > 0 || readyMedia.length > 0) && !mediaBusy && !hasBlocked;

  const gridClass =
    visualMedia.length === 1 ? 'grid-cols-1' : visualMedia.length === 2 ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-3';

  return (
    <GenericDialog title={t('createPostTitle')} handleClose={handleClose}>
      <div className="px-4 pb-2">
        <div className="mb-3 flex min-w-0 items-center gap-3">
          <AmanahAvatar name={target.pageName} src={target.pageLogo} singleInitial size="large" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-foreground [overflow-wrap:anywhere]">{target.pageName}</p>
            <div className="mt-1 flex flex-wrap gap-1.5">
              {BUSINESS_PAGE_VISIBILITY_OPTIONS.map(({ value, label }) => {
                const Icon = value === 'PUBLIC' ? Globe : Lock;
                return (
                  <AmanahChip
                    key={value}
                    selected={visibility === value}
                    onClick={() => setVisibility(value)}
                    className="!min-h-0 gap-1 !px-2.5 !py-0.5 !text-[11px]">
                    <Icon className="h-3 w-3" />
                    {label}
                  </AmanahChip>
                );
              })}
            </div>
          </div>
        </div>

        <div className="mb-3 flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <TextAreaWithMentionsAndHashTags
              content={content}
              setContent={setContent}
              placeholder={t('shareWithFollowers')}
            />
            <AIAutoComplete content={content} onAcceptSuggestion={setContent} />
          </div>
          <div className="shrink-0 self-start pt-1">
            <AmanahButton
              onClick={handlePost}
              size="small"
              className="shrink-0 whitespace-nowrap"
              disabled={!canPost}
              loading={mediaBusy}>
              {mediaBusy ? tCommon('processing') : tCommon('post')}
            </AmanahButton>
          </div>
        </div>

        {visualMedia.length > 0 && (
          <div className="relative mb-3 overflow-hidden rounded-xl border border-border/50 bg-muted/20 p-1">
            {visualMedia.length > 1 && (
              <button
                type="button"
                onClick={clearAllMedia}
                className="absolute right-2 top-2 z-10 rounded-full bg-black/60 p-1.5 text-white hover:bg-black/80"
                aria-label={t('removeAllMedia')}>
                <X className="h-4 w-4" />
              </button>
            )}
            <div className={`grid gap-1 ${gridClass}`}>
              {visualMedia.map((item) => (
                <div
                  key={item.url}
                  className={`relative mx-auto max-h-[420px] w-full overflow-hidden rounded-lg bg-black/20 ${
                    visualMedia.length === 1 ? 'aspect-[4/5]' : 'aspect-square'
                  }`}>
                  {item.type === 'PHOTO' ? (
                    <AmanahImage
                      src={item.url}
                      alt={t('postImagePreviewAlt')}
                      variant="media"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="relative h-full w-full">
                      <video src={item.url} className="h-full w-full object-cover" muted playsInline />
                      {!item.isAnalyzing && (
                        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                          <div className="rounded-full bg-black/50 p-3">
                            <Play className="h-6 w-6 fill-white text-white" />
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {item.isAnalyzing && (
                    <div className="absolute inset-0 flex items-center justify-center bg-black/40 text-xs font-medium text-white">
                      {tCommon('processing')}
                    </div>
                  )}

                  {item.modestyResult === 'blocked' && (
                    <div className="absolute inset-0 flex items-center justify-center bg-destructive/70 p-2 text-center text-xs font-medium text-white">
                      {t('blockedRemoveToContinue')}
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => removeMediaByUrl(item.url)}
                    className="absolute left-2 top-2 rounded-full bg-black/60 p-1 text-white hover:bg-black/80"
                    aria-label={t('removeMedia')}>
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="flex items-center gap-2 border-t border-border/50 pb-3 pt-3">
          <AIAssistButton content={content} onApplySuggestion={setContent} disabled={!content.trim()} />
          <span className="text-xs text-muted-foreground">{t('aiHelpWriteBetter')}</span>
        </div>

        <CreatePostOptions
          ref={fileInputRef}
          handleVisualMediaChange={handleVisualMediaChange}
          disabled={isUploading || isProcessing}
        />

        {(isUploading || isProcessing || videosUploading) && (
          <div className="pb-4">
            <VideoUploadProgress progress={progress} />
          </div>
        )}
      </div>
    </GenericDialog>
  );
}
