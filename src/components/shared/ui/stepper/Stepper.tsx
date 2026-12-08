'use client';

import { Check } from 'lucide-react';
import { cn } from '@/lib/cn';

export interface StepperStep {
  key: string;
  title: string;
}

interface StepperProps {
  steps: readonly StepperStep[];
  currentIndex: number;
  /** Jumping is only offered for steps already completed — never ahead of the current one. */
  onStepClick?: (index: number) => void;
  className?: string;
}

export function Stepper({ steps, currentIndex, onStepClick, className }: StepperProps) {
  return (
    <ol className={cn('flex w-full items-center', className)}>
      {steps.map((step, index) => {
        const isCompleted = index < currentIndex;
        const isCurrent = index === currentIndex;
        const isClickable = isCompleted && !!onStepClick;

        return (
          <li key={step.key} className={cn('flex items-center', index < steps.length - 1 && 'flex-1')}>
            <button
              type="button"
              disabled={!isClickable}
              onClick={() => isClickable && onStepClick?.(index)}
              className={cn(
                'flex items-center gap-2 rounded-full py-1 pl-1 pr-3 text-left transition-colors',
                isClickable && 'cursor-pointer hover:bg-accent/40',
                !isClickable && 'cursor-default',
              )}>
              <span
                className={cn(
                  'flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold transition-colors',
                  isCompleted && 'bg-primary text-primary-foreground',
                  isCurrent && 'bg-primary/10 text-primary ring-2 ring-primary',
                  !isCompleted && !isCurrent && 'bg-muted text-muted-foreground',
                )}>
                {isCompleted ? <Check className="h-3.5 w-3.5" /> : index + 1}
              </span>
              <span
                className={cn(
                  'hidden text-sm font-medium sm:block',
                  isCurrent ? 'text-foreground' : 'text-muted-foreground',
                )}>
                {step.title}
              </span>
            </button>
            {index < steps.length - 1 && (
              <div className={cn('mx-1 h-px flex-1', isCompleted ? 'bg-primary' : 'bg-border')} />
            )}
          </li>
        );
      })}
    </ol>
  );
}
