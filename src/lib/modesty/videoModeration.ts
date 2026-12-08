/**
 * Multi-frame video moderation: single YOLO gender detector.
 * Female detections → full-body blur keyframes. Never BLOCK.
 */

/* eslint-disable no-await-in-loop */

import { loadDetectionModel, detectPersons } from './personDetection';
import {
  createVideoElementFromFile,
  seekVideoToTime,
  calculateHistogram,
  compareHistograms,
  VideoMetadata,
} from './videoFrameExtractor';
import type { BlurTarget, VideoBlurKeyframe } from './applyModestyBlur';
import { modestyDebugLog } from './modestyDebug';

export interface VideoModerationResult {
  decision: 'ALLOW' | 'BLUR' | 'BLOCK';
  reason: string;
  blurKeyframes: VideoBlurKeyframe[];
  metadata: VideoMetadata;
  scannedFrameCount: number;
  totalDurationSeconds: number;
}

export type ModerationProgressCallback = (progress: number, stage: string) => void;

const SPARSE_INTERVAL_SECONDS = 1.0;
const DENSE_FPS = 2;
const SCENE_CHANGE_THRESHOLD = 0.72;

function femaleBlurTargets(
  persons: Awaited<ReturnType<typeof detectPersons>>,
): BlurTarget[] {
  return persons
    .filter((p) => p.gender === 'female')
    .map((p) => ({
      bbox: p.bbox,
      area: 'full' as const,
      modestyClass: 'female' as const,
      confidence: p.confidence,
    }));
}

/**
 * Moderate video using adaptive two-pass sampling (YOLO only).
 */
export async function moderateVideoWithAdaptiveSampling(
  file: File | Blob,
  onProgress?: ModerationProgressCallback,
  signal?: AbortSignal,
): Promise<VideoModerationResult> {
  onProgress?.(5, 'Loading AI models...');

  await loadDetectionModel('low');

  if (signal?.aborted) {
    throw new Error('Video moderation aborted by user');
  }

  onProgress?.(15, 'Preparing video...');
  const { video, metadata, cleanup } = await createVideoElementFromFile(file, signal);

  try {
    const canvas = document.createElement('canvas');
    canvas.width = metadata.scaledWidth;
    canvas.height = metadata.scaledHeight;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('Could not create canvas 2D context');

    const duration = Math.max(0.5, metadata.duration);
    const keyframesMap = new Map<number, BlurTarget[]>();
    const sampledTimes = new Set<number>();
    const sensitiveScenes: { start: number; end: number }[] = [];

    onProgress?.(20, 'Screening video scenes...');

    let prevHistogram: Float32Array | null = null;
    let currentSceneStart = 0;
    let sceneHasSensitiveContent = false;
    let scannedFrames = 0;

    for (let time = 0; time < duration; time += SPARSE_INTERVAL_SECONDS) {
      if (signal?.aborted) throw new Error('Video moderation aborted by user');

      await seekVideoToTime(video, time, signal);
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      scannedFrames += 1;
      sampledTimes.add(time);

      const histogram = calculateHistogram(ctx, canvas.width, canvas.height);
      const isSceneChange = prevHistogram ? compareHistograms(prevHistogram, histogram) < SCENE_CHANGE_THRESHOLD : true;

      if (isSceneChange && time > 0) {
        if (sceneHasSensitiveContent) {
          sensitiveScenes.push({ start: currentSceneStart, end: time });
        }
        currentSceneStart = time;
        sceneHasSensitiveContent = false;
      }
      prevHistogram = histogram;

      const persons = await detectPersons(canvas);
      const frameTargets = femaleBlurTargets(persons);

      if (frameTargets.length > 0) {
        sceneHasSensitiveContent = true;
        keyframesMap.set(time, frameTargets);
      }

      modestyDebugLog('[VideoModeration] sparse frame', {
        time: +time.toFixed(2),
        personCount: persons.length,
        persons: persons.map((p) => ({
          gender: p.gender,
          conf: +p.confidence.toFixed(3),
        })),
        targetCount: frameTargets.length,
      });

      const sparseProgress = 20 + Math.round((time / duration) * 40);
      onProgress?.(sparseProgress, `Screening video scenes: ${scannedFrames} / ${Math.ceil(duration)} frames`);

      await new Promise<void>((resolve) => {
        setTimeout(resolve, 0);
      });
    }

    if (sceneHasSensitiveContent) {
      sensitiveScenes.push({ start: currentSceneStart, end: duration });
    }

    if (sensitiveScenes.length > 0) {
      onProgress?.(60, 'Analyzing sensitive scenes in detail...');
      const denseInterval = 1.0 / DENSE_FPS;

      for (let sIdx = 0; sIdx < sensitiveScenes.length; sIdx += 1) {
        const scene = sensitiveScenes[sIdx];

        for (let t = scene.start; t <= scene.end; t += denseInterval) {
          if (signal?.aborted) throw new Error('Video moderation aborted by user');

          if (!sampledTimes.has(t)) {
            await seekVideoToTime(video, t, signal);
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
            scannedFrames += 1;

            const persons = await detectPersons(canvas);
            const frameTargets = femaleBlurTargets(persons);

            if (frameTargets.length > 0) {
              keyframesMap.set(t, frameTargets);
            }

            modestyDebugLog('[VideoModeration] dense frame', {
              time: +t.toFixed(2),
              scene: sIdx + 1,
              personCount: persons.length,
              targetCount: frameTargets.length,
            });
          }

          const sceneProgress =
            60 +
            Math.round(((sIdx + (t - scene.start) / (scene.end - scene.start || 1)) / sensitiveScenes.length) * 35);
          onProgress?.(
            sceneProgress,
            `Analyzing sensitive scenes: ${sIdx + 1} / ${sensitiveScenes.length} (${scannedFrames} frames scanned)`,
          );

          await new Promise<void>((resolve) => {
            setTimeout(resolve, 0);
          });
        }
      }
    }

    const sortedKeyframes: VideoBlurKeyframe[] = Array.from(keyframesMap.entries())
      .map(([timestamp, targets]) => ({ timestamp, targets }))
      .sort((a, b) => a.timestamp - b.timestamp);

    const femaleCount = sortedKeyframes.reduce((n, kf) => n + kf.targets.length, 0);
    const overallDecision: 'ALLOW' | 'BLUR' = femaleCount > 0 ? 'BLUR' : 'ALLOW';
    const decisionReason =
      femaleCount > 0
        ? `Applied YOLO privacy blur (${femaleCount} female target(s) across ${sortedKeyframes.length} keyframe(s))`
        : 'No females detected';

    modestyDebugLog('[VideoModeration] decision', {
      decision: overallDecision,
      reason: decisionReason,
      scannedFrames,
      duration,
      keyframeCount: sortedKeyframes.length,
      sensitiveSceneCount: sensitiveScenes.length,
      femaleCount,
    });

    onProgress?.(100, 'Scan complete');

    return {
      decision: overallDecision,
      reason: decisionReason,
      blurKeyframes: sortedKeyframes,
      metadata,
      scannedFrameCount: scannedFrames,
      totalDurationSeconds: duration,
    };
  } finally {
    cleanup();
  }
}
