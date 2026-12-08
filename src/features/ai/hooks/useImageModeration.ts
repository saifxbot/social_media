'use client';

import { useState, useEffect } from 'react';
import * as nsfwjs from 'nsfwjs';

let model: any = null;
let modelLoading = false;

export interface ModerationResult {
  isNSFW: boolean;
  category: string;
  confidence: number;
  allScores: Record<string, number>;
}

/**
 * Client-side NSFW detection hook using NSFWJS
 * Model loads on first use (4.2MB, ~1-2 seconds)
 * Subsequent checks are fast (~100-200ms)
 */
export function useImageModeration() {
  const [isModelReady, setIsModelReady] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    if (!model && !modelLoading) {
      modelLoading = true;

      console.log('[Client NSFW] Loading NSFWJS model...');

      nsfwjs
        .load('MobileNetV2Mid')
        .then((m) => {
          model = m;
          setIsModelReady(true);
          console.log('[Client NSFW] Model loaded successfully');
        })
        .catch((err) => {
          console.error('[Client NSFW] Model load failed:', err);
          setLoadError(err.message);
          // Fail open - allow uploads if model fails
          setIsModelReady(true);
        })
        .finally(() => {
          modelLoading = false;
        });
    } else if (model) {
      setIsModelReady(true);
    }
  }, []);

  const checkImage = async (file: File): Promise<ModerationResult | null> => {
    if (!model) {
      console.warn('[Client NSFW] Model not loaded, skipping client-side check');
      return null; // Fail open - server will catch it
    }

    try {
      // Create image element from file
      const img = document.createElement('img');
      const url = URL.createObjectURL(file);

      await new Promise((resolve, reject) => {
        img.onload = resolve;
        img.onerror = reject;
        img.src = url;
      });

      // Run classification
      const predictions = await model.classify(img);

      // Clean up
      URL.revokeObjectURL(url);

      // Parse results
      const topPrediction = predictions[0];
      const nsfwCategories = ['porn', 'hentai', 'sexy'];
      const isNSFW = nsfwCategories.includes(topPrediction.className);

      const allScores: Record<string, number> = {};
      predictions.forEach((p: any) => {
        allScores[p.className] = p.probability;
      });

      console.log(
        `[Client NSFW] Detection: ${topPrediction.className} (${(topPrediction.probability * 100).toFixed(1)}%)`,
      );

      return {
        isNSFW,
        category: topPrediction.className,
        confidence: topPrediction.probability,
        allScores,
      };
    } catch (error) {
      console.error('[Client NSFW] Classification failed:', error);
      return null; // Fail open - allow upload
    }
  };

  return {
    isModelReady,
    loadError,
    checkImage,
  };
}
