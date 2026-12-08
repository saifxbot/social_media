'use client';

import { useCallback, useRef, useState } from 'react';
import { useToast } from '@/hooks/useToast';

type PhotoField = 'logo' | 'coverPhoto';

export function useUpdateBusinessPagePhoto({
  pageId,
  field,
  onSuccess,
}: {
  pageId: string;
  field: PhotoField;
  onSuccess: (url: string) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isUploading, setIsUploading] = useState(false);
  const { showToast } = useToast();

  const endpoint =
    field === 'logo'
      ? `/api/business-pages/${pageId}/logo`
      : `/api/business-pages/${pageId}/cover-photo`;

  const openFilePicker = useCallback(() => {
    inputRef.current?.click();
  }, []);

  const handleFileChange = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;

      const formData = new FormData();
      formData.append('file', file, file.name);

      setIsUploading(true);
      try {
        const res = await fetch(endpoint, { method: 'POST', body: formData });
        const data = await res.json();

        if (!res.ok) {
          showToast({
            title: 'Upload failed',
            message: data.error ?? 'Could not update photo. Please try again.',
            type: 'error',
          });
          return;
        }

        const url = field === 'logo' ? data.logo : data.coverPhoto;
        onSuccess(url);
        showToast({
          title: 'Updated',
          message: field === 'logo' ? 'Profile photo updated.' : 'Cover photo updated.',
          type: 'success',
        });
      } catch {
        showToast({
          title: 'Upload failed',
          message: 'Could not update photo. Please try again.',
          type: 'error',
        });
      } finally {
        setIsUploading(false);
        if (inputRef.current) inputRef.current.value = '';
      }
    },
    [endpoint, field, onSuccess, showToast],
  );

  return { inputRef, openFilePicker, handleFileChange, isUploading };
}
