'use client';

import React, { forwardRef, useCallback, useRef, useState } from 'react';
import { ArrowUp, Mic, MoreVertical, Paperclip, Pause, Play } from 'lucide-react';
import { cn } from '@/lib/cn';
import { AmanahAvatar } from '../AmanahPrimitives';
import { AmanahButton } from '../amanah-buttons';

export type AmanahConversationItemVariant = 'modal' | 'page' | 'sidebar';

export interface AmanahConversationItemProps extends React.HTMLAttributes<HTMLElement> {
  variant?: AmanahConversationItemVariant;
  name: string;
  preview: React.ReactNode;
  avatar?: string | null;
  time?: React.ReactNode;
  unread?: boolean;
  selected?: boolean;
  actionLabel?: React.ReactNode;
  onAction?: () => void;
  onMenuClick?: () => void;
  menu?: React.ReactNode;
}

/** One conversation preview for the drawer, full list page, or chat sidebar. */
export function AmanahConversationItem({
  variant = 'modal',
  name,
  preview,
  avatar,
  time,
  unread = false,
  selected = false,
  actionLabel,
  onAction,
  onMenuClick,
  menu,
  className,
  ...props
}: AmanahConversationItemProps) {
  const compact = variant === 'modal';
  const sidebar = variant === 'sidebar';

  return (
    <article
      {...props}
      className={cn(
        'relative flex w-full gap-4 border-b border-[var(--amanah-gray-3)] text-start text-[var(--amanah-text)]',
        'transition-colors hover:bg-[var(--amanah-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--amanah-primary)]',
        (unread || selected) && 'bg-[color-mix(in_srgb,var(--amanah-primary)_18%,var(--amanah-surface))]',
        compact ? 'min-h-[130px] px-8 py-8' : sidebar ? 'min-h-[145px] px-8 py-8' : 'min-h-[145px] px-10 py-8',
        className,
      )}>
      {unread && (
        <span
          aria-label="Unread"
          className="absolute start-3 top-1/2 h-2.5 w-2.5 -translate-y-1/2 rounded-full bg-[var(--amanah-primary)]"
        />
      )}
      <AmanahAvatar
        src={avatar}
        name={name}
        className="h-16 w-16 border-2 border-[var(--amanah-primary)] text-xl [&>span]:bg-white [&>span]:text-[var(--amanah-primary)]"
      />
      <span className="min-w-0 flex-1 pe-16">
        <strong className={cn('block truncate font-semibold', compact ? 'text-base leading-6' : 'text-lg leading-7')}>
          {name}
        </strong>
        <span
          className={cn(
            'mt-1 block text-[var(--amanah-text-muted)]',
            compact ? 'line-clamp-3 text-base leading-6' : 'truncate text-lg leading-7',
          )}>
          {preview}
        </span>
        {actionLabel && onAction && (
          <AmanahButton
            onClick={onAction}
            size="small"
            className="mt-4 rounded-[var(--amanah-radius-pill)] text-[#132032]">
            {actionLabel}
          </AmanahButton>
        )}
      </span>
      <span className="absolute end-6 top-8 flex flex-col items-end gap-2">
        {time && <span className="text-sm text-[var(--amanah-text-muted)]">{time}</span>}
        {menu ??
          (onMenuClick && (
            <button
              type="button"
              onClick={onMenuClick}
              aria-label="Conversation options"
              className="inline-flex h-7 w-7 items-center justify-center rounded-full hover:bg-[var(--amanah-hover)]">
              <MoreVertical className="h-5 w-5" />
            </button>
          ))}
      </span>
    </article>
  );
}

export interface AmanahMessageBubbleProps extends React.HTMLAttributes<HTMLDivElement> {
  direction?: 'incoming' | 'outgoing';
  children?: React.ReactNode;
  time?: React.ReactNode;
  audioSrc?: string;
  audioDuration?: React.ReactNode;
}

const waveformHeights = [
  ['wave-1', 'h-2'],
  ['wave-2', 'h-3'],
  ['wave-3', 'h-4'],
  ['wave-4', 'h-2.5'],
  ['wave-5', 'h-5'],
  ['wave-6', 'h-3.5'],
  ['wave-7', 'h-6'],
  ['wave-8', 'h-4'],
  ['wave-9', 'h-2'],
  ['wave-10', 'h-5'],
  ['wave-11', 'h-3'],
  ['wave-12', 'h-[18px]'],
] as const;

