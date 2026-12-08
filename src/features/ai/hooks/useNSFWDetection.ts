'use client';

import { useState, useRef, useCallback } from 'react';
import { blurImageClient } from '@/lib/blurImageClient';

interface NSFWPrediction {
  className: string;
  probability: number;
}

interface DetectionResult {
  allowed: boolean;
  flagged: boolean;
  predictions?: NSFWPrediction[];
  blurredFile?: File; // Blurred version of the image (if flagged)
  error?: string;
}

/**
 * Client-side NSFW detection using nsfwjs
 * Provides instant feedback to users before upload
 * Server-side enforcement still applies (cannot be bypassed)
 */
export function useNSFWDetection() {
  const [isLoading, setIsLoading] = useState(false);
  const modelRef = useRef<any>(null);

  const loadModel = useCallback(async () => {
    if (modelRef.current) return modelRef.current;

    try {
      // Dynamic import to avoid SSR issues
      const nsfwjs = await import('nsfwjs');

      console.log('[NSFW Client] Loading model...');
      const startTime = Date.now();

      // Load model with default settings
      modelRef.current = await nsfwjs.load();

      const loadTime = Date.now() - startTime;
      console.log(`[NSFW Client] Model loaded in ${loadTime}ms`);

      return modelRef.current;
    } catch (error) {
      console.error('[NSFW Client] Failed to load model:', error);
      throw error;
    }
  }, []);

  /**
   * Check image for NSFW content
   * @param file - Image file to check
   * @param threshold - NSFW probability threshold (0-1), default 0.6
   * @returns Detection result with allowed flag
   */
  const checkImage = useCallback(
    async (file: File, threshold: number = 0.6): Promise<DetectionResult> => {
      setIsLoading(true);

      try {
        // Load model if not already loaded
        const model = await loadModel();

        // Create image element from file
        const img = document.createElement('img');
        const imageUrl = URL.createObjectURL(file);

        await new Promise<void>((resolve, reject) => {
          img.onload = () => resolve();
          img.onerror = reject;
          img.src = imageUrl;
        });

        // Classify image
        console.log('[NSFW Client] Classifying image...');
        const startTime = Date.now();
        const predictions: NSFWPrediction[] = await model.classify(img);
        const classifyTime = Date.now() - startTime;

        // Clean up
        URL.revokeObjectURL(imageUrl);

        console.log(`[NSFW Client] Classification completed in ${classifyTime}ms`);
        console.log('[NSFW Client] Predictions:', predictions);

        // Check if flagged as NSFW
        // Categories: Porn, Hentai, Sexy are considered NSFW
        const nsfwCategories = ['Porn', 'Hentai', 'Sexy'];
        const nsfwPrediction = predictions.find(
          (p) => nsfwCategories.includes(p.className) && p.probability > threshold,
        );

        const flagged = !!nsfwPrediction;

        // If flagged, generate blurred version
        let blurredFile: File | undefined;
        if (flagged) {
          console.log(
            `[NSFW Client] ⚠️  Image flagged: ${nsfwPrediction!.className} (${(
              nsfwPrediction!.probability * 100
            ).toFixed(1)}%)`,
          );

          // Generate blurred version on client-side
          console.log('[NSFW Client] Generating blurred version...');
          try {
            blurredFile = await blurImageClient(file, 50);
            console.log('[NSFW Client] Blurred version created successfully');
          } catch (blurError) {
            console.error('[NSFW Client] Failed to create blurred version:', blurError);
          }
        } else {
          console.log('[NSFW Client] ✅ Image appears safe');
        }

        setIsLoading(false);

        return {
          allowed: !flagged, // Will ask user if flagged
          flagged,
          predictions,
          blurredFile, // Include blurred version if created
        };
      } catch (error) {
        console.error('[NSFW Client] Detection failed:', error);
        setIsLoading(false);

        // Fail-open: If detection fails, allow upload (server will check)
        return {
          allowed: true,
          flagged: false,
          error: error instanceof Error ? error.message : 'Detection failed',
        };
      }
    },
    [loadModel],
  );

  /**
   * Pre-warm the model (optional, improves UX)
   * Call this on component mount to load model in background
   */
  const warmupModel = useCallback(async () => {
    try {
      await loadModel();
    } catch (error) {
      console.error('[NSFW Client] Model warmup failed:', error);
    }
  }, [loadModel]);

  return {
    checkImage,
    warmupModel,
    isLoading,
    isModelLoaded: !!modelRef.current,
  };
}
