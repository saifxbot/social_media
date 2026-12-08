import React from 'react';
import Link from 'next/link';
import { cn } from '@/lib/cn';
import { AmanahImage } from './AmanahImage';

/**
 * Figma: the "Suggested" people row (Discover, `206:7340` light / `239:16109` dark).
 *
 * LITERAL — taken from the cached design context, and identical in both boards:
 *
 *   row        flex, items-center, gap-75
 *   ├ left     flex, items-center, gap-18
 *   │  ├ avatar  44x44, rounded-40, p-12, bg Grays/Gray 5 (#E5E5EA)
 *   │  │         initials: Poppins Medium 16 / 16, Primary (#5FA0FA)
 *   │  └ name    Poppins Medium 12 / 16, Grays/Black — one <p> per word,
 *   │            i.e. the given and family name stack on two lines
 *   └ action   "Follow": Poppins Medium 14 / 16, Primary, underlined
 *
 * Note the avatar differs from AmanahAvatar: the design fills it with the gray-5
 * token and prints the initials in the brand colour, where AmanahAvatar uses the
 * muted text colour. That is why this renders its own avatar rather than reusing
 * the primitive.
 *
 * The 75px gap is the design's fixed 235px panel width minus its content. A
 * fluid `justify-between` is used instead so the row survives other widths;
 * pass `fixedGap` to reproduce the literal 75px.
 */
export interface AmanahFollowRowProps extends React.HTMLAttributes<HTMLDivElement> {
  name: string;
  avatar?: string | null;
  /** Overrides the initials derived from `name`. */
  initials?: string;
  actionLabel?: React.ReactNode;
  onAction?: () => void;
  /** Reproduce the design's literal 75px gap instead of spreading the row. */
  fixedGap?: boolean;
  disabled?: boolean;
  href?: string;
}

export function AmanahFollowRow({
  name,
  avatar,
  initials,
  actionLabel = 'Follow',
  onAction,
  fixedGap = false,
  disabled = false,
  href,
  className,
  ...props
}: AmanahFollowRowProps) {
  const parts = name.split(/\s+/).filter(Boolean);
  const derived =
    initials ??
    parts
      .slice(0, 2)
      .map((p) => p[0])
      .join('')
      .toUpperCase();

  return (
    <div
      {...props}
      className={cn('flex items-center', fixedGap ? 'gap-[75px]' : 'w-full justify-between gap-4', className)}>
      {/* 18px between the avatar and the name */}
      {href ? (
        <Link
          href={href}
          className="flex min-w-0 items-center gap-[18px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--amanah-primary)]">
          <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-[40px] bg-[var(--amanah-gray-5)]">
            {avatar ? (
              <AmanahImage src={avatar} alt={name} variant="avatar" className="h-full w-full object-cover" />
            ) : (
              <span className="text-base font-medium leading-4 text-[var(--amanah-primary)]">{derived || '?'}</span>
            )}
          </span>
          <span className="min-w-0 text-xs font-medium leading-4 text-[var(--amanah-text)]">
            {parts.length > 1 ? (
              <>
                <span className="block truncate">{parts[0]}</span>
                <span className="block truncate">{parts.slice(1).join(' ')}</span>
              </>
            ) : (
              <span className="block truncate">{name}</span>
            )}
          </span>
        </Link>
      ) : (
        <div className="flex min-w-0 items-center gap-[18px]">
          <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-[40px] bg-[var(--amanah-gray-5)]">
            {avatar ? (
              <AmanahImage src={avatar} alt={name} variant="avatar" className="h-full w-full object-cover" />
            ) : (
              <span className="text-base font-medium leading-4 text-[var(--amanah-primary)]">{derived || '?'}</span>
            )}
          </span>
          {/* The design stacks the name one word per line at 12/16. */}
          <span className="min-w-0 text-xs font-medium leading-4 text-[var(--amanah-text)]">
            {parts.length > 1 ? (
              <>
                <span className="block truncate">{parts[0]}</span>
                <span className="block truncate">{parts.slice(1).join(' ')}</span>
              </>
            ) : (
              <span className="block truncate">{name}</span>
            )}
          </span>
        </div>
      )}

      <button
        type="button"
        onClick={onAction}
        disabled={disabled}
        className={cn(
          'shrink-0 text-sm font-medium leading-4 text-[var(--amanah-primary)] underline decoration-solid',
          '[text-underline-position:from-font] focus-visible:outline-none focus-visible:ring-2',
          'focus-visible:ring-[var(--amanah-primary)] disabled:cursor-not-allowed disabled:opacity-50',
        )}>
        {actionLabel}
      </button>
    </div>
  );
}

