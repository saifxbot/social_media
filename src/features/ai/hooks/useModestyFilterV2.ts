/* eslint-disable */
import { useState, useCallback } from 'react';

export interface ModestyFilterResultV2 {
  file: File | Blob;
  isModified: boolean;
  isBlocked?: boolean;
  reason?: string;
  debug?: {
    detections: any[];
    classifications: any[];
    decision: any;
  };
}

/**
 * YOLO-only modesty filter: detect females and blur full body.
 * Never rejects/blocks — input → blur (if needed) → output.
 */
export function useModestyFilterV2() {
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const processImage = useCallback(async (file: File): Promise<ModestyFilterResultV2> => {
    setIsProcessing(true);
    setError(null);

    try {
      const [{ loadDetectionModel, detectPersons }, { applyModestyBlurToCanvas }] = await Promise.all([
        import('@/lib/modesty/personDetection'),
        import('@/lib/modesty/applyModestyBlur'),
      ]);

      await loadDetectionModel('low');

      const img = await createImageElement(file);
      const detections = await detectPersons(img);
      const females = detections.filter((d) => d.gender === 'female');

      if (females.length === 0) {
        setIsProcessing(false);
        return {
          file,
          isModified: false,
          reason: 'No females detected',
          debug: {
            detections,
            classifications: [],
            decision: { action: 'ALLOW', reason: 'No females detected' },
          },
        };
      }

      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Could not get canvas context');
      ctx.drawImage(img, 0, 0);

      applyModestyBlurToCanvas(
        ctx,
        canvas.width,
        canvas.height,
        females.map((d) => ({
          bbox: d.bbox,
          area: 'full' as const,
          modestyClass: 'female' as const,
          confidence: d.confidence,
        })),
      );

      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Failed to encode blurred image'))), 'image/jpeg', 0.92);
      });

      setIsProcessing(false);
      return {
        file: blob,
        isModified: true,
        reason: `Blurred ${females.length} female detection(s)`,
        debug: {
          detections,
          classifications: [],
          decision: { action: 'BLUR', reason: `Blurred ${females.length} female detection(s)` },
        },
      };
    } catch (err) {
      console.error('[Modesty] Processing failed:', err);
      setError(err instanceof Error ? err.message : 'Unknown error');
      setIsProcessing(false);

      return {
        file,
        isModified: false,
        reason: 'Processing failed (fail-open safety)',
        debug: {
          detections: [],
          classifications: [],
          decision: { action: 'ALLOW', reason: 'Error: fail-open' },
        },
      };
    }
  }, []);

  return {
    processImage,
    isProcessing,
    error,
  };
}

async function createImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load image'));
    img.src = URL.createObjectURL(file);
  });
}
