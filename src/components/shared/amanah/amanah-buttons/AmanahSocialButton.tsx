import React, { forwardRef } from 'react';
import { cn } from '@/lib/cn';
import { AmanahSpinner } from '../AmanahPrimitives';

/**
 * Figma: `Google-Big-Button-40px` (239:12755).
 *
 *   bg Grays/Black, rounded-8, px-16, py-10
 *   content : 20px provider mark + label, gap-8
 *   label   : Poppins Regular 12px / 20 / 0.3px tracking, Grays/White
 *
 * The provider mark is passed in rather than bundled — the design uses the
 * official Google glyph, which must come from the caller's asset, not a redraw.
 */
export interface AmanahSocialButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  /** 20×20 provider mark, rendered at the size Figma specifies. */
  icon?: React.ReactNode;
  loading?: boolean;
  fullWidth?: boolean;
}

export const AmanahSocialButton = forwardRef<HTMLButtonElement, AmanahSocialButtonProps>(
  ({ icon, loading = false, fullWidth = true, disabled, className, children, type = 'button', ...props }, ref) => {
    const isDisabled = disabled || loading;
    return (
      <button
        {...props}
        ref={ref}
        type={type}
        disabled={isDisabled}
        aria-busy={loading || undefined}
        className={cn(
          'amanah-social-btn inline-flex min-h-10 items-center justify-center gap-2 rounded-[var(--amanah-radius-sm)] px-4 py-2.5',
          'bg-[var(--amanah-text)] text-xs leading-5 tracking-[0.3px] text-[var(--amanah-bg)]',
          'transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--amanah-primary)]',
          'focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--amanah-bg)]',
          'hover:brightness-125 active:brightness-150 disabled:cursor-not-allowed disabled:opacity-50',
          fullWidth && 'w-full',
          className,
        )}>
        {loading ? (
          <AmanahSpinner size="small" label="Loading" />
        ) : (
          icon && <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center">{icon}</span>
        )}
        <span>{children}</span>
      </button>
    );
  },
);
AmanahSocialButton.displayName = 'AmanahSocialButton';
