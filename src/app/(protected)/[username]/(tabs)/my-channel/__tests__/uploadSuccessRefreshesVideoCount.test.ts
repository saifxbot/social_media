/**
 * Reproduces: "delete the thumbnail during channel video upload, submit ->
 * success is shown, but the channel's video count doesn't increase."
 *
 * The API layer is proven correct in
 * ../../../channels/__tests__/videoUploadThumbnailBug.test.ts (video is created,
 * and GET /api/channels/me reports the incremented count immediately).
 *
 * The actual defect is client-side: page.tsx keeps its own `channel` state
 * (holding `videoCount`, rendered in the header) fetched once on mount from
 * /api/channels/me, but UploadVideoForm's `onSuccess` handler only re-fetches
 * the video *list* — it never re-fetches /api/channels/me or otherwise updates
 * `channel.videoCount`. So the header count badge goes stale after every
 * upload, regardless of the thumbnail.
 *
 * There's no React Testing Library / jsdom set up in this project yet, so this
 * test can't render the page. Instead it inspects the onSuccess handler's
 * source directly. It fails today (the handler doesn't touch channel/videoCount
 * data) and should pass once the fix re-fetches /api/channels/me (or otherwise
 * updates `channel.videoCount`) after a successful upload.
 */

import fs from 'fs';
import path from 'path';

const PAGE_PATH = path.join(__dirname, '..', 'page.tsx');

function getOnSuccessHandlerSource(): string {
  const source = fs.readFileSync(PAGE_PATH, 'utf8');
  const match = source.match(/onSuccess=\{\(\)\s*=>\s*\{([\s\S]*?)\}\}\s*\n\s*onCancel=/);
  if (!match) {
    throw new Error(
      'Could not locate the <UploadVideoForm onSuccess={...}> handler in page.tsx — has it moved or been renamed?',
    );
  }
  return match[1];
}

describe('my-channel page — UploadVideoForm onSuccess handler', () => {
  it('refreshes the channel video count after a successful upload', () => {
    const handlerSource = getOnSuccessHandlerSource();

    const refreshesChannelData =
      handlerSource.includes('/api/channels/me') ||
      handlerSource.includes('setChannel(') ||
      handlerSource.includes('videoCount');

    expect(refreshesChannelData).toBe(true);
  });
});
