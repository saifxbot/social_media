jest.mock('@/lib/storage/fileNameToUrl', () => ({ fileNameToUrl: jest.fn((f: string) => `https://cdn/${f}`) }));

import { businessPagePostVideoFiles, serializeBusinessPagePost } from '@/lib/businessPage/businessPagePosts';
import type { VideoPolicy } from '@/lib/moderation/videoPolicy';

const post: any = {
  id: 1,
  content: 'p',
  visibility: 'PUBLIC',
  createdAt: new Date(),
  visualMedia: [
    { type: 'VIDEO', fileName: 'v.mp4' },
    { type: 'PHOTO', fileName: 'p.jpg' },
  ],
  postLikes: [],
  _count: { postLikes: 0, comments: 0 },
};

describe('business page post video policy', () => {
  it('lists only video file names for the policy lookup', () => {
    expect(businessPagePostVideoFiles([post])).toEqual(['v.mp4']);
  });

  it('serializes without policies exactly as before', () => {
    expect(serializeBusinessPagePost(post).visualMedia).toEqual([
      { type: 'VIDEO', url: 'https://cdn/v.mp4' },
      { type: 'PHOTO', url: 'https://cdn/p.jpg' },
    ]);
  });

  it('attaches the policy to the video and blanks the URL for a blocked viewer', () => {
    const policies = new Map<string, VideoPolicy>([
      ['v.mp4', { isAgeRestricted: true, isSensitive: false, ageGate: 'BLOCKED' }],
    ]);
    const [video, photo] = serializeBusinessPagePost(post, policies).visualMedia;
    expect(video).toEqual({ type: 'VIDEO', url: '', isAgeRestricted: true, isSensitive: false, ageGate: 'BLOCKED' });
    expect(photo).toEqual({ type: 'PHOTO', url: 'https://cdn/p.jpg' });
  });

  it('keeps the URL for a sensitive video', () => {
    const policies = new Map<string, VideoPolicy>([
      ['v.mp4', { isAgeRestricted: false, isSensitive: true, ageGate: 'NONE' }],
    ]);
    expect(serializeBusinessPagePost(post, policies).visualMedia[0]).toMatchObject({
      url: 'https://cdn/v.mp4',
      isSensitive: true,
    });
  });
});
