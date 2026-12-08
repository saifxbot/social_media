/**
 * Geometric full-body blur + keyframe interpolation for YOLO female targets.
 */

export interface BlurTarget {
  bbox: [number, number, number, number]; // [x1, y1, x2, y2]
  area: 'full';
  modestyClass: 'female';
  confidence: number;
}

export interface VideoBlurKeyframe {
  timestamp: number;
  targets: BlurTarget[];
}

const DEFAULT_BLUR_AMOUNT = 36; // px

function calculateBboxIoU(box1: [number, number, number, number], box2: [number, number, number, number]): number {
  const intersectX1 = Math.max(box1[0], box2[0]);
  const intersectY1 = Math.max(box1[1], box2[1]);
  const intersectX2 = Math.min(box1[2], box2[2]);
  const intersectY2 = Math.min(box1[3], box2[3]);

  const intersectArea = Math.max(0, intersectX2 - intersectX1) * Math.max(0, intersectY2 - intersectY1);
  const box1Area = Math.max(0, box1[2] - box1[0]) * Math.max(0, box1[3] - box1[1]);
  const box2Area = Math.max(0, box2[2] - box2[0]) * Math.max(0, box2[3] - box2[1]);
  const unionArea = box1Area + box2Area - intersectArea;

  return unionArea > 0 ? intersectArea / unionArea : 0;
}

export function getInterpolatedBlurTargets(
  keyframes: VideoBlurKeyframe[],
  currentTime: number,
  maxGapSeconds = 3.0,
): BlurTarget[] {
  if (!keyframes || keyframes.length === 0) return [];

  let prevFrame: VideoBlurKeyframe | null = null;
  let nextFrame: VideoBlurKeyframe | null = null;

  for (let i = 0; i < keyframes.length; i += 1) {
    const kf = keyframes[i];
    if (Math.abs(kf.timestamp - currentTime) < 0.05) {
      return kf.targets;
    }
    if (kf.timestamp <= currentTime) {
      prevFrame = kf;
    } else if (kf.timestamp > currentTime && !nextFrame) {
      nextFrame = kf;
      break;
    }
  }

  if (!prevFrame && nextFrame) {
    return nextFrame.timestamp - currentTime <= maxGapSeconds ? nextFrame.targets : [];
  }
  if (prevFrame && !nextFrame) {
    return currentTime - prevFrame.timestamp <= maxGapSeconds ? prevFrame.targets : [];
  }
  if (!prevFrame || !nextFrame) return [];

  const timeDelta = nextFrame.timestamp - prevFrame.timestamp;
  if (timeDelta > maxGapSeconds * 2) {
    return currentTime - prevFrame.timestamp < nextFrame.timestamp - currentTime
      ? prevFrame.targets
      : nextFrame.targets;
  }

  const ratio = (currentTime - prevFrame.timestamp) / timeDelta;
  const interpolated: BlurTarget[] = [];
  const usedNextIndices = new Set<number>();

  for (const prevTarget of prevFrame.targets) {
    let bestMatchIdx = -1;
    let bestIoU = 0.15;

    for (let j = 0; j < nextFrame.targets.length; j += 1) {
      if (usedNextIndices.has(j)) continue;
      const nextTarget = nextFrame.targets[j];
      const iou = calculateBboxIoU(prevTarget.bbox, nextTarget.bbox);
      if (iou > bestIoU) {
        bestIoU = iou;
        bestMatchIdx = j;
      }
    }

    if (bestMatchIdx >= 0) {
      usedNextIndices.add(bestMatchIdx);
      const nextTarget = nextFrame.targets[bestMatchIdx];
      interpolated.push({
        area: 'full',
        modestyClass: 'female',
        confidence: prevTarget.confidence * (1 - ratio) + nextTarget.confidence * ratio,
        bbox: [
          prevTarget.bbox[0] + (nextTarget.bbox[0] - prevTarget.bbox[0]) * ratio,
          prevTarget.bbox[1] + (nextTarget.bbox[1] - prevTarget.bbox[1]) * ratio,
          prevTarget.bbox[2] + (nextTarget.bbox[2] - prevTarget.bbox[2]) * ratio,
          prevTarget.bbox[3] + (nextTarget.bbox[3] - prevTarget.bbox[3]) * ratio,
        ],
      });
    } else {
      interpolated.push(prevTarget);
    }
  }

  for (let j = 0; j < nextFrame.targets.length; j += 1) {
    if (!usedNextIndices.has(j)) {
      interpolated.push(nextFrame.targets[j]);
    }
  }

  return interpolated;
}

export function applyModestyBlurToCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  targets: BlurTarget[],
): void {
  if (!targets || targets.length === 0) return;

  const tempCanvas = document.createElement('canvas');
  tempCanvas.width = width;
  tempCanvas.height = height;
  const tempCtx = tempCanvas.getContext('2d', { willReadFrequently: true });
  if (!tempCtx) return;

  tempCtx.filter = `blur(${DEFAULT_BLUR_AMOUNT}px)`;
  tempCtx.drawImage(ctx.canvas, 0, 0, width, height);

  for (const target of targets) {
    const [rawX1, rawY1, rawX2, rawY2] = target.bbox;
    const padX = Math.round((rawX2 - rawX1) * 0.05);
    const padY = Math.round((rawY2 - rawY1) * 0.05);

    const x1 = Math.max(0, rawX1 - padX);
    const y1 = Math.max(0, rawY1 - padY);
    const x2 = Math.min(width, rawX2 + padX);
    const y2 = Math.min(height, rawY2 + padY);

    const boxWidth = Math.max(1, x2 - x1);
    const boxHeight = Math.max(1, y2 - y1);

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x1, y1, boxWidth, boxHeight, 20);
    ctx.clip();
    ctx.drawImage(tempCanvas, 0, 0, width, height);
    ctx.restore();
  }
}
