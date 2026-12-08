/**
 * Video Frame Extractor & Scene Change Detector
 * Extracts downscaled video frames (max 720p) and calculates RGB histogram correlations.
 */

export interface VideoMetadata {
  duration: number;
  width: number;
  height: number;
  scaledWidth: number;
  scaledHeight: number;
}

export interface ExtractedFrame {
  timestamp: number;
  canvas: HTMLCanvasElement;
  histogram: Float32Array;
}

const MAX_DIMENSION = 720;
const HISTOGRAM_BINS = 32; // 32 bins per channel = 96 bins total

/**
 * Loads video element and retrieves dimensions scaled down to max 720p
 */
export async function createVideoElementFromFile(file: File | Blob, signal?: AbortSignal): Promise<{
  video: HTMLVideoElement;
  metadata: VideoMetadata;
  cleanup: () => void;
}> {
  if (typeof window === 'undefined') {
    throw new Error('Video frame extractor can only run in a browser environment');
  }
  signal?.throwIfAborted();

  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  video.style.cssText =
    'position:fixed;top:-99999px;left:-99999px;width:640px;height:360px;opacity:0;pointer-events:none;';
  document.body.appendChild(video);

  const videoUrl = URL.createObjectURL(file);
  video.src = videoUrl;
  const cleanup = () => {
    video.pause();
    video.parentNode?.removeChild(video);
    video.removeAttribute('src');
    video.load();
    URL.revokeObjectURL(videoUrl);
  };

  await new Promise<void>((resolve, reject) => {
    const removeListeners = () => {
      video.removeEventListener('loadeddata', handleLoaded);
      video.removeEventListener('canplay', handleLoaded);
      video.removeEventListener('loadedmetadata', handleLoaded);
      video.removeEventListener('error', handleError);
      signal?.removeEventListener('abort', handleAbort);
    };
    const handleLoaded = () => {
      removeListeners();
      resolve();
    };

    const handleError = () => {
      removeListeners();
      reject(new Error('Failed to load video metadata'));
    };
    const handleAbort = () => {
      removeListeners();
      reject(signal?.reason ?? new Error('Video processing cancelled'));
    };

    if (video.readyState >= 2) {
      resolve();
      return;
    }

    video.addEventListener('loadeddata', handleLoaded, { once: true });
    video.addEventListener('canplay', handleLoaded, { once: true });
    video.addEventListener('loadedmetadata', handleLoaded, { once: true });
    video.addEventListener('error', handleError, { once: true });
    signal?.addEventListener('abort', handleAbort, { once: true });
    if (signal?.aborted) handleAbort();
  }).catch((error) => { cleanup(); throw error; });

  const width = video.videoWidth || 1280;
  const height = video.videoHeight || 720;

  // Scale down to max 720p preserving aspect ratio
  let scaledWidth = width;
  let scaledHeight = height;

  if (width > MAX_DIMENSION || height > MAX_DIMENSION) {
    if (width >= height) {
      scaledWidth = MAX_DIMENSION;
      scaledHeight = Math.round((height / width) * MAX_DIMENSION);
    } else {
      scaledHeight = MAX_DIMENSION;
      scaledWidth = Math.round((width / height) * MAX_DIMENSION);
    }
  }

  // Ensure even dimensions
  scaledWidth = Math.max(2, scaledWidth - (scaledWidth % 2));
  scaledHeight = Math.max(2, scaledHeight - (scaledHeight % 2));

  const metadata: VideoMetadata = {
    duration: video.duration,
    width,
    height,
    scaledWidth,
    scaledHeight,
  };

  return { video, metadata, cleanup };
}

/**
 * Seeks to a specific timestamp in the video
 */
export async function seekVideoToTime(video: HTMLVideoElement, timeSeconds: number, signal?: AbortSignal): Promise<void> {
  signal?.throwIfAborted();
  const targetTime = Math.max(0, Math.min(video.duration, timeSeconds));
  const targetVideo = video;

  if (Math.abs(targetVideo.currentTime - targetTime) < 0.02) {
    return Promise.resolve();
  }

  return new Promise<void>((resolve, reject) => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const cleanup = () => {
      if (timer) clearTimeout(timer);
      targetVideo.removeEventListener('seeked', onDone);
      targetVideo.removeEventListener('error', onDone);
      signal?.removeEventListener('abort', onAbort);
    };
    const onAbort = () => {
      cleanup();
      reject(signal?.reason ?? new Error('Video processing cancelled'));
    };

    function onDone(event: Event) {
      cleanup();
      if (event.type === 'error') {
        reject(new Error(`Failed to seek video to ${targetTime}s`));
      } else {
        resolve();
      }
    }

    timer = setTimeout(() => {
      cleanup();
      resolve(); // Fail-open: don't hang if seeked fails to fire on weird frames
    }, 600);

    targetVideo.addEventListener('seeked', onDone, { once: true });
    targetVideo.addEventListener('error', onDone, { once: true });
    signal?.addEventListener('abort', onAbort, { once: true });
    targetVideo.currentTime = targetTime;
  });
}

/**
 * Computes an RGB histogram for a canvas frame
 */
export function calculateHistogram(ctx: CanvasRenderingContext2D, width: number, height: number): Float32Array {
  const imageData = ctx.getImageData(0, 0, width, height);
  const { data } = imageData;
  const totalPixels = width * height;

  // 3 channels * HISTOGRAM_BINS
  const histogram = new Float32Array(3 * HISTOGRAM_BINS);
  const binSize = 256 / HISTOGRAM_BINS;

  for (let i = 0; i < data.length; i += 4) {
    const rBin = Math.min(HISTOGRAM_BINS - 1, Math.floor(data[i] / binSize));
    const gBin = Math.min(HISTOGRAM_BINS - 1, Math.floor(data[i + 1] / binSize));
    const bBin = Math.min(HISTOGRAM_BINS - 1, Math.floor(data[i + 2] / binSize));

    histogram[rBin] += 1;
    histogram[HISTOGRAM_BINS + gBin] += 1;
    histogram[2 * HISTOGRAM_BINS + bBin] += 1;
  }

  // Normalize histogram to sum = 1 per channel
  for (let i = 0; i < histogram.length; i += 1) {
    histogram[i] /= totalPixels;
  }

  return histogram;
}

/**
 * Pearson correlation coefficient between two histograms (1.0 = identical, 0.0 = completely different)
 */
export function compareHistograms(hist1: Float32Array, hist2: Float32Array): number {
  if (hist1.length !== hist2.length) return 0;

  let sum1 = 0;
  let sum2 = 0;
  for (let i = 0; i < hist1.length; i += 1) {
    sum1 += hist1[i];
    sum2 += hist2[i];
  }

  const mean1 = sum1 / hist1.length;
  const mean2 = sum2 / hist2.length;

  let numerator = 0;
  let denom1 = 0;
  let denom2 = 0;

  for (let i = 0; i < hist1.length; i += 1) {
    const diff1 = hist1[i] - mean1;
    const diff2 = hist2[i] - mean2;
    numerator += diff1 * diff2;
    denom1 += diff1 * diff1;
    denom2 += diff2 * diff2;
  }

  const denominator = Math.sqrt(denom1 * denom2);
  if (denominator === 0) return 1.0;

  return Math.max(0, Math.min(1.0, numerator / denominator));
}
