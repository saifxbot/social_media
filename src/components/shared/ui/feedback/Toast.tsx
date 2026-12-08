'use client';

import type { AriaToastProps } from '@react-aria/toast';
import { useToast } from '@react-aria/toast';
import { QueuedToast, ToastState } from '@react-stately/toast';
import { useRef, SVGProps } from 'react';
import {
  Close,
  CircleActionsAlertInfo,
  CircleActionsClose,
  CircleActionsSuccess,
  NotificationBell,
} from '@/svg_components';
import { cn } from '@/lib/cn';
import { ToastType, toastColors } from '@/lib/toast';

export const toastIcons = {
  default: {
    renderComponent: (props?: SVGProps<SVGSVGElement>) => (
      <NotificationBell {...props} />
    ),
  },
  success: {
    renderComponent: (props?: SVGProps<SVGSVGElement>) => (
      <CircleActionsSuccess {...props} />
    ),
  },
  warning: {
    renderComponent: (props?: SVGProps<SVGSVGElement>) => (
      <CircleActionsAlertInfo {...props} />
    ),
  },
  error: {
    renderComponent: (props?: SVGProps<SVGSVGElement>) => (
      <CircleActionsClose {...props} />
    ),
  },
};

interface ToastProps<T> extends AriaToastProps<T> {
  state: ToastState<T>;
  toast: QueuedToast<T>;
}

export function Toast<T extends ToastType>({
  state,
  ...props
}: ToastProps<T>) {
  const ref = useRef<HTMLDivElement>(null);

  const {
    toastProps,
    titleProps,
    descriptionProps,
    closeButtonProps,
  } = useToast(props, state, ref);

  const { title, message, type = 'default' } = props.toast.content;

  const handleClose = () => {
    closeButtonProps.onPress?.();
  };

  return (
    <div
      {...toastProps}
      ref={ref}
      className={cn(
        'flex min-w-0 items-start gap-2.5 rounded-xl border border-l-4 px-3 py-2.5 shadow-lg shadow-black/10 backdrop-blur-md',
        toastColors[type].bg,
        toastColors[type].border,
        toastColors[type].accent,
      )}
    >
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <span
          className={cn(
            'flex h-8 w-8 shrink-0 items-center justify-center self-center rounded-full',
            toastColors[type].iconBackground,
          )}
        >
          {toastIcons[type].renderComponent({
            width: 18,
            height: 18,
            className: toastColors[type].icon,
          })}
        </span>

        <div className="min-w-0 self-center">
          <h4
            {...titleProps}
            className={cn(
              'text-sm font-semibold leading-5',
              toastColors[type].title || toastColors[type].text,
            )}
          >
            {title}
          </h4>

          {message !== undefined && message !== '' && (
            <p
              {...descriptionProps}
              className={cn(
                'mt-0.5 text-xs leading-5',
                toastColors[type].message || toastColors[type].text,
              )}
            >
              {message}
            </p>
          )}
        </div>
      </div>

      <button
        type="button"
        onClick={handleClose}
        aria-label="Dismiss notification"
        className={cn(
          'flex h-7 w-7 shrink-0 items-center justify-center self-center rounded-full transition-colors hover:bg-black/5 focus:outline-none focus-visible:ring-2 focus-visible:ring-current dark:hover:bg-white/10',
          toastColors[type].text,
        )}
      >
        <Close className="h-4 w-4" stroke="currentColor" />
      </button>
    </div>
  );
}
