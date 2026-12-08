const VIDEO_EXT_RE = /\.(mp4|webm|mov)(\?.*)?$/i;
const VIDEO_EXT_REPLACE_RE = /\.(mp4|webm|mov)(\?.*)?$/i;

/** True when a stored/CDN media URL looks like a chat video attachment. */
export function isMessageVideoUrl(url?: string | null): boolean {
  if (!url) return false;
  return VIDEO_EXT_RE.test(url);
}

/**
 * Sibling poster convention for chat videos:
 * `messages/{id}.mp4` → `messages/{id}_poster.jpg` (same for full CDN URLs).
 */
export function chatVideoPosterUrl(videoUrl?: string | null): string | null {
  if (!videoUrl || !isMessageVideoUrl(videoUrl)) return null;
  return videoUrl.replace(VIDEO_EXT_REPLACE_RE, '_poster.jpg$2');
}

export function chatVideoPosterFileName(videoFileName: string): string {
  const bare = videoFileName.split('?')[0] ?? videoFileName;
  return bare.replace(/\.(mp4|webm|mov)$/i, '_poster.jpg');
}

const ALLOWED_VIDEO_TYPES = new Set(['video/mp4', 'video/webm', 'video/quicktime']);

export function isAllowedChatVideoType(mime: string): boolean {
  return ALLOWED_VIDEO_TYPES.has(mime);
}

export function extensionForChatMedia(mime: string): string {
  if (mime === 'video/quicktime') return 'mov';
  if (mime === 'image/jpeg') return 'jpg';
  const subtype = mime.split('/')[1];
  if (!subtype) return mime.startsWith('video/') ? 'mp4' : 'jpg';
  return subtype.split(';')[0] || 'bin';
}
