'use client';

/* eslint-disable */

import React, { DragEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Controller, UseFormReturn } from 'react-hook-form';
import { BarChart, ChevronDown, Users, X } from 'lucide-react';
import {
  DndContext,
  DragEndEvent,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  horizontalListSortingStrategy,
  sortableKeyboardCoordinates,
  useSortable,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { GetVisualMedia } from '@/types/definitions';
import Button from '@/components/shared/ui/button';
import { FormLabel, Switch } from '@/components/shared/ui/form';
import { VideoUploadProgress } from '@/components/videos/VideoUploadProgress';
import { ImageAnalyzingOverlay } from '@/components/shared/ui/overlay/ImageAnalyzingOverlay';
import type { VideoUploadProgress as VideoUploadProgressState } from '@/features/channels/hooks/useVideoUpload';
import { PostFormValues, VISIBILITY_OPTIONS } from '@/components/posts/createPostForm';
import { mainCategories, extraCategories } from '@/components/discovery/DiscoverCategories';
import { cn } from '@/lib/cn';
import { useTranslations } from 'next-intl';

type DropdownOption = { value: string; label: string };
type DropdownIcon = React.ComponentType<{ className?: string }>;

interface DropdownFieldProps {
  ariaLabel: string;
  icon: DropdownIcon;
  options: readonly DropdownOption[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}

function DropdownField({ ariaLabel, icon: Icon, options, value, onChange, placeholder }: DropdownFieldProps) {
  const t = useTranslations('posts');
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const selected = options.find((o) => o.value === value);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="flex h-[48px] w-full items-center gap-2 rounded-[15px] border-[0.5px] border-primary bg-white px-4 text-left text-[14px] text-slate-900 outline-none focus:ring-2 focus:ring-primary/30">
        <Icon className="h-4 w-4 shrink-0 text-slate-500" />
        <span className={cn('flex-1 truncate', !selected && 'text-slate-400')}>
          {selected?.label ?? placeholder ?? t('select')}
        </span>
        <ChevronDown className={cn('h-6 w-6 shrink-0 text-slate-500 transition-transform', open && 'rotate-180')} />
      </button>
      {open && (
        <ul
          role="listbox"
          className="slim-scrollbar absolute left-0 right-0 z-10 mt-2 max-h-60 overflow-auto rounded-[15px] border-[0.5px] border-primary bg-popover py-1 shadow-lg">
          {options.map((opt) => {
            const isSelected = opt.value === value;
            return (
              <li key={opt.value} role="option" aria-selected={isSelected}>
                <button
                  type="button"
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                  }}
                  className={cn(
                    'w-full px-4 py-2 text-left text-[14px] hover:bg-accent hover:text-accent-foreground',
                    isSelected && 'font-semibold',
                  )}>
                  {opt.label}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

interface ThumbnailTileProps {
  item: GetVisualMedia;
  posterUrl?: string;
  isSelected: boolean;
  onSelect: (url: string) => void;
  onRemove: (url: string) => void;
}

function ThumbnailTile({ item, posterUrl, isSelected, onSelect, onRemove }: ThumbnailTileProps) {
  const t = useTranslations('posts');
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: item.url });

  const style = useMemo(
    () => ({
      transform: CSS.Transform.toString(transform),
      transition,
      opacity: isDragging ? 0.5 : 1,
    }),
    [transform, transition, isDragging],
  );

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      className={cn(
        'group relative h-[136px] w-[77px] shrink-0 cursor-grab overflow-hidden rounded-[15px] border-2 active:cursor-grabbing',
        isSelected ? 'border-primary' : 'border-transparent',
      )}>
      <button
        type="button"
        aria-label={item.type === 'PHOTO' ? t('selectImage') : t('selectVideo')}
        onClick={() => onSelect(item.url)}
        className="absolute inset-0 z-0 h-full w-full">
        {item.type === 'PHOTO' ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={item.url} alt="" className="h-full w-full object-cover" />
        ) : posterUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={posterUrl} alt="" className="h-full w-full object-cover" />
        ) : (
          <video src={item.url} muted playsInline className="h-full w-full object-cover" />
        )}
      </button>
      <ImageAnalyzingOverlay isAnalyzing={!!item.isAnalyzing} result={item.modestyResult} />
      <button
        type="button"
        aria-label={t('removeMedia')}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation();
          onRemove(item.url);
        }}
        className="absolute right-1 top-1 z-10 flex h-5 w-5 items-center justify-center rounded-full bg-black/60 text-white opacity-0 transition-opacity hover:bg-black/80 group-hover:opacity-100">
        <X className="h-3 w-3" />
      </button>
    </div>
  );
}

