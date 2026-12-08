import React, { useRef } from 'react';
import { AriaDialogProps, useDialog } from 'react-aria';
import { useTranslations } from 'next-intl';
import SvgClose from '@/svg_components/Close';
import Button from '@/components/shared/ui/button';

interface GenericDialogProps extends AriaDialogProps {
  title: string;
  handleClose: () => void;
  children: React.ReactNode;
}

export function GenericDialog({ title, handleClose, children, ...props }: GenericDialogProps) {
  const tCommon = useTranslations('common');
  const dialogRef = useRef(null);
  const { dialogProps, titleProps } = useDialog(props, dialogRef);

  return (
    <div
      {...dialogProps}
      ref={dialogRef}
      className="flex h-full w-full flex-col items-center overflow-y-auto p-2 sm:justify-center">
      <div className="md:flex-2 w-full min-w-0 max-w-lg">
        <div className="mb-6 overflow-hidden rounded-xl border border-border bg-popover">
          <div className="relative mb-4 rounded-t-xl border-b border-b-border bg-card py-4">
            <h3 {...titleProps} className="min-w-0 px-12 text-center text-lg font-semibold [overflow-wrap:anywhere]">
              {title}
            </h3>
            <div className="absolute end-3 top-[50%] z-10 translate-y-[-50%]">
              <Button onPress={handleClose} Icon={SvgClose} mode="ghost" size="small" aria-label={tCommon('close')} />
            </div>
          </div>
          <div className="min-w-0 [overflow-wrap:anywhere]">{children}</div>
        </div>
      </div>
    </div>
  );
}
