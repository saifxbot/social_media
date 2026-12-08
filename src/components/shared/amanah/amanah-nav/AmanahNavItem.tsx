import React, { ElementType } from 'react';
import { cn } from '@/lib/cn';

/**
 * Figma: `Nav item 2/3/7/8` — the sidebar row, 81+ instances across both boards.
 *
 *   h-44, px-16, py-12, rounded-99 (pill), overflow-clip, full width
 *   label : 20px line height, Grays/Black
 *   active (`Nav item 1`) : bg Grays/White + shadow 0 5px 20px rgba(0,0,0,.1)
 *
 * The pill radius here is genuine — Figma uses 99px for nav rows and avatars
 * even though buttons and inputs use 8px.
 */
export interface AmanahNavItemProps extends React.HTMLAttributes<HTMLElement> {
  as?: ElementType;
  icon?: React.ReactNode;
  trailing?: React.ReactNode;
  active?: boolean;
  disabled?: boolean;
  href?: string;
}

export function AmanahNavItem({
  as,
  icon,
  trailing,
  active = false,
  disabled = false,
  className,
  children,
  href,
  ...props
}: AmanahNavItemProps) {
  const Component: ElementType = as ?? (href ? 'a' : 'button');
  const isButton = Component === 'button';

  return (
    <Component
      {...props}
      href={href}
      type={isButton ? ((props as { type?: string }).type ?? 'button') : undefined}
      disabled={isButton ? disabled : undefined}
      aria-current={active ? 'page' : undefined}
      aria-disabled={!isButton && disabled ? true : undefined}
      className={cn(
        'amanah-nav-item flex h-11 w-full items-center gap-3 overflow-clip rounded-[var(--amanah-radius-pill)] px-4 py-3',
        'text-sm leading-5 text-[var(--amanah-text)] transition-colors',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--amanah-primary)]',
        active
          ? 'bg-[var(--amanah-surface)] shadow-[var(--amanah-shadow-nav-active)]'
          : 'bg-transparent hover:bg-[var(--amanah-hover)]',
        disabled && 'pointer-events-none opacity-50',
        className,
      )}>
      {icon && <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center">{icon}</span>}
      <span className="min-w-0 flex-1 truncate text-start">{children}</span>
      {trailing && <span className="inline-flex shrink-0 items-center">{trailing}</span>}
    </Component>
  );
}
