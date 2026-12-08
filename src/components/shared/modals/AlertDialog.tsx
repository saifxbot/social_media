import React, { useRef } from 'react';
import type { AriaDialogProps } from 'react-aria';
import { useDialog } from 'react-aria';
import { Close } from '@/svg_components';
import { motion } from 'framer-motion';
import Button from '@/components/shared/ui/button';
import { cn } from '@/lib/cn';

interface DialogProps extends AriaDialogProps {
  children: React.ReactNode;
  onClose: () => void;
  title?: React.ReactNode;
  compact?: boolean;
}

const dialogTransition = { duration: 0.15, ease: [0.16, 1, 0.3, 1] } as const;

export function AlertDialog({ children, onClose, title, compact = false, ...props }: DialogProps) {
  const ref = useRef(null);
  const { dialogProps, titleProps } = useDialog(props, ref);

  return (
    <div
      className={cn(
        'flex h-full w-full min-w-0 items-end justify-center overflow-x-hidden md:items-center',
        compact && 'items-center',
      )}>
      <motion.div
        {...dialogProps}
        ref={ref}
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.96 }}
        transition={dialogTransition}
        className={cn(
          'relative box-border w-[min(100%,440px)] min-w-0 origin-bottom overflow-hidden rounded-t-3xl border border-border bg-card px-5 py-14 focus:outline-none md:origin-center md:rounded-3xl md:px-10 md:py-10',
          compact &&
            'max-h-[calc(100dvh_-_2rem)] w-[min(calc(100%_-_2rem),420px)] overflow-y-auto rounded-2xl p-5 md:rounded-2xl md:p-6',
        )}>
        <div className={cn('flex w-full min-w-0 flex-col items-stretch gap-6 outline-none', compact && 'gap-3')}>
          <div className={cn('absolute right-2 top-2 md:right-6 md:top-6', compact && 'md:right-3 md:top-3')}>
            <Button Icon={Close} mode="ghost" onPress={onClose} aria-label="Close dialog" />
          </div>
          {title && (
            <h3
              {...titleProps}
              className={cn(
                'w-full min-w-0 px-8 text-center text-3xl font-bold [overflow-wrap:anywhere] md:text-4xl',
                compact && 'px-0 pe-10 text-start text-xl md:text-xl',
              )}>
              {title}
            </h3>
          )}
          <div
            className={cn(
              'flex w-full min-w-0 flex-col items-center gap-6 [overflow-wrap:anywhere]',
              compact && 'items-stretch gap-4',
            )}>
            {children}
          </div>
        </div>
      </motion.div>
    </div>
  );
}
