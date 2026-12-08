import React, { forwardRef } from 'react';
import { cn } from '@/lib/cn';
import { AmanahSpinner } from '../AmanahPrimitives';

export type AmanahButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
export type AmanahButtonSize = 'small' | 'medium' | 'large';

export interface AmanahButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: AmanahButtonVariant;
  size?: AmanahButtonSize;
  loading?: boolean;
  fullWidth?: boolean;
  leadingIcon?: React.ReactNode;
  trailingIcon?: React.ReactNode;
}

const variantClasses: Record<AmanahButtonVariant, string> = {
  primary:
    'bg-[var(--amanah-primary)] text-[var(--amanah-on-primary)] shadow-[var(--amanah-shadow-1)] hover:bg-[var(--amanah-primary-hover)] active:bg-[var(--amanah-primary-active)]',
  secondary:
    'bg-[var(--amanah-secondary)] text-[var(--amanah-on-accent)] shadow-[var(--amanah-shadow-1)] hover:bg-[var(--amanah-secondary-hover)] active:bg-[var(--amanah-secondary-active)]',
  outline:
    'border border-[var(--amanah-primary-on-light)] bg-[var(--amanah-primary-soft)] text-[var(--amanah-primary-on-light)] hover:bg-[var(--amanah-primary-hover-soft)] active:bg-[var(--amanah-primary-hover-soft)] dark:border-current dark:bg-transparent dark:text-[var(--amanah-primary)]',
  ghost:
    'bg-transparent text-[var(--amanah-text)] hover:bg-[var(--amanah-hover)] active:bg-[var(--amanah-pressed)]',
  danger:
    'bg-[var(--amanah-accent-red)] text-[var(--amanah-on-accent)] hover:brightness-95 active:brightness-90',
};

// `medium` is the one size Figma actually specifies: Primary-button-40px
// (239:12751) is 40px tall with px-24 py-10 and 16px/20 text at 0.3px tracking.
// `small` and `large` are [drv] — Figma defines no other button size.
const sizeClasses: Record<AmanahButtonSize, string> = {
  small: 'min-h-8 gap-1.5 px-4 py-1.5 text-xs leading-5 tracking-[0.3px]',
  medium: 'min-h-10 gap-2 px-6 py-2.5 text-base leading-5 tracking-[0.3px]',
  large: 'min-h-12 gap-2.5 px-8 py-3 text-lg leading-6 tracking-[0.3px]',
};

export const AmanahButton = forwardRef<HTMLButtonElement, AmanahButtonProps>(
  (
    {
      variant = 'primary',
      size = 'medium',
      loading = false,
      fullWidth = false,
      leadingIcon,
      trailingIcon,
      disabled,
      className,
      children,
      type = 'button',
      ...props
    },
    ref,
  ) => {
    const isDisabled = disabled || loading;
    return (
      <button
        {...props}
        ref={ref}
        type={type}
        disabled={isDisabled}
        aria-busy={loading || undefined}
        className={cn(
          'amanah-btn inline-flex select-none items-center justify-center rounded-[var(--amanah-radius-sm)] font-medium transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--amanah-primary)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--amanah-bg)] disabled:cursor-not-allowed disabled:opacity-50',
          variantClasses[variant],
          sizeClasses[size],
          fullWidth && 'w-full',
          className,
        )}>
        {loading ? (
          <AmanahSpinner size={size === 'small' ? 'small' : 'medium'} label="Loading" />
        ) : (
          leadingIcon && (
            <span className="inline-flex shrink-0 items-center justify-center rtl:order-last">{leadingIcon}</span>
          )
        )}
        {children != null && children !== false && (
          <span className="inline-flex items-center justify-center">{children}</span>
        )}
        {!loading && trailingIcon && (
          <span className="inline-flex shrink-0 items-center justify-center rtl:order-first">{trailingIcon}</span>
        )}
      </button>
    );
  },
);
AmanahButton.displayName = 'AmanahButton';
