import React, { forwardRef, HTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

export type AmanahCardVariant = 'surface' | 'glass' | 'outlined' | 'interactive';
export interface AmanahCardProps extends HTMLAttributes<HTMLDivElement> {
  variant?: AmanahCardVariant;
}
const variants: Record<AmanahCardVariant, string> = {
  surface: 'bg-[var(--amanah-surface)] text-[var(--amanah-text)]',
  // Mirrors the Figma card treatment: a translucent wash over the page,
  // tinted with the brand gradient's resolved edge colour.
  glass:
    'border border-[var(--amanah-border-tint)] bg-[var(--amanah-surface-tint)] text-[var(--amanah-text)] shadow-[var(--amanah-shadow-1)] backdrop-blur-md',
  outlined: 'border border-[var(--amanah-border)] bg-transparent text-[var(--amanah-text)]',
  interactive:
    'bg-[var(--amanah-surface)] text-[var(--amanah-text)] shadow-[var(--amanah-shadow-1)] transition-[transform,box-shadow] hover:-translate-y-0.5 hover:shadow-[var(--amanah-shadow-lg)]',
};
export const AmanahCard = forwardRef<HTMLDivElement, AmanahCardProps>(
  ({ variant = 'surface', className, ...props }, ref) => (
    <div
      ref={ref}
      {...props}
      className={cn('amanah-card overflow-hidden rounded-[var(--amanah-radius-card)]', variants[variant], className)}
    />
  ),
);
AmanahCard.displayName = 'AmanahCard';
export type AmanahCardHeaderProps = HTMLAttributes<HTMLDivElement>;
export type AmanahCardBodyProps = HTMLAttributes<HTMLDivElement>;
export type AmanahCardFooterProps = HTMLAttributes<HTMLDivElement>;
export const AmanahCardHeader = forwardRef<HTMLDivElement, AmanahCardHeaderProps>(({ className, ...props }, ref) => (
  <div ref={ref} {...props} className={cn('amanah-card__header px-6 pb-3 pt-6', className)} />
));
AmanahCardHeader.displayName = 'AmanahCardHeader';
export const AmanahCardBody = forwardRef<HTMLDivElement, AmanahCardBodyProps>(({ className, ...props }, ref) => (
  <div ref={ref} {...props} className={cn('amanah-card__body px-6 py-4', className)} />
));
AmanahCardBody.displayName = 'AmanahCardBody';
export const AmanahCardFooter = forwardRef<HTMLDivElement, AmanahCardFooterProps>(({ className, ...props }, ref) => (
  <div ref={ref} {...props} className={cn('amanah-card__footer px-6 pb-6 pt-3', className)} />
));
AmanahCardFooter.displayName = 'AmanahCardFooter';
