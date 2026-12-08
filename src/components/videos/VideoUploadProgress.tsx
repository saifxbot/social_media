'use client';

/* eslint-disable react-perf/jsx-no-new-object-as-prop */

import React from 'react';
import { motion } from 'framer-motion';
import { VideoUploadProgress as VideoUploadProgressType } from '@/features/channels';

interface VideoUploadProgressProps {
  progress: VideoUploadProgressType;
}

export function VideoUploadProgress({ progress }: VideoUploadProgressProps) {
  if (progress.stage === 'idle') return null;

  const getStatusText = () => {
    switch (progress.stage) {
      case 'moderating':
        return progress.moderationStage || 'Scanning video for modesty...';
      case 'uploading':
        return `Uploading video... ${progress.uploadProgress}%`;
      case 'processing':
        return progress.currentQuality
          ? `Transcoding ${progress.currentQuality}... ${progress.processingProgress}%`
          : `Processing video... ${progress.processingProgress}%`;
      case 'complete':
        return progress.isBlurred ? 'Video privacy blurred & ready!' : 'Video ready!';
      case 'error':
        return progress.error || 'An error occurred';
      default:
        return '';
    }
  };

  const getProgressValue = () => {
    if (progress.stage === 'moderating') {
      return (progress.moderationProgress || 0) * 0.2;
    }
    if (progress.stage === 'uploading') {
      return progress.uploadProgress * 0.5;
    }
    if (progress.stage === 'processing') {
      return 50 + progress.processingProgress * 0.5;
    }
    if (progress.stage === 'complete') {
      return 100;
    }
    return 0;
  };

  const isError = progress.stage === 'error';
  const isComplete = progress.stage === 'complete';

  return (
    <div className="w-full rounded-lg border border-border bg-card p-4 shadow-sm">
      <div className="mb-2 flex items-center justify-between">
        <span
          className={`text-sm font-medium ${
            isError ? 'text-destructive' : isComplete ? 'text-green-600' : 'text-foreground'
          }`}>
          {getStatusText()}
        </span>
        {!isError && <span className="text-xs text-muted-foreground">{Math.round(getProgressValue())}%</span>}
      </div>

      {!isError && (
        <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
          <motion.div
            className={`h-full ${isComplete ? 'bg-green-500' : 'bg-primary'}`}
            initial={{ width: 0 }}
            animate={{ width: `${getProgressValue()}%` }}
            transition={{ duration: 0.3 }}
          />
        </div>
      )}

      {progress.stage === 'processing' && (
        <div className="mt-2 flex items-center gap-2">
          <motion.div
            className="h-3 w-3 rounded-full bg-primary"
            animate={{ scale: [1, 1.2, 1] }}
            transition={{ duration: 1, repeat: Infinity }}
          />
          <span className="text-xs text-muted-foreground">Creating 720p and 480p versions...</span>
        </div>
      )}
    </div>
  );
}
