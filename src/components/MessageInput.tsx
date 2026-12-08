'use client';

import React, { useState, useCallback, useEffect, useRef } from 'react';
import { useMessaging } from '@/contexts/MessagingContext';
import { Plus, Image as ImageIcon, Smile, Send, ThumbsUp, X, Sparkles, HeartHandshake, Loader2 } from 'lucide-react';
import { cn } from '@/lib/cn';
import { useTranslations } from 'next-intl';
import { useFeatureFlag } from '@/hooks/useFeatureFlags';
import { FeatureFlagKey } from '@/lib/featureFlagKeys';
import { isAllowedChatVideoType } from '@/lib/messaging/mediaUrl';
import {
  MAX_CHAT_IMAGE_BYTES,
  MAX_CHAT_VIDEO_BYTES,
  compressChatImage,
  compressChatVideo,
  validateChatVideo,
} from '@/lib/messaging/compressChatMedia';

const MEDIA_ACCEPT = 'image/*,video/mp4,video/webm,video/quicktime';

const EMOJI_CATEGORIES = [
  {
    titleKey: 'emojiIslamic' as const,
    emojis: ['🤲', '🕌', '🕋', '🌙', '⭐', '📿', '🕊️', '📖', '🌿', '🤍', '🌸', '✨'],
  },
  {
    titleKey: 'emojiSmileys' as const,
    emojis: ['😀', '😃', '😄', '😁', '😆', '😅', '😂', '🤣', '😊', '😇', '🥹', '😍', '🥰', '😘', '😋', '😜', '🤪', '😎', '🥳', '🤩', '🤗', '😴'],
  },
  {
    titleKey: 'emojiGestures' as const,
    emojis: ['👍', '👎', '👏', '🙌', '🤝', '✌️', '🤞', '🫶', '❤️', '💙', '💚', '🤍', '💯', '🌟', '🔥', '🎉', '☕'],
  },
];

const QUICK_GREETINGS = [
  'Assalamu Alaikum wa Rahmatullahi wa Barakatuh 🤲',
  'Wa Alaikum Assalam wa Rahmatullahi wa Barakatuh 🤝',
  'JazakAllahu Khairan ✨',
  'BarakAllahu Feek 🌟',
  'Ramadan Mubarak 🌙',
  'Eid Mubarak 🕋',
];

