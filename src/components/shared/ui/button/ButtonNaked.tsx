'use client';

import React, { forwardRef } from 'react';
import { cn } from '@/lib/cn';
import { useObjectRef } from '@react-aria/utils';
import { AriaButtonProps, mergeProps, useButton, useFocusRing } from 'react-aria';

interface ButtonProps extends AriaButtonProps {
  children: React.ReactNode;
  className?: string;
  title?: string;
}

export const ButtonNaked = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, children, title, ...rest }, forwardedRef) => {
    const ref = useObjectRef(forwardedRef);
    const { buttonProps } = useButton({ ...rest }, ref);
    const { isFocusVisible, focusProps } = useFocusRing();

    return (
      <button
        type="button"
        {...mergeProps(buttonProps, focusProps)}
        ref={ref}
        title={title}
        className={cn(
          'rounded-sm focus:outline-none',
          className,
          isFocusVisible && 'ring ring-violet-500 ring-offset-2',
        )}>
        {children}
      </button>
    );
  },
);

ButtonNaked.displayName = 'ButtonNaked';
