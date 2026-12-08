/* eslint-disable */
import { getOrt } from './ortLoader';

export interface PersonDetection {
  bbox: [number, number, number, number]; // [x1, y1, x2, y2]
  confidence: number;
  gender?: 'female' | 'male';
  className?: 'female' | 'male';
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let detectionSession: any = null;
let loadedModelPath: string | null = null;

export type DetectionInput = HTMLImageElement | HTMLCanvasElement | HTMLVideoElement;

const TARGET_SIZE = 320;
const NUM_DETECTIONS = 2100;

function getSourceDimensions(source: DetectionInput): { width: number; height: number } {
  if (typeof HTMLVideoElement !== 'undefined' && source instanceof HTMLVideoElement) {
    return {
      width: source.videoWidth || 640,
      height: source.videoHeight || 360,
    };
  }
  return {
    width: source.width || 640,
    height: source.height || 360,
  };
}

/**
 * Load the single YOLO gender model (female / male @ 320).
 * `tierOrPath` of `'low' | 'high'` both resolve to the same weights.
 */
export async function loadDetectionModel(tierOrPath?: string): Promise<void> {
  const modelPath =
    !tierOrPath || tierOrPath === 'low' || tierOrPath === 'high'
      ? process.env.NEXT_PUBLIC_YOLO_MODEL_PATH || '/models/yolo11n/model.onnx'
      : tierOrPath;

  if (detectionSession && loadedModelPath === modelPath) return;

  const ort = await getOrt();

  try {
    const isIsolated = typeof crossOriginIsolated !== 'undefined' && crossOriginIsolated;
    ort.env.wasm.numThreads = isIsolated ? 2 : 1;
    ort.env.wasm.simd = true;

    console.log('[Person Detection] Loading YOLO gender model from:', modelPath);

    detectionSession = await ort.InferenceSession.create(modelPath, {
      executionProviders: ['wasm'],
      graphOptimizationLevel: 'all',
    });
    loadedModelPath = modelPath;

    console.log('[Person Detection] YOLO gender model loaded successfully');
  } catch (wasmErr) {
    console.warn('[Person Detection] WASM init failed, falling back to single-threaded:', wasmErr);
    try {
      ort.env.wasm.numThreads = 1;
      ort.env.wasm.simd = false;

      detectionSession = await ort.InferenceSession.create(modelPath, {
        executionProviders: ['wasm'],
      });
      loadedModelPath = modelPath;
      console.log('[Person Detection] YOLO gender model loaded via fallback WASM');
    } catch (error) {
      console.error('[Person Detection] Failed to load model:', error);
      throw new Error(`Failed to load YOLO model: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }
}

export function isDetectionModelLoaded(): boolean {
  return detectionSession !== null;
}

/** @deprecated Always true — only the single-stage YOLO path remains. */
export function isSingleStageDetection(): boolean {
  return true;
}

export async function detectPersons(source: DetectionInput): Promise<PersonDetection[]> {
  if (!detectionSession) {
    throw new Error('Detection model not loaded. Call loadDetectionModel() first.');
  }

  const { width, height } = getSourceDimensions(source);
  if (width <= 0 || height <= 0) return [];

  try {
    const inputTensor = await preprocessImage(source, TARGET_SIZE);
    const results = await detectionSession.run({ images: inputTensor });
    const outputTensor = results.output0 || results[Object.keys(results)[0]];
    const outputData = outputTensor.data as Float32Array;
    return postprocessDetections(outputData, width, height);
  } catch (error) {
    console.error('[Person Detection] Detection failed:', error);
    throw error;
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function preprocessImage(img: DetectionInput, targetSize: number): Promise<any> {
  const ort = await getOrt();
  const canvas = document.createElement('canvas');
  canvas.width = targetSize;
  canvas.height = targetSize;
  const ctx = canvas.getContext('2d')!;

  const { width, height } = getSourceDimensions(img);
  const scale = Math.min(targetSize / width, targetSize / height);
  const scaledWidth = width * scale;
  const scaledHeight = height * scale;
  const dx = (targetSize - scaledWidth) / 2;
  const dy = (targetSize - scaledHeight) / 2;

  ctx.fillStyle = '#727272';
  ctx.fillRect(0, 0, targetSize, targetSize);
  ctx.drawImage(img, dx, dy, scaledWidth, scaledHeight);

  const imageData = ctx.getImageData(0, 0, targetSize, targetSize);
  const float32Data = new Float32Array(3 * targetSize * targetSize);
  const plane = targetSize * targetSize;

  for (let i = 0; i < plane; i++) {
    float32Data[i] = imageData.data[i * 4] / 255.0;
    float32Data[plane + i] = imageData.data[i * 4 + 1] / 255.0;
    float32Data[2 * plane + i] = imageData.data[i * 4 + 2] / 255.0;
  }

  return new ort.Tensor('float32', float32Data, [1, 3, targetSize, targetSize]);
}

/** Decode YOLO output [1, 6, 2100] → female/male boxes */
function postprocessDetections(
  output: Float32Array,
  originalWidth: number,
  originalHeight: number,
): PersonDetection[] {
  const detections: PersonDetection[] = [];
  const confidenceThreshold = parseFloat(process.env.NEXT_PUBLIC_DETECTION_CONFIDENCE || '0.35');
  const scale = Math.min(TARGET_SIZE / originalWidth, TARGET_SIZE / originalHeight);
  const padX = (TARGET_SIZE - originalWidth * scale) / 2;
  const padY = (TARGET_SIZE - originalHeight * scale) / 2;
  const N = NUM_DETECTIONS;

  for (let i = 0; i < N; i++) {
    const scoreFemale = output[4 * N + i];
    const scoreMale = output[5 * N + i];
    const bestScore = Math.max(scoreFemale, scoreMale);
    if (bestScore <= confidenceThreshold) continue;

    const gender: 'female' | 'male' = scoreFemale >= scoreMale ? 'female' : 'male';
    const cx = output[i];
    const cy = output[N + i];
    const width = output[2 * N + i];
    const height = output[3 * N + i];

    const x1 = (cx - width / 2 - padX) / scale;
    const y1 = (cy - height / 2 - padY) / scale;
    const x2 = (cx + width / 2 - padX) / scale;
    const y2 = (cy + height / 2 - padY) / scale;

    detections.push({
      bbox: [
        Math.max(0, Math.min(originalWidth, x1)),
        Math.max(0, Math.min(originalHeight, y1)),
        Math.max(0, Math.min(originalWidth, x2)),
        Math.max(0, Math.min(originalHeight, y2)),
      ],
      confidence: bestScore,
      gender,
      className: gender,
    });
  }

  return applyNMS(detections, 0.45);
}

function applyNMS(detections: PersonDetection[], iouThreshold: number): PersonDetection[] {
  detections.sort((a, b) => b.confidence - a.confidence);
  const selected: PersonDetection[] = [];
  const maxPersons = parseInt(process.env.NEXT_PUBLIC_MAX_PERSONS_PER_IMAGE || '10');

  for (const detection of detections) {
    if (selected.every((s) => calculateIoU(detection.bbox, s.bbox) <= iouThreshold)) {
      selected.push(detection);
      if (selected.length >= maxPersons) break;
    }
  }

  return selected;
}

function calculateIoU(box1: number[], box2: number[]): number {
  const [x1_1, y1_1, x2_1, y2_1] = box1;
  const [x1_2, y1_2, x2_2, y2_2] = box2;
  const intersectArea =
    Math.max(0, Math.min(x2_1, x2_2) - Math.max(x1_1, x1_2)) *
    Math.max(0, Math.min(y2_1, y2_2) - Math.max(y1_1, y1_2));
  const unionArea = (x2_1 - x1_1) * (y2_1 - y1_1) + (x2_2 - x1_2) * (y2_2 - y1_2) - intersectArea;
  return unionArea > 0 ? intersectArea / unionArea : 0;
}