/** Text or voice message bubble matching the incoming/outgoing Figma states. */
export function AmanahMessageBubble({
  direction = 'incoming',
  children,
  time,
  audioSrc,
  audioDuration,
  className,
  ...props
}: AmanahMessageBubbleProps) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const outgoing = direction === 'outgoing';

  const toggleAudio = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) audio.play().catch(() => undefined);
    else audio.pause();
  }, []);

  const handlePlay = useCallback(() => setPlaying(true), []);
  const handlePause = useCallback(() => setPlaying(false), []);

  return (
    <div {...props} className={cn('flex w-full flex-col', outgoing ? 'items-end' : 'items-start', className)}>
      <div
        className={cn(
          'max-w-[70%] rounded-[var(--amanah-radius-pill)] px-8 py-5 text-base leading-6 text-white',
          outgoing
            ? 'bg-[var(--amanah-surface-muted)]'
            : 'bg-[color-mix(in_srgb,var(--amanah-primary)_14%,var(--amanah-bg))]',
          audioSrc && 'flex min-w-[360px] items-center gap-3 py-4',
        )}>
        {audioSrc ? (
          <>
            {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
            <audio ref={audioRef} src={audioSrc} onPlay={handlePlay} onPause={handlePause} onEnded={handlePause} />
            <button
              type="button"
              onClick={toggleAudio}
              aria-label={playing ? 'Pause voice message' : 'Play voice message'}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--amanah-primary)] text-white">
              {playing ? <Pause className="h-5 w-5 fill-current" /> : <Play className="ms-0.5 h-5 w-5 fill-current" />}
            </button>
            <span aria-hidden className="flex h-7 flex-1 items-center gap-0.5 text-[var(--amanah-primary)]">
              {waveformHeights.map(([key, height]) => (
                <span key={key} className={cn('w-0.5 rounded-full bg-current', height)} />
              ))}
            </span>
            {audioDuration && <span className="text-sm text-[var(--amanah-primary)]">{audioDuration}</span>}
          </>
        ) : (
          children
        )}
      </div>
      {time && <span className="mt-2 px-3 text-sm text-[var(--amanah-text-muted)]">{time}</span>}
    </div>
  );
}

export interface AmanahMessageComposerProps extends Omit<React.FormHTMLAttributes<HTMLFormElement>, 'onSubmit'> {
  value: string;
  onValueChange: (value: string) => void;
  onSend: (value: string) => void;
  onAttach?: () => void;
  onRecord?: () => void;
  placeholder?: string;
  disabled?: boolean;
}

/** Controlled message composer; data submission stays with the consuming feature. */
export const AmanahMessageComposer = forwardRef<HTMLTextAreaElement, AmanahMessageComposerProps>(
  (
    {
      value,
      onValueChange,
      onSend,
      onAttach,
      onRecord,
      placeholder = 'Type your message here ...',
      disabled,
      className,
      ...props
    },
    ref,
  ) => {
    const handleChange = useCallback(
      (event: React.ChangeEvent<HTMLTextAreaElement>) => onValueChange(event.target.value),
      [onValueChange],
    );
    const handleSubmit = useCallback(
      (event: React.FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        const trimmed = value.trim();
        if (trimmed && !disabled) onSend(trimmed);
      },
      [disabled, onSend, value],
    );
    const handleKeyDown = useCallback(
      (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
        if (event.key === 'Enter' && !event.shiftKey) {
          event.preventDefault();
          const trimmed = value.trim();
          if (trimmed && !disabled) onSend(trimmed);
        }
      },
      [disabled, onSend, value],
    );

    return (
      <form
        {...props}
        onSubmit={handleSubmit}
        className={cn(
          'flex min-h-[64px] w-full items-center gap-3 rounded-[var(--amanah-radius-pill)] bg-[var(--amanah-surface)] px-3 py-2',
          className,
        )}>
        {onAttach && (
          <button
            type="button"
            onClick={onAttach}
            aria-label="Attach file"
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white text-black">
            <Paperclip className="h-5 w-5" />
          </button>
        )}
        <textarea
          ref={ref}
          value={value}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          rows={1}
          disabled={disabled}
          className="max-h-32 min-h-6 flex-1 resize-none bg-transparent text-base text-[var(--amanah-text)] outline-none placeholder:text-[var(--amanah-text-muted)]"
        />
        {onRecord && (
          <button
            type="button"
            onClick={onRecord}
            aria-label="Record voice message"
            className="p-2 text-[var(--amanah-text)]">
            <Mic className="h-5 w-5" />
          </button>
        )}
        <button
          type="submit"
          disabled={disabled || !value.trim()}
          aria-label="Send message"
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white text-[var(--amanah-primary)] disabled:opacity-50">
          <ArrowUp className="h-6 w-6" />
        </button>
      </form>
    );
  },
);
AmanahMessageComposer.displayName = 'AmanahMessageComposer';

export interface AmanahConversationHeaderProps extends React.HTMLAttributes<HTMLElement> {
  name: string;
  avatar?: string | null;
  onMenuClick?: () => void;
  menu?: React.ReactNode;
}

export function AmanahConversationHeader({
  name,
  avatar,
  onMenuClick,
  menu,
  className,
  ...props
}: AmanahConversationHeaderProps) {
  return (
    <header
      {...props}
      className={cn(
        'flex min-h-[112px] items-center gap-4 border-b border-[var(--amanah-border)] px-8 py-5 text-[var(--amanah-text)]',
        className,
      )}>
      <AmanahAvatar src={avatar} name={name} className="h-16 w-16 border-2 border-[var(--amanah-primary)]" />
      <strong className="text-lg font-semibold">{name}</strong>
      <span className="ms-auto">
        {menu ??
          (onMenuClick && (
            <button
              type="button"
              onClick={onMenuClick}
              aria-label="Conversation options"
              className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--amanah-surface)] shadow-[var(--amanah-shadow-menu)]">
              <MoreVertical className="h-7 w-7" />
            </button>
          ))}
      </span>
    </header>
  );
}
