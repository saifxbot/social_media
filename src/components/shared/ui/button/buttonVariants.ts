import { cva } from 'class-variance-authority';

export const buttonVariants = cva(
  'group flex flex-row items-center justify-center font-semibold transition-[background-color,color,box-shadow,transform] focus:outline-none active:scale-[0.98] active:ring-4 disabled:cursor-not-allowed disabled:opacity-70',
  {
    variants: {
      size: {
        huge: 'min-h-14 gap-3 rounded-xl px-8 py-3 text-lg',
        large: 'min-h-12 gap-2.5 rounded-xl px-7 py-3 text-base',
        medium: 'min-h-10 gap-2 rounded-lg px-5 py-2 text-sm',
        small: 'min-h-8 gap-1.5 rounded-md px-3 py-1.5 text-xs',
      },
      mode: {
        primary: 'bg-primary text-primary-foreground hover:bg-primary-accent active:ring-primary/30',
        secondary:
          'bg-secondary text-secondary-foreground hover:bg-secondary-accent active:ring-secondary-foreground/20',
        subtle:
          'border-2 border-primary-accent bg-transparent text-primary-accent hover:border-primary-accent/70 hover:text-primary-accent/90 active:ring-primary-accent/30',
        ghost: 'font-semibold text-muted-foreground hover:bg-muted/30 active:ring-muted-foreground/20',
      },
      expand: {
        full: 'w-full',
        half: 'w-1/2',
        none: '',
      },
      shape: {
        pill: 'rounded-full',
        rounded: '',
      },
    },
    defaultVariants: {
      size: 'medium',
      mode: 'primary',
      expand: 'none',
      shape: 'rounded',
    },
  },
);

export const buttonIconVariants = cva('', {
  variants: {
    size: {
      huge: 'h-6 w-6',
      large: 'h-6 w-6',
      medium: 'h-6 w-6',
      small: 'h-5 w-5',
    },
    mode: {
      primary: 'stroke-primary-foreground',
      secondary: 'stroke-secondary-foreground',
      subtle: 'stroke-primary-accent',
      ghost: 'stroke-muted-foreground',
    },
  },
  defaultVariants: {
    size: 'medium',
    mode: 'primary',
  },
});
