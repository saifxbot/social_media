'use client';

/* eslint-disable no-console */

import { useState, useCallback } from 'react';
import { trackEvent } from '@/lib/event-tracker';
import { EVENTS } from '@/lib/analytics-events';
import { ensureApiSuccess } from '@/lib/client/apiError';
import { useApiErrorHandler } from '@/hooks/useApiErrorHandler';

export interface VideoUploadProgress {
  stage: 'idle' | 'moderating' | 'uploading' | 'processing' | 'complete' | 'error';
  uploadProgress: number;
  processingProgress: number;
  moderationProgress?: number;
  moderationStage?: string;
  currentQuality?: string;
  error?: string;
  isBlurred?: boolean;
}

export interface VideoUploadResult {
  videoId: string;
  cdnUrls: {
    '720p': string;
    '480p': string;
    thumbnail: string;
  };
  isBlurred?: boolean;
  sanitizedFile?: File;
}

/**
 * Fast path: upload original → server transcode.
 * Permanent modesty blur runs on the server (process route / video worker), not in the browser.
 */
export function useVideoUpload() {
  const handleApiError = useApiErrorHandler();
  const [progress, setProgress] = useState<VideoUploadProgress>({
    stage: 'idle',
    uploadProgress: 0,
    processingProgress: 0,
  });

  const uploadVideo = useCallback(
    async (file: File): Promise<VideoUploadResult | null> => {
      try {
        setProgress({
          stage: 'uploading',
          uploadProgress: 0,
          processingProgress: 0,
        });

        const formData = new FormData();
        formData.append('video', file);

        const uploadResponse = await new Promise<Response>((resolve, reject) => {
          const xhr = new XMLHttpRequest();
          xhr.open('POST', '/api/videos/upload');

          xhr.upload.onprogress = (event) => {
            if (event.lengthComputable) {
              const percent = Math.round((event.loaded / event.total) * 100);
              setProgress((prev) => ({
                ...prev,
                uploadProgress: percent,
              }));
            }
          };

          xhr.onload = () => {
            resolve(new Response(xhr.responseText, { status: xhr.status }));
          };

          xhr.onerror = () => {
            reject(new Error('Upload failed'));
          };

          xhr.send(formData);
        });

        await ensureApiSuccess(uploadResponse, 'Video upload failed.');

        const uploadResult = await uploadResponse.json();
        const { filename, uploadToken } = uploadResult;

        setProgress({
          stage: 'processing',
          uploadProgress: 100,
          processingProgress: 0,
        });

        const processResponse = await fetch('/api/videos/process', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ filename, uploadToken }),
        });

        await ensureApiSuccess(processResponse, 'Video processing failed.');

        const processResult = await processResponse.json();
        const { result } = processResult;

        setProgress({
          stage: 'complete',
          uploadProgress: 100,
          processingProgress: 100,
          // Permanent blur is applied server-side (may still be running for post uploads).
          isBlurred: Boolean(result?.modestyBlurred),
        });

        trackEvent({
          event_name: EVENTS.FIRST_VIDEO,
          properties: {
            video_id: filename.replace(/\.[^/.]+$/, ''),
            file_size: file.size,
            video_title: file.name.replace(/\.[^/.]+$/, ''),
          },
        });

        return {
          videoId: filename.replace(/\.[^/.]+$/, ''),
          cdnUrls: {
            '720p': result?.['720p']?.cdn || '',
            '480p': result?.['480p']?.cdn || '',
            thumbnail: result?.thumbnail?.cdn || '',
          },
          isBlurred: Boolean(result?.modestyBlurred),
          sanitizedFile: file,
        };
      } catch (error) {
        handleApiError(error);
        const errorMessage = error instanceof Error ? error.message : 'Unknown error';
        setProgress({
          stage: 'error',
          uploadProgress: 0,
          processingProgress: 0,
          error: errorMessage,
        });
        return null;
      }
    },
    [handleApiError],
  );

  const resetProgress = useCallback(() => {
    setProgress({
      stage: 'idle',
      uploadProgress: 0,
      processingProgress: 0,
    });
  }, []);

  return {
    progress,
    uploadVideo,
    resetProgress,
    isModerating: progress.stage === 'moderating',
    isUploading: progress.stage === 'uploading',
    isProcessing: progress.stage === 'processing',
    isComplete: progress.stage === 'complete',
    isError: progress.stage === 'error',
  };
}
