'use client';

import { useMutation } from '@tanstack/react-query';
import type { GetVisualMedia } from '@/types/definitions';
import type { BusinessPagePostVisibility } from '@/lib/businessPagePostVisibility';
import { useToast } from '@/hooks/useToast';

export type CreateBusinessPagePostInput = {
  content: string;
  visibility: BusinessPagePostVisibility;
  visualMedia: GetVisualMedia[];
  processedVideos: Map<string, { cdnUrl: string }>;
};

export function useWriteBusinessPagePostMutation(pageId: string, onSuccess?: () => void) {
  const { showToast } = useToast();

  return useMutation({
    mutationFn: async (input: CreateBusinessPagePostInput) => {
      const formData = new FormData();
      formData.append('content', input.content);
      formData.append('visibility', input.visibility);

      // Sequential so `files` and `filesBlurred` stay index-aligned.
      for (const { url, type, isBlurred } of input.visualMedia) {
        if (type === 'VIDEO') {
          const processed = input.processedVideos.get(url);
          if (processed) {
            formData.append('files', processed.cdnUrl);
            formData.append('filesBlurred', isBlurred ? 'true' : 'false');
          }
          continue;
        }
        if (url.startsWith('blob:')) {
          const blob = await fetch(url).then((r) => r.blob());
          formData.append('files', blob, blob instanceof File ? blob.name : 'image.jpg');
          formData.append('filesBlurred', isBlurred ? 'true' : 'false');
        }
      }

      const res = await fetch(`/api/business-pages/${pageId}/posts`, {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Failed to publish post');
      return data.post;
    },
    onSuccess: () => onSuccess?.(),
    onError: (err) => {
      showToast({
        title: 'Could not publish post',
        message: err instanceof Error ? err.message : 'Something went wrong.',
        type: 'error',
      });
    },
  });
}