export function MessageInput() {
  const t = useTranslations('messages');
  const tCommon = useTranslations('common');
  const messagingEnabled = useFeatureFlag(FeatureFlagKey.PRIVATE_MESSAGES_ENABLED);
  const [content, setContent] = useState('');
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isPreparing, setIsPreparing] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [showAttachMenu, setShowAttachMenu] = useState(false);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [isTyping, setIsTyping] = useState(false);

  const {
    currentConversationId,
    sendMessage,
    uploadMessageImage,
    isSendingMessage,
    startTyping,
    stopTyping,
  } = useMessaging();

  const typingTimeoutRef = useRef<NodeJS.Timeout>();
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const attachMenuRef = useRef<HTMLDivElement>(null);
  const emojiPickerRef = useRef<HTMLDivElement>(null);
  const uploadAbortRef = useRef<AbortController | null>(null);

  // Close menus when clicking outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      const target = event.target as Node;
      if (attachMenuRef.current && !attachMenuRef.current.contains(target)) {
        setShowAttachMenu(false);
      }
      if (emojiPickerRef.current && !emojiPickerRef.current.contains(target)) {
        setShowEmojiPicker(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Revoke object URL on unmount or change
  useEffect(() => {
    return () => {
      if (imagePreview) URL.revokeObjectURL(imagePreview);
    };
  }, [imagePreview]);

  const handleChange = useCallback(
    (e: React.ChangeEvent<HTMLTextAreaElement>) => {
      setContent(e.target.value);

      if (!isTyping && currentConversationId) {
        setIsTyping(true);
        startTyping(currentConversationId);
      }

      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current);
      }

      typingTimeoutRef.current = setTimeout(() => {
        if (currentConversationId) {
          stopTyping(currentConversationId);
        }
        setIsTyping(false);
      }, 2000);
    },
    [isTyping, currentConversationId, startTyping, stopTyping],
  );

  const removeImage = useCallback(() => {
    if (imagePreview) URL.revokeObjectURL(imagePreview);
    setImageFile(null);
    setImagePreview(null);
    setUploadError(null);
    setUploadProgress(0);
  }, [imagePreview]);

  const handleFileSelected = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;

      const isImage = file.type.startsWith('image/');
      const isVideo = isAllowedChatVideoType(file.type);
      if (!isImage && !isVideo) {
        setUploadError(t('pleaseSelectImageOrVideo'));
        return;
      }
      const maxBytes = isVideo ? MAX_CHAT_VIDEO_BYTES : MAX_CHAT_IMAGE_BYTES;
      if (file.size > maxBytes) {
        setUploadError(isVideo ? t('videoTooLarge') : t('imageTooLarge'));
        return;
      }

      setUploadError(null);
      setIsPreparing(true);
      setShowAttachMenu(false);

      try {
        let prepared = file;
        if (isVideo) {
          const validation = await validateChatVideo(file);
          if (validation === 'tooLong') {
            setUploadError(t('videoTooLong'));
            return;
          }
          if (validation === 'tooLarge') {
            setUploadError(t('videoTooLarge'));
            return;
          }
          if (validation === 'badType') {
            setUploadError(t('pleaseSelectImageOrVideo'));
            return;
          }
          prepared = await compressChatVideo(file);
        } else {
          prepared = await compressChatImage(file);
          if (prepared.size > MAX_CHAT_IMAGE_BYTES) {
            setUploadError(t('imageTooLarge'));
            return;
          }
        }

        if (imagePreview) URL.revokeObjectURL(imagePreview);
        setImageFile(prepared);
        setImagePreview(URL.createObjectURL(prepared));
        textareaRef.current?.focus();
      } catch (err) {
        if (err instanceof Error && err.message === 'VIDEO_TOO_LONG') {
          setUploadError(t('videoTooLong'));
        } else {
          setUploadError(t('failedToPrepareMedia'));
        }
      } finally {
        setIsPreparing(false);
      }
    },
    [imagePreview, t],
  );

  const insertEmoji = useCallback((emoji: string) => {
    const el = textareaRef.current;
    setContent((prev) => {
      if (!el) return prev + emoji;
      const start = el.selectionStart ?? prev.length;
      const end = el.selectionEnd ?? prev.length;
      const next = prev.slice(0, start) + emoji + prev.slice(end);
      requestAnimationFrame(() => {
        el.focus();
        el.selectionStart = el.selectionEnd = start + emoji.length;
      });
      return next;
    });
    setShowEmojiPicker(false);
  }, []);

  const handleQuickGreetingSelect = useCallback((greeting: string) => {
    setContent((prev) => (prev.trim() ? `${prev} ${greeting}` : greeting));
    setShowAttachMenu(false);
    textareaRef.current?.focus();
  }, []);

  const handleSend = useCallback(async () => {
    if (!currentConversationId) return;
    if (isSendingMessage || isUploading || isPreparing) return;
    const trimmed = content.trim();
    if (!trimmed && !imageFile) return;

    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }
    if (isTyping && currentConversationId) {
      stopTyping(currentConversationId);
      setIsTyping(false);
    }

    const abort = new AbortController();
    uploadAbortRef.current = abort;

    try {
      let uploadedFileName: string | undefined;
      if (imageFile && uploadMessageImage) {
        setIsUploading(true);
        setUploadProgress(0);
        uploadedFileName = await uploadMessageImage(imageFile, {
          signal: abort.signal,
          onProgress: setUploadProgress,
        });
      }
      await sendMessage(trimmed, uploadedFileName);
      setContent('');
      removeImage();
      if (textareaRef.current) textareaRef.current.style.height = 'auto';
      setShowAttachMenu(false);
      setShowEmojiPicker(false);
    } catch (error) {
      console.error('Failed to send message:', error);
      const message = error instanceof Error ? error.message : t('failedToSend');
      if (message !== 'Upload cancelled') {
        setUploadError(message || t('failedToSend'));
      }
    } finally {
      setIsUploading(false);
      setUploadProgress(0);
      uploadAbortRef.current = null;
    }
  }, [
    content,
    imageFile,
    currentConversationId,
    isSendingMessage,
    isUploading,
    isPreparing,
    isTyping,
    stopTyping,
    sendMessage,
    uploadMessageImage,
    removeImage,
    t,
  ]);

  const handleCancelUpload = useCallback(() => {
    uploadAbortRef.current?.abort();
  }, []);

  const handleLike = useCallback(async () => {
    if (!currentConversationId) return;
    try {
      await sendMessage('👍');
    } catch (error) {
      console.error('Failed to send message:', error);
    }
  }, [currentConversationId, sendMessage]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        handleSend();
      }
    },
    [handleSend],
  );

  useEffect(() => {
    return () => {
      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current);
      }
      uploadAbortRef.current?.abort();
    };
  }, []);

  if (!currentConversationId) {
    return null;
  }

  const hasContent = content.trim().length > 0 || !!imageFile;
  const isBusy = isSendingMessage || isUploading || isPreparing;
  const isVideoAttachment = Boolean(imageFile && isAllowedChatVideoType(imageFile.type));

  if (!messagingEnabled) {
    return (
      <div className="w-full flex-shrink-0 border-t border-border bg-white px-4 py-3 text-center text-sm text-muted-foreground dark:bg-card">
        {t('messagingTurnedOff')}
      </div>
    );
  }

  return (
    <div className="relative w-full flex-shrink-0 border-t border-border bg-white px-2.5 py-2 dark:bg-card">
      {/* Hidden File Input for Image / Video Selection */}
      <input
        ref={fileInputRef}
        type="file"
        accept={MEDIA_ACCEPT}
        aria-label={t('uploadPhotoOrVideoAria')}
        className="hidden"
        onChange={handleFileSelected}
      />

      {/* Attachment Popover Menu */}
      {showAttachMenu && (
        <div
          ref={attachMenuRef}
          className="absolute bottom-full left-2 mb-2 z-50 w-72 rounded-2xl border border-border bg-white p-2 shadow-xl dark:bg-slate-900 animate-in fade-in zoom-in-95 duration-150">
          <div className="space-y-1">
            <button
              type="button"
              onClick={() => {
                setShowAttachMenu(false);
                fileInputRef.current?.click();
              }}
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm font-medium text-foreground transition-colors hover:bg-muted">
              <ImageIcon className="h-4 w-4 text-blue-500" />
              <span>{t('uploadPhotoOrVideo')}</span>
            </button>
          </div>

          <div className="mt-2 border-t border-border/60 pt-2">
            <div className="px-3 py-1 text-xs font-semibold text-muted-foreground flex items-center gap-1.5">
              <HeartHandshake className="h-3.5 w-3.5 text-emerald-500" />
              <span>{t('quickGreetings')}</span>
            </div>
            <div className="mt-1 space-y-0.5 max-h-40 overflow-y-auto">
              {QUICK_GREETINGS.map((greeting) => (
                <button
                  key={greeting}
                  type="button"
                  onClick={() => handleQuickGreetingSelect(greeting)}
                  className="w-full truncate rounded-lg px-3 py-1.5 text-left text-xs text-foreground transition-colors hover:bg-muted">
                  {greeting}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Emoji Picker Popover */}
      {showEmojiPicker && (
        <div
          ref={emojiPickerRef}
          className="absolute bottom-full right-2 mb-2 z-50 w-72 max-w-[calc(100vw-2rem)] rounded-2xl border border-border bg-white p-3 shadow-xl dark:bg-slate-900 animate-in fade-in zoom-in-95 duration-150">
          <div className="flex items-center justify-between border-b border-border/60 pb-2 mb-2">
            <span className="text-xs font-semibold text-foreground flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 text-amber-500" />
              <span>{t('selectEmoji')}</span>
            </span>
            <button
              type="button"
              onClick={() => setShowEmojiPicker(false)}
              className="rounded-full p-1 text-muted-foreground hover:bg-muted transition-colors">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="max-h-56 space-y-3 overflow-y-auto pr-1">
            {EMOJI_CATEGORIES.map((cat) => (
              <div key={cat.titleKey}>
                <div className="mb-1 text-[11px] font-semibold text-muted-foreground">{t(cat.titleKey)}</div>
                <div className="grid grid-cols-7 gap-1">
                  {cat.emojis.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => insertEmoji(emoji)}
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-lg hover:bg-muted active:scale-95 transition-all">
                      {emoji}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Selected media thumbnail preview */}
      {(imagePreview || isPreparing) && (
        <div className="mb-2 flex items-center gap-2">
          <div className="relative inline-block overflow-hidden rounded-xl border border-border bg-muted/30">
            {isPreparing ? (
              <div className="flex h-16 w-16 items-center justify-center">
                <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
              </div>
            ) : isVideoAttachment ? (
              <video src={imagePreview!} muted playsInline className="h-16 w-16 object-cover" />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={imagePreview!} alt={t('selectedAttachment')} className="h-16 w-16 object-cover" />
            )}
            {!isPreparing && (
              <button
                type="button"
                onClick={removeImage}
                title={t('removeImage')}
                className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-black/70 text-white transition-opacity hover:bg-black">
                <X className="h-3 w-3" />
              </button>
            )}
          </div>
          <div className="flex min-w-0 flex-col gap-0.5">
            <span className="text-xs text-muted-foreground">
              {isPreparing
                ? t('preparingMedia')
                : isVideoAttachment
                  ? t('videoReady')
                  : t('imageReady')}
            </span>
            {isUploading && (
              <div className="flex items-center gap-2">
                <div className="h-1.5 w-28 overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-blue-500 transition-all"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
                <span className="text-[11px] text-muted-foreground">{uploadProgress}%</span>
                <button
                  type="button"
                  onClick={handleCancelUpload}
                  className="text-[11px] font-medium text-red-500 hover:underline">
                  {t('cancelUpload')}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {uploadError && <p className="mb-2 text-xs text-red-500">{uploadError}</p>}

      {/* Main Composer Controls Bar */}
      <div className="flex w-full min-w-0 items-center gap-1">
        <button
          type="button"
          title={t('attach')}
          disabled={isBusy}
          onClick={() => {
            setShowAttachMenu((prev) => !prev);
            setShowEmojiPicker(false);
          }}
          className={cn(
            'flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-blue-500 transition-colors hover:bg-gray-100 disabled:opacity-50 dark:hover:bg-gray-800',
            showAttachMenu && 'bg-blue-50 text-blue-600 dark:bg-blue-900/30',
          )}>
          <Plus className="h-4 w-4" />
        </button>

        <button
          type="button"
          title={tCommon('photo')}
          disabled={isBusy}
          onClick={() => {
            setShowAttachMenu(false);
            setShowEmojiPicker(false);
            fileInputRef.current?.click();
          }}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-blue-500 transition-colors hover:bg-gray-100 disabled:opacity-50 dark:hover:bg-gray-800">
          <ImageIcon className="h-4 w-4" />
        </button>

        <div className="flex min-w-0 flex-1 items-center gap-1 rounded-2xl bg-gray-100 px-3 py-1 dark:bg-gray-800 min-h-[36px]">
          <textarea
            ref={textareaRef}
            value={content}
            onChange={handleChange}
            onKeyDown={handleKeyDown}
            onInput={(e) => {
              const el = e.currentTarget;
              el.style.height = 'auto';
              el.style.height = `${Math.min(el.scrollHeight, 128)}px`;
            }}
            placeholder={t('placeholderAa')}
            rows={1}
            disabled={isBusy}
            className="max-h-32 min-w-0 flex-1 resize-none bg-transparent py-1 text-sm text-gray-900 placeholder:text-gray-500 focus:outline-none disabled:opacity-50 dark:text-gray-100 dark:placeholder:text-gray-400"
          />
          <button
            type="button"
            title={t('selectEmoji')}
            onClick={() => {
              setShowEmojiPicker((prev) => !prev);
              setShowAttachMenu(false);
            }}
            className={cn(
              'flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-blue-500 transition-opacity hover:opacity-70',
              showEmojiPicker && 'text-blue-600',
            )}>
            <Smile className="h-4 w-4" />
          </button>
        </div>

        <button
          type="button"
          disabled={isBusy}
          onClick={hasContent ? handleSend : handleLike}
          title={hasContent ? tCommon('send') : tCommon('like')}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-blue-500 transition-colors hover:bg-gray-100 disabled:opacity-50 dark:hover:bg-gray-800">
          {isUploading || isPreparing ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : hasContent ? (
            <Send className="h-4 w-4" />
          ) : (
            <ThumbsUp className="h-4 w-4 fill-blue-500" />
          )}
        </button>
      </div>
    </div>
  );
}
