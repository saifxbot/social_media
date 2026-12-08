import React, { ElementType, HTMLAttributes } from 'react';
import { cn } from '@/lib/cn';
import { AmanahImage } from './amanah-media/AmanahImage';

export type AmanahTypographyVariant = 'display' | 'heading' | 'title' | 'body' | 'label' | 'caption' | 'metadata';
export interface AmanahTypographyProps extends HTMLAttributes<HTMLElement> {
  as?: ElementType;
  variant?: AmanahTypographyVariant;
  muted?: boolean;
}
const typographyClasses: Record<AmanahTypographyVariant, string> = {
  display: 'text-[32px] font-medium leading-[48px] tracking-[-0.64px]',
  heading: 'text-xl font-semibold leading-7',
  title: 'text-base font-medium leading-6 tracking-[-0.32px]',
  body: 'text-sm font-normal leading-5',
  label: 'text-xs font-medium leading-4',
  caption: 'text-xs font-normal leading-4',
  metadata: 'text-[11px] font-normal leading-4',
};
export function AmanahTypography({
  as: Component = 'p',
  variant = 'body',
  muted = false,
  className,
  ...props
}: AmanahTypographyProps) {
  return (
    <Component
      {...props}
      className={cn(
        typographyClasses[variant],
        muted ? 'text-[var(--amanah-text-muted)]' : 'text-[var(--amanah-text)]',
        className,
      )}
    />
  );
}

export type AmanahAvatarSize = 'small' | 'medium' | 'large';
export interface AmanahAvatarProps extends HTMLAttributes<HTMLSpanElement> {
  src?: string | null;
  alt?: string;
  name: string;
  size?: AmanahAvatarSize;
  status?: 'online' | 'offline';
  /** Show only the first letter of `name` when there is no image (used for pages and channels). */
  singleInitial?: boolean;
}
const avatarSizes: Record<AmanahAvatarSize, string> = {
  small: 'h-8 w-8 text-[10px]',
  medium: 'h-10 w-10 text-xs',
  large: 'h-11 w-11 text-sm',
};
export function AmanahAvatar({
  src,
  alt,
  name,
  size = 'medium',
  status,
  singleInitial,
  className,
  ...props
}: AmanahAvatarProps) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, singleInitial ? 1 : 2)
    .map((part) => (singleInitial ? part.charAt(0) : part[0]))
    .join('')
    .toUpperCase();
  return (
    <span
      {...props}
      className={cn(
        'relative inline-flex shrink-0 items-center justify-center rounded-full',
        avatarSizes[size],
        className,
      )}>
      {src ? (
        <AmanahImage src={src} alt={alt ?? name} variant="avatar" className="h-full w-full rounded-full object-cover" />
      ) : (
        <span className="flex h-full w-full items-center justify-center rounded-full bg-[var(--amanah-surface-raised)] font-medium text-[var(--amanah-text-muted)]">
          {initials || '?'}
        </span>
      )}
      {status && (
        <span
          aria-label={status}
          className={cn(
            'absolute bottom-0 end-0 h-2.5 w-2.5 rounded-full border-2 border-[var(--amanah-bg)]',
            status === 'online' ? 'bg-[var(--amanah-accent-green)]' : 'bg-[var(--amanah-gray)]',
          )}
        />
      )}
    </span>
  );
}

export interface AmanahAvatarGroupProps extends HTMLAttributes<HTMLDivElement> {
  avatars: Array<Pick<AmanahAvatarProps, 'src' | 'alt' | 'name'>>;
  max?: number;
  size?: AmanahAvatarSize;
}
export function AmanahAvatarGroup({ avatars, max = 4, size = 'medium', className, ...props }: AmanahAvatarGroupProps) {
  const visible = avatars.slice(0, max);
  const remaining = Math.max(0, avatars.length - visible.length);
  return (
    <div {...props} className={cn('flex items-center -space-x-2 rtl:space-x-reverse', className)}>
      {visible.map((avatar, index) => (
        <AmanahAvatar
          key={`${avatar.name}-${index}`}
          {...avatar}
          size={size}
          className="ring-2 ring-[var(--amanah-bg)]"
        />
      ))}
      {remaining > 0 && (
        <span
          className={cn(
            'z-10 inline-flex items-center justify-center rounded-full bg-[var(--amanah-primary)] text-xs font-medium text-[var(--amanah-on-primary)] ring-2 ring-[var(--amanah-bg)]',
            avatarSizes[size],
          )}>
          +{remaining}
        </span>
      )}
    </div>
  );
}

export interface AmanahBadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: 'primary' | 'neutral' | 'success' | 'danger';
}
const badgeVariants = {
  primary: 'bg-[var(--amanah-primary-soft)] text-[var(--amanah-primary)]',
  neutral: 'bg-[var(--amanah-surface-raised)] text-[var(--amanah-text-muted)]',
  success: 'bg-[var(--amanah-accent-green-soft)] text-[var(--amanah-accent-green)]',
  danger: 'bg-[var(--amanah-accent-red-soft)] text-[var(--amanah-accent-red)]',
};
export function AmanahBadge({ variant = 'primary', className, ...props }: AmanahBadgeProps) {
  return (
    <span
      {...props}
      className={cn(
        'inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-medium leading-4',
        badgeVariants[variant],
        className,
      )}
    />
  );
}

export interface AmanahChipProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  selected?: boolean;
}
export function AmanahChip({ selected = false, disabled, className, ...props }: AmanahChipProps) {
  return (
    <button
      {...props}
      type={props.type ?? 'button'}
      disabled={disabled}
      aria-pressed={selected}
      className={cn(
        'inline-flex min-h-8 items-center rounded-full border px-3 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--amanah-primary)] disabled:cursor-not-allowed disabled:opacity-50',
        selected
          ? 'border-[var(--amanah-primary)] bg-[var(--amanah-primary)] text-[var(--amanah-on-primary)]'
          : 'border-[var(--amanah-border)] bg-[var(--amanah-surface)] text-[var(--amanah-text)] hover:border-[var(--amanah-primary)]',
        className,
      )}
    />
  );
}

export interface AmanahSpinnerProps extends HTMLAttributes<HTMLSpanElement> {
  size?: 'small' | 'medium' | 'large';
  label?: string;
}
export function AmanahSpinner({ size = 'medium', label = 'Loading', className, ...props }: AmanahSpinnerProps) {
  const sizes = { small: 'h-3.5 w-3.5', medium: 'h-4 w-4', large: 'h-6 w-6' };
  return (
    <span {...props} role="status" aria-label={label} className={cn('inline-flex', className)}>
      <span className={cn('animate-spin rounded-full border-2 border-current border-e-transparent', sizes[size])} />
    </span>
  );
}
export function AmanahSkeleton({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      {...props}
      aria-hidden
      className={cn('animate-pulse rounded-lg bg-[var(--amanah-skeleton)] motion-reduce:animate-none', className)}
    />
  );
}

export interface AmanahIconProps extends HTMLAttributes<HTMLSpanElement> {
  children: React.ReactNode;
  size?: 16 | 20 | 24 | 40;
  label?: string;
}
export function AmanahIcon({ children, size = 20, label, className, style, ...props }: AmanahIconProps) {
  return (
    <span
      {...props}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={cn('inline-flex shrink-0 items-center justify-center [&>svg]:h-full [&>svg]:w-full', className)}
      style={{ width: size, height: size, ...style }}>
      {children}
    </span>
  );
}
