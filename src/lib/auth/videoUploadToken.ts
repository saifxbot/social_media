import 'server-only';

import { createHmac } from 'crypto';

function getSecret() {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error('AUTH_SECRET must be configured before processing video uploads.');
  return secret;
}

export function createVideoUploadToken(userId: string, filename: string) {
  return createHmac('sha256', getSecret()).update(`${userId}:${filename}`).digest('hex');
}

export function verifyVideoUploadToken(userId: string, filename: string, token: string) {
  const expectedToken = createVideoUploadToken(userId, filename);
  return token === expectedToken;
}