interface CreatePostFinishStepProps {
  mode: 'create' | 'edit';
  form: UseFormReturn<PostFormValues>;
  visualMedia: GetVisualMedia[];
  processedVideos: Map<string, { cdnUrl: string; thumbnail: string }>;
  processFiles: (files: File[]) => void | Promise<void>;
  removeMediaByUrl: (url: string) => void;
  reorderMedia: (orderedUrls: string[]) => void;
  onPost: (values: PostFormValues) => void;
  isSubmitting: boolean;
  isUploading: boolean;
  isProcessing: boolean;
  progress: VideoUploadProgressState;
}

const SWITCH_CLASS = 'h-[22.5px] w-10';
const SWITCH_KNOB_CLASS = 'h-[18.5px] w-[18.5px]';
const FIELD_INPUT_CLASS =
  'h-[48px] w-full rounded-[15px] border-[0.5px] border-primary bg-white px-4 text-[14px] text-slate-900 placeholder:text-slate-400 outline-none focus:ring-2 focus:ring-primary/30';
const ACCEPTED_MIMES = ['image/png', 'image/jpeg', 'image/jpg', 'video/mp4'];

export function CreatePostFinishStep({
  mode,
  form,
  visualMedia,
  processedVideos,
  processFiles,
  removeMediaByUrl,
  reorderMedia,
  onPost,
  isSubmitting,
  isUploading,
  isProcessing,
  progress,
}: CreatePostFinishStepProps) {
  const t = useTranslations('posts');
  const tCommon = useTranslations('common');
  const { control, watch, handleSubmit } = form;
  const appendInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [selectedUrl, setSelectedUrl] = useState<string | null>(null);

  const categories = useMemo(() => [...mainCategories.filter((c) => c.value !== 'ALL'), ...extraCategories], []);
  const visibilityOptions = useMemo(
    () =>
      VISIBILITY_OPTIONS.map((o) => ({
        value: o.value,
        label:
          o.value === 'PUBLIC'
            ? t('visibilityEveryone')
            : o.value === 'UNLISTED'
              ? t('visibilityFriends')
              : t('visibilityOnlyMe'),
      })),
    [t],
  );

  const hasMedia = visualMedia.length > 0;
  const selectedMedia =
    (selectedUrl !== null ? visualMedia.find((m) => m.url === selectedUrl) : undefined) ?? visualMedia[0];
  const selectedIsImage = selectedMedia?.type === 'PHOTO';
  const selectedVideoThumbnail =
    selectedMedia?.type === 'VIDEO' ? processedVideos.get(selectedMedia.url)?.thumbnail : undefined;

  const isAnalyzing = visualMedia.some((m) => m.isAnalyzing);
  const isBlocked = visualMedia.some((m) => m.modestyResult === 'blocked');
  const selectedResult = selectedMedia?.modestyResult;
  const selectedAnalyzing = selectedMedia?.isAnalyzing ?? false;
  const title = watch('title') || '';
  const description = watch('description') || '';

  // If the selected URL disappears (removed, or swapped during modesty blurring),
  // fall back so derived `selectedMedia` resolves to the first item or undefined.
  useEffect(() => {
    if (selectedUrl === null) return;
    if (!visualMedia.some((m) => m.url === selectedUrl)) setSelectedUrl(null);
  }, [selectedUrl, visualMedia]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const handleDragEndStrip = useCallback(
    (event: DragEndEvent) => {
      const { active, over } = event;
      if (!over || active.id === over.id) return;
      const oldIndex = visualMedia.findIndex((m) => m.url === active.id);
      const newIndex = visualMedia.findIndex((m) => m.url === over.id);
      if (oldIndex === -1 || newIndex === -1) return;
      const nextOrder = arrayMove(visualMedia, oldIndex, newIndex).map((m) => m.url);
      reorderMedia(nextOrder);
    },
    [reorderMedia, visualMedia],
  );

  const openAppendPicker = useCallback(() => appendInputRef.current?.click(), []);

  const handleAppendInputChange: React.ChangeEventHandler<HTMLInputElement> = useCallback(
    async (e) => {
      const { files } = e.target;
      if (files === null || files.length === 0) return;
      await processFiles([...files]);
      e.target.value = '';
    },
    [processFiles],
  );

  const handleDragOver = useCallback((e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback((e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
  }, []);

  const handleDrop = useCallback(
    async (e: DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      setIsDragging(false);
      const dropped = Array.from(e.dataTransfer.files).filter((f) =>
        ACCEPTED_MIMES.some((mime) => f.type === mime || f.type.startsWith(mime.split('/')[0] + '/')),
      );
      if (dropped.length === 0) return;
      await processFiles(dropped);
    },
    [processFiles],
  );

  const submit = useCallback(() => {
    handleSubmit((values) => onPost(values))();
  }, [handleSubmit, onPost]);

  return (
    <div className="px-6 pb-6 pt-6">
      <div className="mb-10 flex items-start justify-between gap-4 pr-12">
        <div className="flex min-w-0 flex-col gap-6">
          <h3 className="text-[20px] font-normal leading-none text-foreground [overflow-wrap:anywhere]">
            {mode === 'edit' ? t('editYourPost') : t('finishYourPost')}
          </h3>
          <p className="max-w-[448px] text-[16px] font-normal leading-normal text-[#8E8E93]">
            {t('finishSubtitle')}
          </p>
        </div>
      </div>

      <div className="slim-scrollbar grid max-h-[calc(100vh-240px)] grid-cols-1 gap-6 overflow-y-auto overflow-x-hidden pr-3 sm:pr-4 md:grid-cols-[minmax(280px,386px)_minmax(0,1fr)]">
        {/* Left column — selected media preview */}
        <div
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          className={cn(
            'relative rounded-[15px] border-[0.755px] border-dashed border-[#8E8E93] p-4 transition-colors',
            isDragging && 'border-primary bg-primary/5',
          )}>
          {selectedMedia ? (
            <div className="relative aspect-[354/669] w-full overflow-hidden rounded-[15px]">
              {selectedIsImage ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  key={selectedMedia.url}
                  src={selectedMedia.url}
                  alt={t('postPreviewAlt')}
                  className="h-full w-full object-cover"
                />
              ) : (
                <video
                  key={selectedMedia.url}
                  src={selectedMedia.url}
                  poster={selectedVideoThumbnail}
                  muted
                  playsInline
                  className="h-full w-full object-cover"
                />
              )}
              {!selectedAnalyzing && selectedResult !== 'blocked' && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-black/25">
                  <span className="text-[16px] text-[#F0F0F0]">{t('addMoreMedia')}</span>
                  <button
                    type="button"
                    onClick={openAppendPicker}
                    className="flex h-8 w-[210px] items-center justify-center rounded-full bg-primary px-4 text-[12px] text-white hover:bg-primary/90">
                    {t('upload')}
                  </button>
                </div>
              )}
              <ImageAnalyzingOverlay isAnalyzing={selectedAnalyzing} result={selectedResult} />
            </div>
          ) : (
            <div className="flex aspect-[354/669] w-full items-center justify-center rounded-[15px] bg-white p-6">
              <Button onPress={openAppendPicker}>{t('uploadMedia')}</Button>
            </div>
          )}
          <input
            ref={appendInputRef}
            type="file"
            className="hidden"
            onChange={handleAppendInputChange}
            accept="video/*,.jpg,.jpeg,.png"
            multiple
          />
        </div>

        {/* Right column — form fields */}
        <div className="flex flex-col gap-10">
          {/* Post Title */}
          <div className="flex flex-col gap-2">
            <FormLabel className="mb-0" htmlFor="post-title">
              {t('postTitle')}
            </FormLabel>
            <Controller
              control={control}
              name="title"
              render={({ field: { value, onChange, ref }, fieldState: { error } }) => (
                <>
                  <input
                    id="post-title"
                    type="text"
                    aria-label={t('postTitle')}
                    value={value}
                    onChange={(e) => onChange(e.target.value)}
                    ref={ref}
                    className={FIELD_INPUT_CLASS}
                  />
                  {error?.message && <p className="text-[12px] text-destructive">{error.message}</p>}
                </>
              )}
            />
            <div className="flex justify-end text-[10px] tracking-[0.3px] text-[#8E8E93]">{title.length}/150</div>
          </div>

          {/* Visibility + Category */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-2">
              <FormLabel className="mb-0">{t('whoCanView')}</FormLabel>
              <Controller
                control={control}
                name="visibility"
                render={({ field: { value, onChange } }) => (
                  <DropdownField
                    ariaLabel={t('whoCanView')}
                    icon={Users}
                    options={visibilityOptions}
                    value={value}
                    onChange={(v) => onChange(v as PostFormValues['visibility'])}
                  />
                )}
              />
            </div>
            <div className="flex flex-col gap-2">
              <FormLabel className="mb-0">{t('category')}</FormLabel>
              <Controller
                control={control}
                name="category"
                render={({ field: { value, onChange } }) => (
                  <DropdownField
                    ariaLabel={t('category')}
                    icon={BarChart}
                    options={categories}
                    value={value}
                    onChange={onChange}
                    placeholder={t('selectCategory')}
                  />
                )}
              />
            </div>
          </div>

          {/* Description */}
          <div className="flex flex-col gap-2">
            <FormLabel className="mb-0" htmlFor="post-description">
              {tCommon('description')}
            </FormLabel>
            <Controller
              control={control}
              name="description"
              render={({ field: { value, onChange, ref }, fieldState: { error } }) => (
                <>
                  <textarea
                    id="post-description"
                    aria-label={tCommon('description')}
                    value={value}
                    onChange={(e) => onChange(e.target.value)}
                    ref={ref}
                    placeholder={t('descriptionPlaceholder')}
                    className="h-[152px] w-full resize-none rounded-[15px] border-[0.5px] border-primary bg-white px-4 pb-2 pt-4 text-[14px] text-slate-900 outline-none placeholder:text-slate-400 focus:ring-2 focus:ring-primary/30"
                  />
                  {error?.message && <p className="text-[12px] text-destructive">{error.message}</p>}
                </>
              )}
            />
            <div className="flex justify-end text-[10px] tracking-[0.3px] text-[#8E8E93]">{description.length}/300</div>
          </div>

          {/* Thumbnails Cover — reorderable strip */}
          {hasMedia && (
            <div className="flex flex-col gap-2">
              <FormLabel className="mb-0">{t('thumbnailsCover')}</FormLabel>
              <div className="flex h-[152px] items-center gap-2 overflow-x-auto rounded-[15px] border-[0.5px] border-primary bg-white p-2">
                <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEndStrip}>
                  <SortableContext items={visualMedia.map((m) => m.url)} strategy={horizontalListSortingStrategy}>
                    {visualMedia.map((item) => {
                      const poster = item.type === 'VIDEO' ? processedVideos.get(item.url)?.thumbnail : undefined;
                      const isSel = (selectedMedia?.url ?? visualMedia[0]?.url) === item.url;
                      return (
                        <ThumbnailTile
                          key={item.url}
                          item={item}
                          posterUrl={poster}
                          isSelected={isSel}
                          onSelect={setSelectedUrl}
                          onRemove={removeMediaByUrl}
                        />
                      );
                    })}
                  </SortableContext>
                </DndContext>
              </div>
            </div>
          )}

          {/* Allow Users to */}
          <div className="flex flex-col gap-2">
            <FormLabel className="mb-0">{t('allowUsersTo')}</FormLabel>
            <div className="flex flex-wrap items-center gap-4">
              <Controller
                control={control}
                name="allowComment"
                render={({ field: { value, onChange } }) => (
                  <div className="flex items-center gap-2">
                    <span className="text-[14px] text-foreground">{t('comment')}</span>
                    <Switch
                      aria-label={t('allowComments')}
                      isSelected={value}
                      onChange={onChange}
                      className={SWITCH_CLASS}
                      knobClassName={SWITCH_KNOB_CLASS}
                    />
                  </div>
                )}
              />
              <Controller
                control={control}
                name="allowShare"
                render={({ field: { value, onChange } }) => (
                  <div className="flex items-center gap-2">
                    <span className="text-[14px] text-foreground">{t('share')}</span>
                    <Switch
                      aria-label={t('allowSharing')}
                      isSelected={value}
                      onChange={onChange}
                      className={SWITCH_CLASS}
                      knobClassName={SWITCH_KNOB_CLASS}
                    />
                  </div>
                )}
              />
              <Controller
                control={control}
                name="allowRepost"
                render={({ field: { value, onChange } }) => (
                  <div className="flex items-center gap-2">
                    <span className="text-[14px] text-foreground">{t('repost')}</span>
                    <Switch
                      aria-label={t('allowReposts')}
                      isSelected={value}
                      onChange={onChange}
                      className={SWITCH_CLASS}
                      knobClassName={SWITCH_KNOB_CLASS}
                    />
                  </div>
                )}
              />
            </div>
          </div>

          {(isUploading || isProcessing) && <VideoUploadProgress progress={progress} />}

          <button
            type="button"
            onClick={submit}
            disabled={
              (title === '' && description === '' && visualMedia.length === 0) ||
              isUploading ||
              isProcessing ||
              isAnalyzing ||
              isBlocked ||
              isSubmitting
            }
            className="flex h-8 w-full items-center justify-center rounded-full bg-primary text-[12px] text-[#F0F0F0] transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-70">
            {isUploading || isProcessing || isAnalyzing ? tCommon('processing') : tCommon('post')}
          </button>
        </div>
      </div>
    </div>
  );
}
