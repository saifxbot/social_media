import React, { ElementType } from 'react';
import { cn } from '@/lib/cn';

/**
 * Figma: `Menu wrapper` + `Input 1..4` rows (Discover, light board).
 *
 *   wrapper : w-195, rounded-4, overflow-clip, bg Grays/White,
 *             shadow 0 0 20px rgba(0,0,0,.1)
 *   row     : px-6, py-2 — the first row carries a white fill (`Input 1`),
 *             the rest are transparent until hovered.
 *
 * Width is fixed at 195px in the design; `fullWidth` opts out for callers that
 * anchor the menu to a wider trigger.
 */
export interface AmanahMenuProps extends React.HTMLAttributes<HTMLDivElement> {
  fullWidth?: boolean;
}

export function AmanahMenu({ fullWidth = false, className, children, ...props }: AmanahMenuProps) {
  return (
    <div
      {...props}
      role={props.role ?? 'menu'}
      className={cn(
        'amanah-menu flex flex-col overflow-clip rounded-[var(--amanah-radius-xs)]',
        'border border-[var(--amanah-border)] bg-[var(--amanah-surface)] shadow-[var(--amanah-shadow-menu)]',
        fullWidth ? 'w-full' : 'w-[195px]',
        className,
      )}>
      {children}
    </div>
  );
}

export interface AmanahMenuItemProps extends React.HTMLAttributes<HTMLElement> {
  as?: ElementType;
  icon?: React.ReactNode;
  trailing?: React.ReactNode;
  selected?: boolean;
  disabled?: boolean;
  href?: string;
}

export function AmanahMenuItem({
  as,
  icon,
  trailing,
  selected = false,
  disabled = false,
  className,
  children,
  href,
  ...props
}: AmanahMenuItemProps) {
  const Component: ElementType = as ?? (href ? 'a' : 'button');
  const isButton = Component === 'button';

  return (
    <Component
      {...props}
      href={href}
      role={props.role ?? 'menuitem'}
      type={isButton ? ((props as { type?: string }).type ?? 'button') : undefined}
      disabled={isButton ? disabled : undefined}
      aria-disabled={!isButton && disabled ? true : undefined}
      className={cn(
        'amanah-menu__item flex w-full items-center gap-2 px-1.5 py-0.5 text-start',
        'text-sm leading-5 text-[var(--amanah-text)] transition-colors',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--amanah-primary)]',
        // [drv] Figma fills the first row with the same colour as the menu
        // surface, so a selected row is indistinguishable there. Using the
        // interaction wash instead keeps the state actually visible.
        selected ? 'bg-[var(--amanah-hover)] font-medium' : 'hover:bg-[var(--amanah-hover)]',
        disabled && 'pointer-events-none opacity-50',
        className,
      )}>
      {icon && <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center">{icon}</span>}
      <span className="min-w-0 flex-1 truncate">{children}</span>
      {trailing && <span className="inline-flex shrink-0 items-center">{trailing}</span>}
    </Component>
  );
}

export function AmanahMenuSeparator({ className, ...props }: React.HTMLAttributes<HTMLHRElement>) {
  return <hr {...props} className={cn('my-1 border-0 border-t border-[var(--amanah-border)]', className)} />;
}
