/**
 * Formats a channel image path (avatar or banner) to a valid URL.
 * If the path is already a full URL (CDN/external) or starts with a slash, it returns it as is.
 * Otherwise, it prepends the legacy local upload path.
 */
export function getChannelImageUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  if (path.startsWith('http://') || path.startsWith('https://') || path.startsWith('/') || path.startsWith('data:')) {
    return path;
  }
  if (path.startsWith('images/') || path.startsWith('uploads/')) {
    return `/${path}`;
  }
  if (path.startsWith('channels/') || path.startsWith('channel-requests/')) {
    const cdnBase =
      process.env.NEXT_PUBLIC_BUNNY_CDN_BASE || process.env.BUNNY_CDN_BASE || 'https://amanah-cdn.b-cdn.net';
    return `${cdnBase}/${path}`;
  }
  return `/uploads/channels/${path}`;
}
