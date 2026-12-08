import sharp from 'sharp';
import { detectNSFW } from './detector';

/**
 * Pre-warm NSFW model on server startup
 * Downloads NSFWJS model if not cached (~4MB one-time)
 * Should be called in server initialization
 */
export async function warmupNSFWModel() {
  console.log('[NSFW] Pre-warming detection model...');

  try {
    // Create tiny test image and save to temp file
    const testImage = await sharp({
      create: {
        width: 100,
        height: 100,
        channels: 3,
        background: { r: 128, g: 128, b: 128 },
      },
    })
      .jpeg()
      .toBuffer();

    // First detection triggers model download
    // Pass buffer directly - it should work with actual image data
    await detectNSFW(testImage);

    console.log('[NSFW] ✅ Model ready (no API key needed)');
  } catch (error) {
    console.error('[NSFW] ❌ Failed to warm up model:', error);
    // Non-critical - model will load on first real request
  }
}
