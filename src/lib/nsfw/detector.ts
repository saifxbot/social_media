import 'server-only';
import sharp from 'sharp';

let nsfwjsModule: typeof import('nsfwjs') | null = null;
let tf: typeof import('@tensorflow/tfjs') | null = null;

// Singleton pattern - model loaded once, reused forever
let detectorInstance: any | null = null;

/**
 * Initialize NSFW detector - Downloads model on first call (one-time)
 * After first download, loads from disk cache
 * NO API calls - Runs locally
 *
 * Using NSFWJS with MobileNetV2Mid - Same model as client-side
 * 93% accuracy on NSFW detection
 */
async function getDetector(): Promise<any> {
  if (!detectorInstance) {
    if (!nsfwjsModule) {
      console.log('[NSFW] Loading NSFWJS and TensorFlow modules...');
      // Use pure JS TF.js with CPU backend — no native binaries needed
      tf = await import('@tensorflow/tfjs');
      await import('@tensorflow/tfjs-backend-cpu');
      await tf.setBackend('cpu');
      await tf.ready();
      nsfwjsModule = await import('nsfwjs');
    }

    console.log('[NSFW] Loading NSFWJS model (one-time download ~4MB)...');
    const startTime = Date.now();

    // Load NSFWJS with TensorFlow CPU backend
    detectorInstance = await nsfwjsModule.load('MobileNetV2Mid');

    const loadTime = Date.now() - startTime;
    console.log(`[NSFW] NSFWJS model loaded and cached (${loadTime}ms)`);
  }
  return detectorInstance;
}

export interface NSFWDetectionResult {
  isNSFW: boolean;
  score: number; // 0-1 confidence
  label: 'nsfw' | 'normal';
}

/**
 * Detect NSFW content in image buffer
 * Runs 100% locally - NO external API call
 * @param imageBuffer - Image file buffer
 * @returns Detection result with score
 */
export async function detectNSFW(imageBuffer: Buffer): Promise<NSFWDetectionResult> {
  const startTime = Date.now();
  const detector = await getDetector();

  if (!tf) {
    tf = await import('@tensorflow/tfjs');
  }

  // Decode image to raw RGB pixels using sharp, then create a TF tensor
  // This replaces tfjs-node's decodeImage which required native bindings
  const { data, info } = await sharp(imageBuffer).removeAlpha().raw().toBuffer({ resolveWithObject: true });

  const image = tf.tensor3d(new Uint8Array(data), [info.height, info.width, 3]);

  // Run NSFW detection
  const predictions = await detector.classify(image);

  // Clean up tensor to prevent memory leak
  image.dispose();

  const detectionTime = Date.now() - startTime;
  console.log(`[NSFW] Detection completed in ${detectionTime}ms`);

  // predictions = [
  //   { className: 'Neutral', probability: 0.5 },
  //   { className: 'Porn', probability: 0.3 },
  //   { className: 'Sexy', probability: 0.15 },
  //   { className: 'Hentai', probability: 0.03 },
  //   { className: 'Drawing', probability: 0.02 }
  // ]

  const pornScore = predictions.find((p: any) => p.className === 'Porn')?.probability || 0;
  const sexyScore = predictions.find((p: any) => p.className === 'Sexy')?.probability || 0;
  const hentaiScore = predictions.find((p: any) => p.className === 'Hentai')?.probability || 0;

  // Combine scores - weighted approach
  // Porn and Hentai are definitely NSFW
  // Sexy is borderline, so we use a higher threshold
  const nsfwScore = pornScore + hentaiScore + sexyScore * 0.8;

  // Threshold: 60% confidence for NSFW classification
  const isNSFW = nsfwScore > 0.6 || pornScore > 0.5 || hentaiScore > 0.5;

  console.log(`[NSFW] Result: ${isNSFW ? 'NSFW' : 'SAFE'} (NSFW score: ${(nsfwScore * 100).toFixed(1)}%)`);
  console.log(
    `[NSFW] Scores - Porn: ${(pornScore * 100).toFixed(1)}%, Sexy: ${(sexyScore * 100).toFixed(1)}%, Hentai: ${(
      hentaiScore * 100
    ).toFixed(1)}%`,
  );

  return {
    isNSFW,
    score: nsfwScore,
    label: isNSFW ? 'nsfw' : 'normal',
  };
}

/**
 * Generate blurred version of image
 * @param imageBuffer - Original image buffer
 * @returns Blurred image buffer
 */
export async function blurImage(imageBuffer: Buffer): Promise<Buffer> {
  const startTime = Date.now();

  const blurredBuffer = await sharp(imageBuffer)
    .blur(50) // Heavy blur - permanent
    .jpeg({ quality: 80 })
    .toBuffer();

  const blurTime = Date.now() - startTime;
  console.log(`[NSFW] Image blurred in ${blurTime}ms`);

  return blurredBuffer;
}

/**
 * Process uploaded image: detect + blur if needed
 * @param imageBuffer - Original image buffer
 * @returns Object with final buffer and moderation metadata
 */
export async function processUploadedImage(imageBuffer: Buffer) {
  console.log('[NSFW] Processing uploaded image...');

  try {
    // Detect NSFW locally - NO API call
    const detection = await detectNSFW(imageBuffer);

    console.log(`[NSFW] Detection result: ${detection.label} (score: ${detection.score.toFixed(3)})`);

    if (detection.isNSFW) {
      // Generate blurred version
      const blurredBuffer = await blurImage(imageBuffer);

      console.log('[NSFW] Image flagged as NSFW - blurred version created');

      return {
        imageBuffer: blurredBuffer, // Upload blurred version only
        moderation: {
          isBlurred: true,
          moderationScore: detection.score,
          moderationCategory: 'nsfw',
          moderationModel: 'nsfwjs/MobileNetV2Mid',
          moderatedAt: new Date(),
        },
      };
    }

    // Safe image - upload original
    console.log('[NSFW] Image safe - uploading original');

    return {
      imageBuffer, // Upload original
      moderation: {
        isBlurred: false,
        moderationScore: detection.score,
        moderationCategory: 'normal',
        moderationModel: 'nsfwjs/MobileNetV2Mid',
        moderatedAt: new Date(),
      },
    };
  } catch (error) {
    console.error('[NSFW] Detection failed:', error);
    console.log('[NSFW] Falling back to uploading without moderation');

    // Fail-open: If detection fails, upload original image without blocking
    return {
      imageBuffer,
      moderation: {
        isBlurred: false,
        moderationScore: null,
        moderationCategory: null,
        moderationModel: null,
        moderatedAt: null,
      },
    };
  }
}
