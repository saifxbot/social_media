'use client';

import { useCallback } from 'react';
import { useBusinessPageCreatePostApi } from '@/contexts/BusinessPageCreatePostContext';

export function useBusinessPageCreatePost() {
  const { openComposer, closeComposer } = useBusinessPageCreatePostApi();

  const launchCreateBusinessPagePost = useCallback(
    (options: {
      pageId: string;
      pageName: string;
      pageLogo?: string | null;
      initialContent?: string;
      autoOpenUpload?: boolean;
      onSuccess?: () => void;
    }) => {
      openComposer({
        pageId: options.pageId,
        pageName: options.pageName,
        pageLogo: options.pageLogo ?? null,
        initialContent: options.initialContent,
        autoOpenUpload: options.autoOpenUpload,
        onSuccess: options.onSuccess,
      });
    },
    [openComposer],
  );

  return { launchCreateBusinessPagePost, closeComposer };
}
