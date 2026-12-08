'use client';

import React, { forwardRef, useCallback, useRef } from 'react';
import { useTranslations } from 'next-intl';
import SvgImage from '@/svg_components/Image';
import { AmanahButton } from '@/components/shared/amanah';

export const CreatePostOptions = forwardRef<
  HTMLInputElement,
  {
    handleVisualMediaChange: React.ChangeEventHandler<HTMLInputElement>;
    disabled?: boolean;
  }
>(({ handleVisualMediaChange, disabled = false }, forwardedRef) => {
  const t = useTranslations('posts');
  const tCommon = useTranslations('common');
  const localRef = useRef<HTMLInputElement | null>(null);
  const assignRef = useCallback(
    (node: HTMLInputElement) => {
      // https://stackoverflow.com/a/62238917/8434369
      localRef.current = node;
      if (typeof forwardedRef === 'function') {
        forwardedRef(node);
      } else if (forwardedRef) {
        // eslint-disable-next-line no-param-reassign
        forwardedRef.current = node;
      }
    },
    [forwardedRef],
  );
  const onUploadImageOrVideoPress = useCallback(() => {
    if (!disabled) localRef.current?.click();
  }, [disabled]);

  return (
    <div className="flex flex-row justify-center gap-6 px-4 pb-5 sm:justify-start">
      <AmanahButton
        aria-label={t('uploadImageOrVideo')}
        variant="ghost"
        className="gap-4"
        onClick={onUploadImageOrVideoPress}
        disabled={disabled}
        leadingIcon={<SvgImage className="h-6 w-6" />}>
        {disabled ? tCommon('processing') : t('imageVideo')}
      </AmanahButton>
      <input
        ref={assignRef}
        type="file"
        className="hidden"
        name="visualMedia"
        onChange={handleVisualMediaChange}
        accept="video/*,.jpg,.jpeg,.png"
        multiple
        disabled={disabled}
      />
    </div>
  );
});

CreatePostOptions.displayName = 'CreatePostOptions';
