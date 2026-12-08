'use client';

/* eslint-disable */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AriaDialogProps, useDialog } from 'react-aria';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { X } from 'lucide-react';
import { GetVisualMedia } from '@/types/definitions';
import { useQueryClient } from '@tanstack/react-query';
import { usePostRepostsMutations } from '@/features/posts';
import { useWritePostMutations } from '@/features/posts/hooks/useWritePostMutations';
import { useDialogs } from '@/hooks/useDialogs';
import { useToast } from '@/hooks/useToast';
import { revokeVisualMediaObjectUrls } from '@/lib/revokeVisualMediaObjectUrls';
import { ToEditValues } from '@/lib/createPost';
import { useVideoUpload } from '@/features/channels/hooks/useVideoUpload';
import { useModestyFilterV2 } from '@/features/ai/hooks/useModestyFilterV2';
import { modestyDebugLog } from '@/lib/modesty/modestyDebug';
import { TextAreaWithMentionsAndHashTags } from '@/components/shared/misc';
import { GenericDialog } from '@/components/shared/modals';
import { ProfilePhotoOwn } from '@/components/shared/ui/profile/ProfilePhotoOwn';
import { CreatePostOptions } from '@/components/posts/CreatePostOptions';
import { VideoUploadProgress } from '@/components/videos/VideoUploadProgress';
import { AIAssistButton } from '@/components/ai/AIAssistButton';
import { AIAutoComplete } from '@/components/ai/AIAutoComplete';
import { CreatePostFinishStep } from '@/components/posts/CreatePostFinishStep';
import { defaultPostFormValues, postFormSchema, PostFormValues } from '@/components/posts/createPostForm';
import { AmanahButton } from '@/components/shared/amanah';
import { IslamicThoughtTransformerModal } from '@/components/ai/IslamicThoughtTransformerModal';
import { Sparkles, ShieldCheck } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { QuotePreview } from '@/components/posts/QuotePreview';

type Step = 'compose' | 'finish';

function CreatePostFinishDialog({
  children,
  onRequestClose,
  ...props
}: AriaDialogProps & { children: React.ReactNode; onRequestClose: () => void }) {
  const tCommon = useTranslations('common');
  const dialogRef = useRef(null);
  const { dialogProps } = useDialog(props, dialogRef);

  const handleBackdropMouseDown = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (e.target === e.currentTarget) onRequestClose();
    },
    [onRequestClose],
  );

  return (
    <div
      {...dialogProps}
      ref={dialogRef}
      onMouseDown={handleBackdropMouseDown}
      className="flex h-full w-full flex-col items-center overflow-y-auto p-2 sm:justify-center">
      <div className="w-full min-w-0 max-w-[1019px]" onMouseDown={(e) => e.stopPropagation()}>
        <div className="relative mb-6 overflow-hidden rounded-xl border border-border bg-popover">
          <button
            type="button"
            onClick={onRequestClose}
            aria-label={tCommon('close')}
            className="absolute right-3 top-3 z-10 flex h-10 w-10 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground">
            <X className="h-5 w-5" />
          </button>
          {children}
        </div>
      </div>
    </div>
  );
}

