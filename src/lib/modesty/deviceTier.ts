/**
 * Device profiling for Amanah client-side modesty.
 * Single YOLO gender detector only (female → blur). No 2-stage classifier path.
 */

export type DeviceTier = 'low' | 'high';

export interface ModelTierConfig {
  tier: DeviceTier;
  yoloModelPath: string;
  imgSize: number;
  sampleIntervalMs: number;
  frameSkip: number;
  isSingleStage: true;
}

/** Kept for UI / debug; model path is always the single-stage YOLO. */
export function getDeviceTier(): DeviceTier {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return 'low';
  }

  const isMobile =
    /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent || '') ||
    (typeof window !== 'undefined' && window.innerWidth <= 768);

  if (isMobile) return 'low';

  const cores = navigator.hardwareConcurrency || 4;
  if (cores <= 4) return 'low';

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const memory = (navigator as any).deviceMemory;
  if (typeof memory === 'number' && memory <= 4) return 'low';

  return 'high';
}

export function getModelTierConfig(explicitTier?: DeviceTier): ModelTierConfig {
  const tier = explicitTier || getDeviceTier();
  // High devices scan a bit more often; same YOLO weights for everyone.
  const sampleIntervalMs = tier === 'high' ? 200 : 280;
  const frameSkip = tier === 'high' ? 2 : 4;

  return {
    tier,
    yoloModelPath: process.env.NEXT_PUBLIC_YOLO_MODEL_PATH || '/models/yolo11n/model.onnx',
    imgSize: 320,
    sampleIntervalMs,
    frameSkip,
    isSingleStage: true,
  };
}
