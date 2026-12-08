'use client';

import React from 'react';
import { MoreHorizontal } from 'lucide-react';
import { cn } from '@/lib/cn';
import { AmanahAvatar } from '../AmanahPrimitives';
import { AmanahButton } from '../amanah-buttons';

export type AmanahNotificationItemVariant = 'modal' | 'page';

export interface AmanahNotificationItemProps extends Omit<React.HTMLAttributes<HTMLElement>, 'title'> {
  variant?: AmanahNotificationItemVariant;
  /** Name shown in bold at the start of a person notification. */
  actorName?: React.ReactNode;
  /** Notification text following actorName. */
  message?: React.ReactNode;
  /** Standalone bold heading, used by system notifications. */
  title?: React.ReactNode;
  description?: React.ReactNode;
  avatar?: string | null;
  avatarAlt?: string;
  /** Used for avatar initials when no image is supplied. */
  avatarName?: string;
  time?: React.ReactNode;
  unread?: boolean;
  acceptLabel?: React.ReactNode;
  declineLabel?: React.ReactNode;
  onAccept?: () => void;
  onDecline?: () => void;
  actionLabel?: React.ReactNode;
  onAction?: () => void;
  onMenuClick?: () => void;
  /** Replaces the default overflow button, for example with an open menu. */
  menu?: React.ReactNode;
}

/**
 * A single notification row shared by the notifications drawer and page.
 *
 * Reference screenshots:
 * - `Notification.png`: compact drawer (`variant="modal"`)
 * - `Notification Page.png`: wide page row (`variant="page"`)
 */
export function AmanahNotificationItem({
  variant = 'modal',
  actorName,
  message,
  title,
  description,
  avatar,
  avatarAlt,
  avatarName,
  time,
  unread = false,
  acceptLabel = 'Accept',
  declineLabel = 'Decline',
  onAccept,
  onDecline,
  actionLabel,
  onAction,
  onMenuClick,
  menu,
  className,
  ...props
}: AmanahNotificationItemProps) {
  const isModal = variant === 'modal';
  const hasAvatar = Boolean(avatar || avatarName);
  const hasRequestActions = Boolean(onAccept || onDecline);

  return (
    <article
      {...props}
      className={cn(
        'relative flex w-full border-b border-[var(--amanah-gray-3)] text-[var(--amanah-text)]',
        'transition-colors hover:bg-[var(--amanah-hover)]',
        unread && 'bg-[color-mix(in_srgb,var(--amanah-primary)_18%,var(--amanah-surface))]',
        isModal ? 'min-h-[160px] gap-4 px-8 py-8' : 'min-h-[150px] gap-6 px-10 py-8',
        className,
      )}>
      {unread && (
        <span
          aria-label="Unread"
          className={cn(
            'absolute top-1/2 h-2.5 w-2.5 -translate-y-1/2 rounded-full bg-[var(--amanah-primary)]',
            isModal ? 'start-3' : 'start-3',
          )}
        />
      )}

      {hasAvatar && (
        <AmanahAvatar
          src={avatar}
          alt={avatarAlt}
          name={avatarName || 'Notification'}
          className={cn(
            'h-16 w-16 border-2 border-[var(--amanah-primary)] text-xl',
            avatar && 'border-transparent',
            '[&>span]:bg-transparent [&>span]:text-[var(--amanah-primary)]',
          )}
        />
      )}

      <div className={cn('min-w-0 flex-1', !hasAvatar && (isModal ? 'ps-16' : 'ps-20'))}>
        <div className={cn('pe-16', isModal ? 'text-base leading-6' : 'text-lg leading-7')}>
          {title && <p className="font-semibold">{title}</p>}
          {(actorName || message) && (
            <p>
              {actorName && <strong className="font-semibold">{actorName}</strong>}
              {actorName && message && ' '}
              {message}
            </p>
          )}
        </div>

        {description && (
          <p
            className={cn(
              'mt-2 text-[var(--amanah-text-muted)]',
              isModal ? 'max-w-[28rem] text-base leading-6' : 'text-lg leading-7',
            )}>
            {description}
          </p>
        )}

        {hasRequestActions && (
          <div className="mt-4 flex flex-wrap items-center gap-3">
            {onAccept && (
              <AmanahButton onClick={onAccept} size="medium" className="rounded-[var(--amanah-radius-pill)] px-6">
                {acceptLabel}
              </AmanahButton>
            )}
            {onDecline && (
              <AmanahButton
                onClick={onDecline}
                variant="outline"
                size="medium"
                className="rounded-[var(--amanah-radius-pill)] border-[var(--amanah-gray-3)] bg-white px-6 text-[#424d5b] hover:bg-[var(--amanah-gray-6)]">
                {declineLabel}
              </AmanahButton>
            )}
          </div>
        )}

        {actionLabel && onAction && (
          <AmanahButton
            onClick={onAction}
            size="medium"
            className="mt-4 rounded-[var(--amanah-radius-pill)] px-6 text-[#132032]">
            {actionLabel}
          </AmanahButton>
        )}
      </div>

      <div className="absolute end-6 top-8 flex flex-col items-end gap-2">
        {time && <span className="text-sm leading-5 text-[var(--amanah-text-muted)]">{time}</span>}
        {menu ??
          (onMenuClick && (
            <button
              type="button"
              onClick={onMenuClick}
              aria-label="Notification options"
              className="inline-flex h-7 w-7 items-center justify-center rounded-full text-[var(--amanah-text)] hover:bg-[var(--amanah-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--amanah-primary)]">
              <MoreHorizontal className="h-5 w-5" />
            </button>
          ))}
      </div>
    </article>
  );
}
