import 'server-only';
/**
 * The database only stores the `fileName` of the files (image/video),
 * use this function to get the full Bunny CDN URL of the file.
 *
 * @param fileName The filename of the image or video.
 * @returns The full URL of the image or video.
 */
export function fileNameToUrl(fileName: string | null) {
  if (!fileName) return null;

  // If the fileName is already a full URL (from Bunny CDN), return it as-is
  if (fileName.startsWith('http://') || fileName.startsWith('https://')) {
    return fileName;
  }

  // Return Bunny CDN URL
  const cdnHostname = process.env.BUNNY_CDN_HOSTNAME || 'amanah.b-cdn.net';
  return `https://${cdnHostname}/posts/${fileName}`;
}
