'use client';

import { useState, useEffect } from 'react';

interface Props {
  image: {
    file: File;
    result: {
      isNSFW: boolean;
      category: string;
      confidence: number;
      allScores: Record<string, number>;
    };
  };
  onCancel: () => void;
  onProceed: () => void;
}

export function ImageWarningDialog({ image, onCancel, onProceed }: Props) {
  const [showPreview, setShowPreview] = useState(false);
  const [imageUrl, setImageUrl] = useState<string>('');

  useEffect(() => {
    const url = URL.createObjectURL(image.file);
    setImageUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [image.file]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="w-full max-w-md rounded-lg bg-white p-6 shadow-xl dark:bg-gray-800">
        {/* Header */}
        <div className="mb-4 flex items-center gap-3">
          <div className="text-3xl">⚠️</div>
          <h2 className="text-xl font-bold text-red-600 dark:text-red-400">Image Flagged as Inappropriate</h2>
        </div>

        {/* Preview */}
        <div className="mb-4 overflow-hidden rounded-lg bg-gray-100 dark:bg-gray-900">
          <img
            src={imageUrl}
            alt="Flagged content"
            className={`h-auto w-full ${showPreview ? '' : 'blur-3xl'}`}
            style={{ maxHeight: '200px', objectFit: 'contain' }}
          />
        </div>

        {/* Details */}
        <div className="mb-4 space-y-2 text-sm">
          <div className="flex justify-between">
            <span className="font-semibold">Category:</span>
            <span className="capitalize text-red-600 dark:text-red-400">{image.result.category}</span>
          </div>
          <div className="flex justify-between">
            <span className="font-semibold">Confidence:</span>
            <span>{(image.result.confidence * 100).toFixed(1)}%</span>
          </div>
        </div>

        {/* All Scores */}
        <details className="mb-4 text-xs">
          <summary className="cursor-pointer text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-300">
            View all scores
          </summary>
          <div className="mt-2 space-y-1 pl-2">
            {Object.entries(image.result.allScores)
              .sort(([, a], [, b]) => b - a)
              .map(([category, score]) => (
                <div key={category} className="flex justify-between">
                  <span className="capitalize">{category}:</span>
                  <span>{(score * 100).toFixed(1)}%</span>
                </div>
              ))}
          </div>
        </details>

        {/* Warning Message */}
        <div className="mb-4 rounded border border-amber-200 bg-amber-50 p-3 dark:border-amber-700 dark:bg-amber-900/20">
          <p className="text-sm text-gray-700 dark:text-gray-300">
            <strong>Note:</strong> If you proceed, this image will be{' '}
            <strong className="text-red-600 dark:text-red-400">permanently blurred</strong> for all users. The blur
            cannot be removed.
          </p>
        </div>

        {/* Actions */}
        <div className="flex gap-2">
          <button
            onClick={onCancel}
            className="flex-1 rounded-lg bg-gray-200 px-4 py-2 font-medium text-gray-800 transition hover:bg-gray-300 dark:bg-gray-700 dark:text-gray-200 dark:hover:bg-gray-600">
            Cancel & Select Different Image
          </button>

          <button
            onClick={onProceed}
            className="flex-1 rounded-lg bg-red-600 px-4 py-2 font-medium text-white transition hover:bg-red-700">
            Upload Anyway (Will Be Blurred)
          </button>
        </div>

        {/* Preview Toggle */}
        <button
          onClick={() => setShowPreview(!showPreview)}
          className="mt-3 w-full text-xs text-gray-500 underline hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-300">
          {showPreview ? '🙈 Hide' : '👁️ Show'} Preview (at your own discretion)
        </button>
      </div>
    </div>
  );
}
