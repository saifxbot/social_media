'use client';

import { ComponentProps } from 'react';
import Button from '@/components/shared/ui/button';
import { cn } from '@/lib/cn';

type AuthPrimaryButtonProps = ComponentProps<typeof Button>;

export function AuthPrimaryButton({ className, ...props }: AuthPrimaryButtonProps) {
  return (
    <Button
      {...props}
      className={cn('h-11 w-full rounded-lg bg-[#5fa0fa] text-lg font-normal text-white', className)}
    />
  );
}