/**
 * Figma: the panel header above the rows — `206:7336`.
 *   title  Poppins Medium 16 / 24, Grays/Black
 *   link   Poppins Medium 14 / 16, Primary, underlined
 *
 * Exported on its own for callers building a custom panel; most consumers want
 * AmanahSuggestedPanel below, which is the whole block in one component.
 */
// `title` is widened to ReactNode, so the string-typed HTML attribute is omitted.
export interface AmanahPanelHeaderProps extends Omit<React.HTMLAttributes<HTMLDivElement>, 'title'> {
  title: React.ReactNode;
  actionLabel?: React.ReactNode;
  onAction?: () => void;
}

export function AmanahPanelHeader({ title, actionLabel, onAction, className, ...props }: AmanahPanelHeaderProps) {
  return (
    <div {...props} className={cn('flex w-full items-center justify-between gap-4', className)}>
      <span className="text-base font-medium leading-6 text-[var(--amanah-text)]">{title}</span>
      {actionLabel && (
        <button
          type="button"
          onClick={onAction}
          className={cn(
            'shrink-0 text-sm font-medium leading-4 text-[var(--amanah-primary)] underline decoration-solid',
            '[text-underline-position:from-font] focus-visible:outline-none focus-visible:ring-2',
            'focus-visible:ring-[var(--amanah-primary)]',
          )}>
          {actionLabel}
        </button>
      )}
    </div>
  );
}

/**
 * Figma: the whole "Suggested" rail on Discover — panel `206:7335`, 235px wide.
 *
 * This is the single drop-in component: pass the people and it renders the
 * header, the rows and the surface. AmanahPanelHeader and AmanahFollowRow stay
 * exported for the rare case a caller needs to assemble something different.
 */
export interface AmanahSuggestedPerson {
  id: string | number;
  name: string;
  avatar?: string | null;
  initials?: string;
  following?: boolean;
}

export interface AmanahSuggestedPanelProps extends Omit<React.HTMLAttributes<HTMLElement>, 'title'> {
  people: AmanahSuggestedPerson[];
  title?: React.ReactNode;
  actionLabel?: React.ReactNode;
  onAction?: () => void;
  onFollow?: (person: AmanahSuggestedPerson) => void;
  followLabel?: React.ReactNode;
  followingLabel?: React.ReactNode;
  /** Reproduce the design's fixed 235px rail instead of filling the container. */
  fixedWidth?: boolean;
}

export function AmanahSuggestedPanel({
  people,
  title = 'Suggested',
  actionLabel = 'See All',
  onAction,
  onFollow,
  followLabel = 'Follow',
  followingLabel = 'Following',
  fixedWidth = false,
  className,
  ...props
}: AmanahSuggestedPanelProps) {
  return (
    <aside
      {...props}
      className={cn(
        'flex flex-col gap-4 rounded-[var(--amanah-radius-media)] bg-[var(--amanah-surface)] p-4',
        fixedWidth ? 'w-[235px]' : 'w-full',
        className,
      )}>
      <AmanahPanelHeader title={title} actionLabel={actionLabel} onAction={onAction} />
      {people.map((person) => (
        <AmanahFollowRow
          key={person.id}
          name={person.name}
          avatar={person.avatar}
          initials={person.initials}
          actionLabel={person.following ? followingLabel : followLabel}
          onAction={() => onFollow?.(person)}
        />
      ))}
    </aside>
  );
}
