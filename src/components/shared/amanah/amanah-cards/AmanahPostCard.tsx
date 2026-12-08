import React from 'react';
import { Heart, MessageCircle, Repeat2, Share2 } from 'lucide-react';
import { cn } from '@/lib/cn';
import { AmanahAvatar, AmanahIcon, AmanahSkeleton, AmanahTypography } from '../AmanahPrimitives';
import { AmanahCard } from './AmanahCard';

export interface AmanahPostAction {
  count?: number;
  selected?: boolean;
  disabled?: boolean;
  onClick?: () => void;
  label?: string;
}

export interface AmanahPostCardProps extends Omit<React.HTMLAttributes<HTMLDivElement>, 'content'> {
  authorName: string;
  authorAvatar?: string | null;
  timestamp: string;
  header?: React.ReactNode;
  headerAction?: React.ReactNode;
  content?: React.ReactNode;
  quotedPost?: React.ReactNode;
  media?: React.ReactNode;
  like?: AmanahPostAction;
  comment?: AmanahPostAction;
  repost?: AmanahPostAction;
  /** Replaces the default repost button (e.g. a repost/quote menu). Stays presentational. */
  repostSlot?: React.ReactNode;
  share?: AmanahPostAction;
  footer?: React.ReactNode;
  loading?: boolean;
}

function PostAction({
  icon,
  action,
  defaultLabel,
}: {
  icon: React.ReactNode;
  action?: AmanahPostAction;
  defaultLabel: string;
}) {
  if (!action) return null;
  return (
    <button
      type="button"
      onClick={action.onClick}
      disabled={action.disabled}
      aria-pressed={action.selected}
      aria-label={action.label ?? defaultLabel}
      className={cn(
        'inline-flex min-h-8 items-center gap-1.5 rounded-full px-2 text-[var(--amanah-text)] transition-colors hover:bg-[var(--amanah-hover)] disabled:cursor-not-allowed disabled:opacity-40',
        action.selected && 'text-[var(--amanah-accent-pink)]',
      )}>
      <AmanahIcon size={20}>{icon}</AmanahIcon>
      {typeof action.count === 'number' && (
        <span className="text-[11px] font-medium leading-4 tabular-nums">{action.count}</span>
      )}
    </button>
  );
}

export function AmanahPostCard({
  authorName,
  authorAvatar,
  timestamp,
  header,
  headerAction,
  content,
  quotedPost,
  media,
  like,
  comment,
  repost,
  repostSlot,
  share,
  footer,
  loading = false,
  className,
  ...props
}: AmanahPostCardProps) {
  if (loading) {
    return (
      <AmanahCard {...props} role="status" aria-label="Loading post" className={cn('space-y-4 p-6', className)}>
        <div className="flex items-center gap-3">
          <AmanahSkeleton className="h-10 w-10 rounded-full" />
          <div className="flex-1 space-y-2">
            <AmanahSkeleton className="h-3 w-28" />
            <AmanahSkeleton className="h-3 w-20" />
          </div>
        </div>
        <AmanahSkeleton className="aspect-[3.5/1] w-full rounded-2xl" />
        <AmanahSkeleton className="h-4 w-4/5" />
      </AmanahCard>
    );
  }
  return (
    <AmanahCard {...props} variant="glass" className={cn('p-6', className)}>
      <article className="flex flex-col gap-4">
        <header className="flex items-center gap-3">
          {header ? (
            <div className="min-w-0 flex-1">{header}</div>
          ) : (
            <>
              <AmanahAvatar name={authorName} src={authorAvatar} />
              <div className="min-w-0 flex-1">
                <AmanahTypography variant="label" className="truncate">
                  {authorName}
                </AmanahTypography>
                <AmanahTypography variant="metadata" muted>
                  {timestamp}
                </AmanahTypography>
              </div>
            </>
          )}
          {headerAction && <div className="flex shrink-0 items-center gap-2">{headerAction}</div>}
        </header>
        {content && <div className="text-base font-medium leading-6 text-[var(--amanah-text)]">{content}</div>}
        {quotedPost}
        {media && <div className="overflow-hidden rounded-2xl">{media}</div>}
        {(like || comment || repost || repostSlot || share) && (
          <div className="flex items-center gap-1 border-t border-[var(--amanah-border)] pt-3">
            <PostAction
              action={like}
              defaultLabel="Like"
              icon={<Heart className={cn(like?.selected && 'fill-current')} />}
            />
            <PostAction action={comment} defaultLabel="Comment" icon={<MessageCircle />} />
            {repostSlot ?? <PostAction action={repost} defaultLabel="Repost" icon={<Repeat2 />} />}
            <PostAction action={share} defaultLabel="Share" icon={<Share2 />} />
          </div>
        )}
        {footer}
      </article>
    </AmanahCard>
  );
}
