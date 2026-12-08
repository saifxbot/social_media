'use client';

/* eslint-disable no-console */

import { useState, useRef, useCallback, useEffect } from 'react';
import { moderateVideoWithAdaptiveSampling, VideoModerationResult } from '@/lib/modesty/videoModeration';
import { exportBlurredVideo } from '@/lib/modesty/videoExport';

export type ModestyStatus = 'IDLE' | 'SCANNING' | 'BLURRING' | 'READY' | 'BLOCKED' | 'ERROR';

export interface ProcessVideoResult {
  file: File;
  isBlurred: boolean;
  decision: 'ALLOW' | 'BLUR' | 'BLOCK' | 'UNSCANNED';
  reason: string;
}

export function useVideoModesty() {
  const [status, setStatus] = useState<ModestyStatus>('IDLE');
  const [progress, setProgress] = useState<number>(0);
  const [stage, setStage] = useState<string>('');
  const [decision, setDecision] = useState<'ALLOW' | 'BLUR' | 'BLOCK' | 'UNSCANNED' | null>(null);
  const [reason, setReason] = useState<string>('');
  const [isBlurred, setIsBlurred] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [secondsSinceUpdate, setSecondsSinceUpdate] = useState(0);
  const timingRef = useRef({ started: 0, updated: 0 });

  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => () => { abortControllerRef.current?.abort(); }, []);
  useEffect(() => {
    if (status !== 'SCANNING' && status !== 'BLURRING') return;
    const timer = setInterval(() => {
      const now = Date.now();
      setElapsedSeconds(Math.floor((now - timingRef.current.started) / 1000));
      setSecondsSinceUpdate(Math.floor((now - timingRef.current.updated) / 1000));
    }, 1000);
    return () => clearInterval(timer);
  }, [status]);

  const cancel = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setStatus('IDLE');
    setProgress(0);
    setStage('');
  }, []);

  const reset = useCallback(() => {
    cancel();
    setDecision(null);
    setReason('');
    setIsBlurred(false);
    setError(null);
    setStatus('IDLE');
    setProgress(0);
    setStage('');
  }, [cancel]);

  const processVideo = useCallback(
    async (rawFile: File): Promise<ProcessVideoResult> => {
      reset();
      setStatus('SCANNING');
      setProgress(5);
      setStage('Initializing modesty scan...');

      const abortController = new AbortController();
      abortControllerRef.current = abortController;
      timingRef.current = { started: Date.now(), updated: Date.now() };
      setElapsedSeconds(0);
      setSecondsSinceUpdate(0);
      let lastProgressUpdate = 0;
      const reportProgress = (value: number, currentStage: string) => {
        if (abortController.signal.aborted) return;
        timingRef.current.updated = Date.now();
        if (Date.now() - lastProgressUpdate < 250 && value < 100) return;
        lastProgressUpdate = Date.now();
        setProgress(value);
        setStage(currentStage);
      };

      try {
        // Stage 1: Multi-frame adaptive scan
        const scanResult: VideoModerationResult = await moderateVideoWithAdaptiveSampling(
          rawFile,
          (scanProgress, currentStage) => {
            // Map scan progress to 0-50% overall
            reportProgress(Math.round(scanProgress * 0.5), currentStage);
          },
          abortController.signal,
        );
        abortController.signal.throwIfAborted();

        setDecision(scanResult.decision);
        setReason(scanResult.reason);

        if (scanResult.decision === 'BLOCK') {
          setStatus('BLOCKED');
          setError(scanResult.reason);
          return {
            file: rawFile,
            isBlurred: false,
            decision: 'BLOCK',
            reason: scanResult.reason,
          };
        }

        if (scanResult.decision === 'BLUR' && scanResult.blurKeyframes.length > 0) {
          // Stage 2: Re-encode video with burned-in blur
          setStatus('BLURRING');
          setStage('Applying privacy blur to video...');

          const sanitizedFile = await exportBlurredVideo(
            rawFile,
            scanResult.blurKeyframes,
            (exportProgress, currentStage) => {
              // Map export progress to 50-100% overall
              reportProgress(50 + Math.round(exportProgress * 0.5), currentStage);
            },
            abortController.signal,
          );
          abortController.signal.throwIfAborted();

          setIsBlurred(true);
          setStatus('READY');
          setProgress(100);
          setStage('Modesty processing complete');

          return {
            file: sanitizedFile,
            isBlurred: true,
            decision: 'BLUR',
            reason: scanResult.reason,
          };
        }

        // Modest as-is (ALLOW)
        setIsBlurred(false);
        setStatus('READY');
        setProgress(100);
        setStage('Modesty verified');

        return {
          file: rawFile,
          isBlurred: false,
          decision: 'ALLOW',
          reason: scanResult.reason,
        };
      } catch (err) {
        if (abortController.signal.aborted) {
          throw err;
        }
        console.warn('[useVideoModesty] Scan failed, using fail-open fallback:', err);

        // Fail-open: Proceed with original file and mark as UNSCANNED
        setStatus('READY');
        setDecision('UNSCANNED');
        setIsBlurred(false);
        const fallbackReason = err instanceof Error ? err.message : 'Scanner unavailable';
        setReason(fallbackReason);

        return {
          file: rawFile,
          isBlurred: false,
          decision: 'UNSCANNED',
          reason: fallbackReason,
        };
      } finally {
        if (abortControllerRef.current === abortController) abortControllerRef.current = null;
      }
    },
    [reset],
  );

  return {
    status,
    progress,
    stage,
    decision,
    reason,
    isBlurred,
    error,
    elapsedSeconds,
    secondsSinceUpdate,
    processVideo,
    cancel,
    reset,
  };
}
