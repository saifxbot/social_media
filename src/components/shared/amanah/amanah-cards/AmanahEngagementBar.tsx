'use client';

import React, { type MouseEvent } from 'react';
import { Heart, MessageCircle, Repeat2, Share2 } from 'lucide-react';
import { cn } from '@/lib/cn';

/**
 * Figma: `Frame 1261155012` — the like / comment / repost row.
 *
 * Count sits before the icon with a 4px gap; items are 16px apart.
 * Liked hearts fill red; unliked hearts stay an outline so the toggle is visible.
 */
export interface AmanahEngagementAction {
  count?: number;
  onClick?: () => void;
  disabled?: boolean;
  label?: string;
}

export interface AmanahEngagementBarProps extends React.HTMLAttributes<HTMLDivElement> {
  like?: AmanahEngagementAction;
  comment?: AmanahEngagementAction;
  repost?: AmanahEngagementAction;
  share?: AmanahEngagementAction;
  liked?: boolean;
}

function Item({
  action,
  icon,
  defaultLabel,
  pressed,
  activeClassName,
}: {
  action?: AmanahEngagementAction;
  icon: React.ReactNode;
  defaultLabel: string;
  pressed?: boolean;
  activeClassName?: string;
}) {
  if (!action) return null;
  const interactive = Boolean(action.onClick);
  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.stopPropagation();
    action.onClick?.();
  };

  const className = cn(
    'inline-flex min-h-8 items-center gap-1 rounded-full px-1 text-xs leading-4',
    pressed ? activeClassName : 'text-[var(--amanah-text)]',
    interactive && 'transition-colors hover:opacity-80 disabled:cursor-not-allowed disabled:opacity-40',
  );

  if (!interactive) {
    return (
      <span className={className} aria-label={action.label ?? defaultLabel}>
        {typeof action.count === 'number' && <span className="tabular-nums">{action.count}</span>}
        <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center [&>svg]:h-full [&>svg]:w-full">
          {icon}
        </span>
      </span>
    );
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={action.disabled}
      aria-pressed={pressed}
      aria-label={action.label ?? defaultLabel}
      className={className}>
      {typeof action.count === 'number' && <span className="tabular-nums">{action.count}</span>}
      <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center [&>svg]:h-full [&>svg]:w-full">
        {icon}
      </span>
    </button>
  );
}

export function AmanahEngagementBar({
  like,
  comment,
  repost,
  share,
  liked = false,
  className,
  ...props
}: AmanahEngagementBarProps) {
  return (
    <div {...props} className={cn('flex items-center gap-4', className)}>
      <Item
        action={like}
        defaultLabel="Like"
        pressed={liked}
        activeClassName="font-semibold text-[var(--amanah-accent-red)]"
        icon={<Heart className={cn(liked && 'fill-current')} />}
      />
      <Item action={comment} defaultLabel="Comment" icon={<MessageCircle />} />
      <Item action={repost} defaultLabel="Repost" icon={<Repeat2 />} />
      <Item action={share} defaultLabel="Share" icon={<Share2 />} />
    </div>
  );
}
