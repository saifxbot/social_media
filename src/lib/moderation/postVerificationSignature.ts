import * as crypto from 'crypto';

const POST_SIGNATURE_SECRET =
  process.env.POST_SIGNATURE_SECRET ||
  process.env.NEXTAUTH_SECRET ||
  'amanah-islamic-thought-transformer-secure-salt-2026';

const DEFAULT_MAX_AGE_MS = 30 * 60 * 1000; // 30 minutes window to review & publish

/**
 * Generate a cryptographic HMAC-SHA256 signature for AI-verified Islamic post text.
 */
export function generatePostSignature(
  userId: string,
  text: string,
): { signature: string; timestamp: number } {
  const timestamp = Date.now();
  const normalizedText = text.trim();
  const payload = `${userId}:${normalizedText}:${timestamp}`;

  const signature = crypto
    .createHmac('sha256', POST_SIGNATURE_SECRET)
    .update(payload)
    .digest('hex');

  return {
    signature,
    timestamp,
  };
}

/**
 * Verify that the submitted text was signed by the Islamic AI Thought Transformer
 * for the specific user and has not been altered or expired.
 */
export function verifyPostSignature(
  userId: string,
  text: string,
  signature: string | undefined,
  timestamp: number | undefined,
  maxAgeMs = DEFAULT_MAX_AGE_MS,
): boolean {
  if (!signature || !timestamp || !text || !userId) {
    return false;
  }

  const now = Date.now();

  // Validate timestamp freshness (prevent replay or far future timestamps)
  if (timestamp > now + 60000 || now - timestamp > maxAgeMs) {
    return false;
  }

  const normalizedText = text.trim();
  const payload = `${userId}:${normalizedText}:${timestamp}`;

  const expectedSignature = crypto
    .createHmac('sha256', POST_SIGNATURE_SECRET)
    .update(payload)
    .digest('hex');

  try {
    const signatureBuffer = Buffer.from(signature, 'hex');
    const expectedBuffer = Buffer.from(expectedSignature, 'hex');

    if (signatureBuffer.length !== expectedBuffer.length) {
      return false;
    }

    return crypto.timingSafeEqual(new Uint8Array(signatureBuffer), new Uint8Array(expectedBuffer));
  } catch {
    return false;
  }
}
