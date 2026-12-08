import React from 'react';
import Link from 'next/link';
import { cn } from '@/lib/cn';
import { AmanahAvatar } from '../AmanahPrimitives';

/**
 * Figma: the comment row inside the video detail overlay (Discover).
 *
 * [approx] — this screen is NOT in the cached file metadata, so unlike the
 * channel cards its measurements are read off an exported screenshot rather
 * than the file. Structure and ordering are faithful; exact spacing and type
 * sizes still need confirming against the file.
 *
 *   avatar (initials) + author name on its own line(s)
 *   comment body underneath, in the primary text colour
 */
export interface AmanahCommentRowProps extends React.HTMLAttributes<HTMLElement> {
  authorName: string;
  authorAvatar?: string | null;
  authorHref?: string;
  subtitle?: React.ReactNode;
  meta?: React.ReactNode;
  actions?: React.ReactNode;
  highlighted?: boolean;
  children: React.ReactNode;
}

export function AmanahCommentRow({
  authorName,
  authorAvatar,
  authorHref,
  subtitle,
  meta,
  actions,
  highlighted = false,
  children,
  className,
  ...props
}: AmanahCommentRowProps) {
  return (
    <article
      {...props}
      className={cn(
        'group flex flex-col gap-1 rounded-xl p-1.5 transition-colors hover:bg-muted/30',
        highlighted && 'bg-[var(--amanah-primary-soft)] ring-2 ring-[var(--amanah-primary)]',
        className,
      )}>
      <header className="flex min-w-0 items-center justify-between gap-2">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <AmanahAvatar
            name={authorName}
            src={authorAvatar}
            alt=""
            size="small"
            className="h-7 w-7 shrink-0 overflow-hidden bg-[var(--amanah-surface-raised)]"
          />
          <div className="flex min-w-0 flex-1 items-center gap-1.5">
            {authorHref ? (
              <Link
                href={authorHref}
                className="truncate text-xs font-semibold leading-tight text-[var(--amanah-text)] hover:text-[var(--amanah-primary)]">
                {authorName}
              </Link>
            ) : (
              <span className="truncate text-xs font-semibold leading-tight text-[var(--amanah-text)]">{authorName}</span>
            )}
            {subtitle && (
              <span className="truncate text-[11px] text-[var(--amanah-text-muted)]">
                {subtitle}
              </span>
            )}
          </div>
        </div>
        {meta && (
          <span className="shrink-0 whitespace-nowrap text-[11px] font-normal text-[var(--amanah-text-muted)]">
            {meta}
          </span>
        )}
      </header>
      <div className="break-words pl-9 text-xs leading-relaxed text-[var(--amanah-text)] [overflow-wrap:anywhere]">
        {children}
      </div>
      {actions && <div className="flex items-center gap-2 pl-9 pt-0.5 text-xs text-[var(--amanah-text-muted)]">{actions}</div>}
    </article>
  );
}
