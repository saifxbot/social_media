'use client';

/* eslint-disable no-console */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { getDeviceTier, getModelTierConfig, type DeviceTier } from '@/lib/modesty/deviceTier';
import { loadDetectionModel, detectPersons, type PersonDetection } from '@/lib/modesty/personDetection';
import { modestyDebugLog } from '@/lib/modesty/modestyDebug';

export interface RuntimeBlurBox {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  confidence: number;
  timestamp: number;
}

export interface UseRuntimeVideoModestyOptions {
  enabled?: boolean;
  tier?: DeviceTier;
}

export interface UseRuntimeVideoModestyResult {
  blurBoxes: RuntimeBlurBox[];
  isLoadingModels: boolean;
  isModelReady: boolean;
  isActive: boolean;
  tier: DeviceTier;
  enabled: boolean;
  setEnabled: (enabled: boolean) => void;
  toggleFilter: () => void;
}

/**
 * Real-time playback blur: single YOLO gender model (female → overlay blur).
 */
export function useRuntimeVideoModesty(
  videoRef: React.RefObject<HTMLVideoElement | null>,
  options: UseRuntimeVideoModestyOptions = {},
): UseRuntimeVideoModestyResult {
  const [enabled, setEnabled] = useState(options.enabled ?? true);
  const [tier, setTier] = useState<DeviceTier>('low');
  const [isLoadingModels, setIsLoadingModels] = useState(false);
  const [isModelReady, setIsModelReady] = useState(false);
  const [blurBoxes, setBlurBoxes] = useState<RuntimeBlurBox[]>([]);
  const isScanningRef = useRef(false);
  const intervalIdRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const scanCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const lastSkipLogAtRef = useRef(0);

  useEffect(() => {
    let isMounted = true;
    const resolvedTier = options.tier || getDeviceTier();
    setTier(resolvedTier);

    async function initModels() {
      setIsLoadingModels(true);
      try {
        const config = getModelTierConfig(resolvedTier);
        await loadDetectionModel(config.yoloModelPath);

        if (isMounted) {
          setIsModelReady(true);
          console.log(`[RuntimeModesty] YOLO ready (${resolvedTier} scan rate)`);
          modestyDebugLog('[RuntimeModesty] init', {
            tier: resolvedTier,
            yoloModelPath: config.yoloModelPath,
            imgSize: config.imgSize,
            sampleIntervalMs: config.sampleIntervalMs,
            singleStage: true,
          });
        }
      } catch (err) {
        console.warn('[RuntimeModesty] Failed to initialize runtime models:', err);
        modestyDebugLog('[RuntimeModesty] init failed', { error: String(err) });
      } finally {
        if (isMounted) {
          setIsLoadingModels(false);
        }
      }
    }

    initModels();

    return () => {
      isMounted = false;
    };
  }, [options.tier]);

  // 2. Perform Single Video Frame Scan
  const scanCurrentFrame = useCallback(async () => {
    const video = videoRef.current;
    if (!video || video.paused || video.ended || video.readyState < 2 || !isModelReady || isScanningRef.current) {
      const now = Date.now();
      if (now - lastSkipLogAtRef.current > 1000) {
        lastSkipLogAtRef.current = now;
        modestyDebugLog('[RuntimeModesty] scan skipped', {
          hasVideo: !!video,
          paused: video?.paused,
          ended: video?.ended,
          readyState: video?.readyState,
          isModelReady,
          alreadyScanning: isScanningRef.current,
        });
      }
      return;
    }

    const { videoWidth, videoHeight } = video;
    if (videoWidth === 0 || videoHeight === 0) {
      modestyDebugLog('[RuntimeModesty] scan skipped', { reason: 'zero video dimensions' });
      return;
    }

    isScanningRef.current = true;
    const scanStarted = performance.now();

    try {
      // Use internal sampling canvas
      if (!scanCanvasRef.current) {
        scanCanvasRef.current = document.createElement('canvas');
      }
      const canvas = scanCanvasRef.current;
      const config = getModelTierConfig(tier);

      canvas.width = config.imgSize;
      canvas.height = config.imgSize;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) {
        modestyDebugLog('[RuntimeModesty] scan skipped', { reason: 'no 2d context' });
        return;
      }

      // Draw downscaled frame
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

      const detections: PersonDetection[] = await detectPersons(canvas);
      const now = performance.now();
      const newBoxes: RuntimeBlurBox[] = [];
      const scaleX = videoWidth / canvas.width;
      const scaleY = videoHeight / canvas.height;

      for (const det of detections) {
        if (det.gender !== 'female') continue;
        newBoxes.push({
          x1: det.bbox[0] * scaleX,
          y1: det.bbox[1] * scaleY,
          x2: det.bbox[2] * scaleX,
          y2: det.bbox[3] * scaleY,
          confidence: det.confidence,
          timestamp: now,
        });
      }

      modestyDebugLog('[RuntimeModesty] scan', {
        tier,
        singleStage: true,
        video: {
          w: videoWidth,
          h: videoHeight,
          t: +video.currentTime.toFixed(2),
          paused: video.paused,
        },
        canvas: { w: canvas.width, h: canvas.height },
        detectionCount: detections.length,
        detections: detections.map((d) => ({
          gender: d.gender,
          conf: +d.confidence.toFixed(3),
          bbox: d.bbox.map((n) => +n.toFixed(1)),
        })),
        blurBoxCount: newBoxes.length,
        ms: +(performance.now() - scanStarted).toFixed(1),
      });

      setBlurBoxes(newBoxes);
    } catch (scanErr) {
      console.warn('[RuntimeModesty] Scan error:', scanErr);
      modestyDebugLog('[RuntimeModesty] scan error', { error: String(scanErr) });
    } finally {
      isScanningRef.current = false;
    }
  }, [videoRef, isModelReady, tier]);

  // 3. Playback Interval Loop
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !enabled || !isModelReady) {
      modestyDebugLog('[RuntimeModesty] loop idle', {
        hasVideo: !!video,
        enabled,
        isModelReady,
      });
      setBlurBoxes([]);
      if (intervalIdRef.current) {
        clearInterval(intervalIdRef.current);
        intervalIdRef.current = null;
      }
      return undefined;
    }

    const config = getModelTierConfig(tier);
    modestyDebugLog('[RuntimeModesty] loop armed', {
      enabled,
      isModelReady,
      tier,
      intervalMs: config.sampleIntervalMs,
      videoPaused: video.paused,
    });

    const startScanning = () => {
      modestyDebugLog('[RuntimeModesty] loop start', { intervalMs: config.sampleIntervalMs });
      if (intervalIdRef.current) clearInterval(intervalIdRef.current);
      // Run immediately then periodically
      scanCurrentFrame();
      intervalIdRef.current = setInterval(scanCurrentFrame, config.sampleIntervalMs);
    };

    const stopScanning = () => {
      modestyDebugLog('[RuntimeModesty] loop stop');
      if (intervalIdRef.current) {
        clearInterval(intervalIdRef.current);
        intervalIdRef.current = null;
      }
      setBlurBoxes([]);
    };

    const handleSeeking = () => {
      // Clear previous boxes on seek to prevent stale positioning
      setBlurBoxes([]);
    };

    video.addEventListener('play', startScanning);
    video.addEventListener('pause', stopScanning);
    video.addEventListener('ended', stopScanning);
    video.addEventListener('seeking', handleSeeking);
    video.addEventListener('seeked', scanCurrentFrame);

    if (!video.paused && !video.ended) {
      startScanning();
    }

    return () => {
      video.removeEventListener('play', startScanning);
      video.removeEventListener('pause', stopScanning);
      video.removeEventListener('ended', stopScanning);
      video.removeEventListener('seeking', handleSeeking);
      video.removeEventListener('seeked', scanCurrentFrame);
      if (intervalIdRef.current) {
        clearInterval(intervalIdRef.current);
        intervalIdRef.current = null;
      }
    };
  }, [videoRef, enabled, isModelReady, tier, scanCurrentFrame]);

  const toggleFilter = useCallback(() => {
    setEnabled((prev) => {
      const next = !prev;
      modestyDebugLog('[RuntimeModesty] filter toggled', { enabled: next });
      return next;
    });
  }, []);

  return {
    blurBoxes,
    isLoadingModels,
    isModelReady,
    isActive: enabled && blurBoxes.length > 0,
    tier,
    enabled,
    setEnabled,
    toggleFilter,
  };
}