export function CreatePostDialog({
  toEditValues,
  setShown,
  hideMediaUpload = false,
}: {
  toEditValues: ToEditValues | null;
  setShown: (isOpen: boolean) => void;
  hideMediaUpload?: boolean;
}) {
  const t = useTranslations('posts');
  const tCommon = useTranslations('common');
  // postId === 0 means pre-filled content for new post (from AI suggestions)
  const mode: 'create' | 'edit' = toEditValues === null || toEditValues.postId === 0 ? 'create' : 'edit';
  const initialVisualMedia = toEditValues?.initialVisualMedia ?? [];
  const [step, setStep] = useState<Step>(mode === 'edit' && initialVisualMedia.length > 0 ? 'finish' : 'compose');
  const [content, setContent] = useState(toEditValues?.initialContent || '');
  const [visualMedia, setVisualMedia] = useState<GetVisualMedia[]>(initialVisualMedia);
  const [processedVideos, setProcessedVideos] = useState<Map<string, { cdnUrl: string; thumbnail: string }>>(new Map());
  const [aiSignature, setAiSignature] = useState<string | undefined>(undefined);
  const [aiTimestamp, setAiTimestamp] = useState<number | undefined>(undefined);
  const [isVerifiedIslamic, setIsVerifiedIslamic] = useState<boolean>(Boolean(toEditValues?.initialContent));
  const [showTransformer, setShowTransformer] = useState<boolean>(false);

  const handleContentChange: React.Dispatch<React.SetStateAction<string>> = useCallback((action) => {
    setContent((prev) => {
      const next = typeof action === 'function' ? action(prev) : action;
      // If the text is changed manually, invalidate the verification
      setIsVerifiedIslamic(false);
      setAiSignature(undefined);
      setAiTimestamp(undefined);
      return next;
    });
  }, []);

  const handleSelectIslamicVariation = useCallback(
    ({ text, signature, timestamp }: { text: string; signature: string; timestamp: number }) => {
      setContent(text);
      setAiSignature(signature);
      setAiTimestamp(timestamp);
      setIsVerifiedIslamic(true);
      setShowTransformer(false);
    },
    [],
  );

  const form = useForm<PostFormValues>({
    resolver: zodResolver(postFormSchema),
    defaultValues: {
      ...defaultPostFormValues,
      title: toEditValues?.initialContent ?? '',
      description: toEditValues?.initialDescription ?? '',
      visibility: toEditValues?.initialVisibility ?? defaultPostFormValues.visibility,
      category: toEditValues?.initialCategory ?? '',
      postType: (toEditValues?.initialPostType as PostFormValues['postType']) ?? defaultPostFormValues.postType,
      allowComment: toEditValues?.initialAllowComment ?? defaultPostFormValues.allowComment,
      allowShare: toEditValues?.initialAllowShare ?? defaultPostFormValues.allowShare,
      allowRepost: toEditValues?.initialAllowRepost ?? defaultPostFormValues.allowRepost,
    },
  });

  const exitCreatePostModal = useCallback(() => setShown(false), [setShown]);
  const { createPostMutation, updatePostMutation } = useWritePostMutations({
    visualMedia,
    exitCreatePostModal,
    processedVideos,
    onEditSuccess: toEditValues?.onSuccess,
    quoteOfId: toEditValues?.quoteOf?.id,
  });
  const quoteOf = toEditValues?.quoteOf;
  const qc = useQueryClient();
  const { repostMutation } = usePostRepostsMutations({ postId: quoteOf?.id ?? 0 });
  // Repost dialog: no text means a plain (toggle-able) repost; text makes it a post of its own
  const isPlainRepostSubmit = !!quoteOf && content.trim() === '' && !toEditValues?.quoteTextRequired;
  const { confirm } = useDialogs();
  const { showToast } = useToast();
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const { progress, uploadVideo, resetProgress, isUploading, isProcessing, isModerating } = useVideoUpload();
  const { processImage: processModesty } = useModestyFilterV2();
  // Keep the latest step in a ref so processFiles can read it without re-creating the callback
  const stepRef = useRef(step);
  useEffect(() => {
    stepRef.current = step;
  }, [step]);

  // Kick off async processing (modesty scan / video upload) for a given file whose
  // initial VisualMedia entry is already in state at the given objectUrl.
  const startAsyncProcessing = useCallback(
    async (file: File, objectUrl: string) => {
      if (file.type.startsWith('video/')) {
        setVisualMedia((prev) => {
          const index = prev.findIndex((item) => item.url === objectUrl);
          if (index === -1) return prev;
          const next = [...prev];
          next[index] = { ...next[index], isAnalyzing: true };
          return next;
        });

        modestyDebugLog('[CreatePost] video upload: fast upload; server applies permanent modesty blur', {
          name: file.name,
          size: file.size,
          type: file.type,
        });
        const result = await uploadVideo(file);
        if (result) {
          modestyDebugLog('[CreatePost] video upload complete', {
            isBlurred: !!result.isBlurred,
            modestyResult: result.isBlurred ? 'blurred' : 'safe',
          });

          setVisualMedia((prev) => {
            const index = prev.findIndex((item) => item.url === objectUrl);
            if (index === -1) return prev;
            const next = [...prev];
            next[index] = {
              ...next[index],
              isAnalyzing: false,
              // Do not set isBlurred — that flag shows a "content moderated" blocker in the feed.
              // Privacy blur is burned into CDN pixels on the server (and runtime overlay as backup).
              modestyResult: result.isBlurred ? 'blurred' : 'safe',
            };
            return next;
          });

          setProcessedVideos((prev) => {
            const newMap = new Map(prev);
            newMap.set(objectUrl, {
              cdnUrl: result.cdnUrls['720p'],
              thumbnail: result.cdnUrls.thumbnail,
            });
            return newMap;
          });
        } else {
          showToast({
            title: t('uploadFailedTitle'),
            message: t('videoUploadFailed'),
            type: 'error',
          });
          setVisualMedia((prev) => prev.filter((item) => item.url !== objectUrl));
        }
      } else if (file.type.startsWith('image/')) {
        processModesty(file)
          .then((result) => {
            setVisualMedia((prev) => {
              const index = prev.findIndex((item) => item.url === objectUrl);
              if (index === -1) return prev;

              const newItems = [...prev];

              if (result.isBlocked) {
                newItems[index] = {
                  ...newItems[index],
                  isAnalyzing: false,
                  modestyResult: 'blocked',
                };
                showToast({
                  title: t('uploadBlockedTitle'),
                  message: result.reason || t('immodestContent'),
                  type: 'error',
                });
              } else if (result.isModified) {
                const newUrl = URL.createObjectURL(result.file);
                URL.revokeObjectURL(objectUrl);

                newItems[index] = {
                  ...newItems[index],
                  url: newUrl,
                  isAnalyzing: false,
                  modestyResult: 'blurred',
                };
              } else {
                newItems[index] = {
                  ...newItems[index],
                  isAnalyzing: false,
                  modestyResult: 'safe',
                };
              }

              return newItems;
            });
          })
          .catch((err) => {
            console.error('[CreatePost] Modesty processing failed:', err);
            setVisualMedia((prev) => {
              const index = prev.findIndex((item) => item.url === objectUrl);
              if (index === -1) return prev;
              const newItems = [...prev];
              newItems[index] = { ...newItems[index], isAnalyzing: false, modestyResult: 'safe' };
              return newItems;
            });
          });
      }
    },
    [processModesty, showToast, t, uploadVideo],
  );

  const buildInitialItem = useCallback((file: File, objectUrl: string): GetVisualMedia | null => {
    if (file.type.startsWith('video/')) {
      return { type: 'VIDEO', url: objectUrl, isAnalyzing: true };
    }
    if (file.type.startsWith('image/')) {
      return { type: 'PHOTO', url: objectUrl, isAnalyzing: true };
    }
    return null;
  }, []);

  const processFiles = useCallback(
    async (filesArr: File[]) => {
      let didTransition = false;
      for (const file of filesArr) {
        const objectUrl = URL.createObjectURL(file);
        const item = buildInitialItem(file, objectUrl);
        if (item === null) {
          URL.revokeObjectURL(objectUrl);
          continue;
        }

        // Snap to the Finish step immediately on first file add (create + compose).
        if (!didTransition && mode === 'create' && stepRef.current === 'compose') {
          form.setValue('title', content, { shouldDirty: false });
          setStep('finish');
          didTransition = true;
        }

        setVisualMedia((prev) => [...prev, item]);
        await startAsyncProcessing(file, objectUrl);
      }
    },
    [buildInitialItem, content, form, mode, startAsyncProcessing],
  );

  const removeMediaByUrl = useCallback((url: string) => {
    if (url.startsWith('blob:')) URL.revokeObjectURL(url);
    setVisualMedia((prev) => prev.filter((m) => m.url !== url));
    setProcessedVideos((prev) => {
      if (!prev.has(url)) return prev;
      const newMap = new Map(prev);
      newMap.delete(url);
      return newMap;
    });
  }, []);

  const reorderMedia = useCallback((orderedUrls: string[]) => {
    setVisualMedia((prev) => {
      const byUrl = new Map(prev.map((m) => [m.url, m]));
      const next: GetVisualMedia[] = [];
      for (const url of orderedUrls) {
        const m = byUrl.get(url);
        if (m) next.push(m);
      }
      return next.length === prev.length ? next : prev;
    });
  }, []);

  const handleVisualMediaChange: React.ChangeEventHandler<HTMLInputElement> = useCallback(
    async (e) => {
      const { files } = e.target;
      if (files === null) return;
      await processFiles([...files]);
      e.target.value = '';
    },
    [processFiles],
  );

  // Build PostFormValues for the compose-step submit path. Only `title` (content)
  // is editable from compose; everything else passes through unchanged on edit so
  // the PATCH doesn't blow away existing metadata.
  const buildComposeValues = useCallback(
    (): PostFormValues => ({
      ...defaultPostFormValues,
      title: content,
      description: toEditValues?.initialDescription ?? defaultPostFormValues.description,
      visibility: toEditValues?.initialVisibility ?? defaultPostFormValues.visibility,
      category: toEditValues?.initialCategory ?? defaultPostFormValues.category,
      postType: (toEditValues?.initialPostType as PostFormValues['postType']) ?? defaultPostFormValues.postType,
      allowComment: toEditValues?.initialAllowComment ?? defaultPostFormValues.allowComment,
      allowShare: toEditValues?.initialAllowShare ?? defaultPostFormValues.allowShare,
      allowRepost: toEditValues?.initialAllowRepost ?? defaultPostFormValues.allowRepost,
      aiSignature,
      aiTimestamp,
    }),
    [aiSignature, aiTimestamp, content, toEditValues],
  );

  const handleComposePost = useCallback(() => {
    if (isPlainRepostSubmit) {
      repostMutation.mutate(undefined, {
        onSuccess: () => {
          qc.invalidateQueries({ queryKey: ['posts'] });
          exitCreatePostModal();
        },
        onError: () => showToast({ title: t('repostFailed'), type: 'error' }),
      });
      return;
    }
    if (mode === 'create') {
      createPostMutation.mutate(buildComposeValues());
    } else {
      if (!toEditValues) return;
      updatePostMutation.mutate({ postId: toEditValues.postId, values: buildComposeValues() });
    }
  }, [
    buildComposeValues,
    createPostMutation,
    mode,
    toEditValues,
    updatePostMutation,
    isPlainRepostSubmit,
    repostMutation,
    qc,
    exitCreatePostModal,
    showToast,
    t,
    tCommon,
  ]);

  const handleFinishPost = useCallback(
    (values: PostFormValues) => {
      if (mode === 'create') {
        createPostMutation.mutate(values);
      } else {
        if (!toEditValues) return;
        updatePostMutation.mutate({ postId: toEditValues.postId, values });
      }
    },
    [createPostMutation, mode, toEditValues, updatePostMutation],
  );

  const exit = useCallback(() => {
    exitCreatePostModal();
    revokeVisualMediaObjectUrls(visualMedia);
    resetProgress();
  }, [exitCreatePostModal, visualMedia, resetProgress]);

  const confirmExit = useCallback(() => {
    confirm({
      title: t('unsavedChangesTitle'),
      message: t('unsavedChangesMessage'),
      onConfirm: () => setTimeout(() => exit(), 300),
    });
  }, [confirm, exit, t]);

  const handleClose = useCallback(() => {
    const isComposeDirty =
      mode === 'create'
        ? content !== '' || visualMedia.length > 0
        : content !== toEditValues?.initialContent || visualMedia !== toEditValues.initialVisualMedia;
    const isFinishDirty = form.formState.isDirty || visualMedia !== (toEditValues?.initialVisualMedia ?? []);

    const isDirty = step === 'compose' ? isComposeDirty : isComposeDirty || isFinishDirty;
    if (isDirty) {
      confirmExit();
      return;
    }
    exit();
  }, [confirmExit, content, exit, form.formState.isDirty, mode, step, toEditValues, visualMedia]);

  useEffect(() => {
    if (step !== 'compose') return;
    if (textareaRef.current === null) return;
    textareaRef.current.focus();
  }, [step]);

  useEffect(() => {
    const onEscPressed = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleClose();
    };

    document.addEventListener('keydown', onEscPressed, false);
    return () => {
      document.removeEventListener('keydown', onEscPressed, false);
    };
  }, [handleClose]);

  if (step === 'finish') {
    return (
      <CreatePostFinishDialog onRequestClose={handleClose}>
        <CreatePostFinishStep
          mode={mode}
          form={form}
          visualMedia={visualMedia}
          processedVideos={processedVideos}
          processFiles={processFiles}
          removeMediaByUrl={removeMediaByUrl}
          reorderMedia={reorderMedia}
          onPost={handleFinishPost}
          isSubmitting={createPostMutation.isPending || updatePostMutation.isPending}
          isUploading={isUploading || isModerating}
          isProcessing={isProcessing}
          progress={progress}
        />
      </CreatePostFinishDialog>
    );
  }

  return (
    <GenericDialog
      title={quoteOf ? t('repostPost') : mode === 'edit' ? t('editPost') : t('createPost')}
      handleClose={handleClose}>
      <div className="mb-[18px] flex flex-col gap-3 px-4">
        <div className="flex flex-row items-start gap-3">
          <div className="h-11 w-11 shrink-0">
            <ProfilePhotoOwn />
          </div>
          <div className="flex min-w-0 flex-1 flex-col justify-center">
            <TextAreaWithMentionsAndHashTags
              content={content}
              setContent={handleContentChange}
              placeholder={quoteOf ? t('quotePlaceholder') : t('sharePlaceholder')}
            />
            {quoteOf && <QuotePreview post={quoteOf} />}
            <AIAutoComplete content={content} onAcceptSuggestion={(s) => handleContentChange(s)} />
          </div>
          <div className="shrink-0 self-start">
            <AmanahButton
              onClick={handleComposePost}
              size="small"
              className="shrink-0 whitespace-nowrap"
              disabled={
                (content === '' && visualMedia.length === 0 && !(quoteOf && !toEditValues?.quoteTextRequired)) ||
                (content !== '' && !isVerifiedIslamic && !quoteOf) ||
                isUploading ||
                isModerating ||
                isProcessing ||
                visualMedia.some((m) => m.isAnalyzing || m.modestyResult === 'blocked')
              }
              loading={
                createPostMutation.isPending ||
                updatePostMutation.isPending ||
                repostMutation.isPending ||
                isUploading ||
                isModerating ||
                isProcessing ||
                visualMedia.some((m) => m.isAnalyzing)
              }>
              {isUploading || isModerating || isProcessing || visualMedia.some((m) => m.isAnalyzing)
                ? tCommon('processing')
                : quoteOf
                ? t('repostPost')
                : tCommon('post')}
            </AmanahButton>
          </div>
        </div>

        {/* Islamic Verification Status / Refine CTA */}
        {content.trim() !== '' && !quoteOf && (
          <div>
            {isVerifiedIslamic ? (
              <div className="flex items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2 text-xs font-semibold text-emerald-800 dark:text-emerald-200">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  <span>{t('islamicVerified')}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowTransformer(true)}
                  className="text-xs font-medium text-emerald-700 underline hover:text-emerald-900 dark:text-emerald-300 dark:hover:text-emerald-100">
                  {t('refineAgain')}
                </button>
              </div>
            ) : (
              <div className="flex flex-col items-start justify-between gap-2 rounded-xl border border-primary/30 bg-gradient-to-r from-primary/10 via-emerald-500/10 to-teal-500/10 p-3 sm:flex-row sm:items-center">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  <span className="text-xs font-medium text-foreground">{t('convertToIslamic')}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowTransformer(true)}
                  className="flex shrink-0 items-center gap-1.5 rounded-full bg-gradient-to-r from-emerald-600 to-teal-600 px-3.5 py-1.5 text-xs font-bold text-white shadow-sm transition-all hover:from-emerald-700 hover:to-teal-700">
                  <Sparkles className="h-3.5 w-3.5" />
                  {t('refineIntoIslamic')}
                </button>
              </div>
            )}
          </div>
        )}

        {/* Thought Transformer Interactive Modal / Drawer */}
        {showTransformer && (
          <IslamicThoughtTransformerModal
            thought={content}
            onSelectVariation={handleSelectIslamicVariation}
            onClose={() => setShowTransformer(false)}
          />
        )}
      </div>

      {/* AI Assist Section (not shown when quoting) */}
      {!quoteOf && (
        <div className="flex flex-col gap-2 border-t border-border/50 px-4 pb-3 pt-3 sm:flex-row sm:items-center">
          <AIAssistButton
            content={content}
            onApplySuggestion={(s) => handleContentChange(s)}
            disabled={!content.trim()}
          />
          <span className="min-w-0 flex-1 text-xs text-muted-foreground">{t('aiHelpRefine')}</span>
        </div>
      )}

      {!hideMediaUpload && !quoteOf && (
        <CreatePostOptions
          handleVisualMediaChange={handleVisualMediaChange}
          disabled={isUploading || isModerating || isProcessing}
        />
      )}
      {(isUploading || isModerating || isProcessing) && (
        <div className="px-4 pb-4">
          <VideoUploadProgress progress={progress} />
        </div>
      )}
    </GenericDialog>
  );
}
