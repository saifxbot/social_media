/**
 * Checklist item 2, list endpoints: every public listing of posts, comments, replies and
 * profile media leaves out moderated content ("any content query served to public users
 * must respect moderationStatus"), including reposts of a moderated original.
 */
jest.mock('server-only', () => ({}));

jest.mock('@/lib/prisma/prisma', () => ({
  __esModule: true,
  default: {
    post: { findMany: jest.fn(async () => []), findUnique: jest.fn(), count: jest.fn(async () => 0) },
    comment: { findMany: jest.fn(async () => []), findUnique: jest.fn() },
    follow: { findMany: jest.fn(async () => []) },
    businessPageFollow: { findMany: jest.fn(async () => []) },
    businessPage: { findMany: jest.fn(async () => []), findUnique: jest.fn() },
    visualMedia: { findMany: jest.fn(async () => []) },
    postLike: { findMany: jest.fn(async () => []) },
    video: { findMany: jest.fn(async () => []) },
  },
}));
jest.mock('@/lib/getServerUser', () => ({ getServerUser: jest.fn(async () => [{ id: 'viewer' }]) }));
jest.mock('@/lib/auth/getUserId', () => ({ getUserId: jest.fn(async () => 'viewer') }));
jest.mock('@/lib/user-blocks', () => ({
  areUsersBlocked: jest.fn(async () => false),
  visibleUserWhere: jest.fn(() => ({})),
  getBlockedPeerIds: jest.fn(async () => []),
}));
jest.mock('@/lib/genderRestriction', () => ({ validateGenderInteraction: jest.fn(async () => ({ isAllowed: true })) }));
jest.mock('@/lib/prisma/toGetPost', () => ({
  toGetPost: jest.fn(async (p: any) => p),
  toGetPosts: jest.fn(async (ps: any[]) => ps),
}));
jest.mock('@/lib/prisma/toGetComment', () => ({ toGetComment: jest.fn(async (c: any) => c) }));
jest.mock('@/lib/storage/fileNameToUrl', () => ({ fileNameToUrl: jest.fn((f: string) => f) }));
jest.mock('@/lib/moderation/videoPolicy', () => ({ loadVideoPoliciesByFile: jest.fn(async () => new Map()) }));

import prisma from '@/lib/prisma/prisma';
import { ACTIVE_POST_WHERE } from '@/lib/postVisibility';
import { GET as getFeed } from '@/app/api/users/[userId]/feed/GET';
import { GET as getProfilePosts } from '@/app/api/users/[userId]/posts/GET';
import { GET as getHashtag } from '@/app/api/posts/hashtag/[hashtag]/GET';
import { GET as getComments } from '@/app/api/posts/[postId]/comments/GET';
import { GET as getReplies } from '@/app/api/comments/[commentId]/replies/GET';
import { GET as getGallery } from '@/app/api/users/[userId]/photos/GET';
import { GET as getLikedPosts } from '@/app/api/users/[userId]/liked-posts/GET';
import { GET as getPagePosts } from '@/app/api/business-pages/[id]/posts/route';

const db = prisma as any;
const where = (mock: jest.Mock) => mock.mock.calls[0][0].where;
const hasActiveFilter = (w: any) => JSON.stringify(w).includes(JSON.stringify(ACTIVE_POST_WHERE));

beforeEach(() => jest.clearAllMocks());

it('ACTIVE_POST_WHERE hides moderated posts and reposts of moderated originals', () => {
  expect(ACTIVE_POST_WHERE).toEqual({
    moderationStatus: 'ACTIVE',
    OR: [{ repostOfId: null }, { repostOf: { moderationStatus: 'ACTIVE' } }],
  });
});

describe('post listings use the moderation filter', () => {
  it('main feed', async () => {
    await getFeed(new Request('http://t/api/users/viewer/feed'), { params: Promise.resolve({ userId: 'viewer' }) });
    expect(hasActiveFilter(where(db.post.findMany))).toBe(true);
  });

  it('profile posts', async () => {
    await getProfilePosts(new Request('http://t/api/users/a/posts'), { params: Promise.resolve({ userId: 'a' }) });
    expect(hasActiveFilter(where(db.post.findMany))).toBe(true);
  });

  it('hashtag page', async () => {
    await getHashtag(new Request('http://t/api/posts/hashtag/x'), { params: Promise.resolve({ hashtag: 'x' }) });
    expect(hasActiveFilter(where(db.post.findMany))).toBe(true);
  });

  it('business-page posts', async () => {
    db.businessPage.findUnique.mockResolvedValue({ ownerId: 'owner', status: 'APPROVED' });
    await getPagePosts(new Request('http://t/api/business-pages/p/posts') as any, {
      params: Promise.resolve({ id: 'p' }),
    });
    expect(hasActiveFilter(where(db.post.findMany))).toBe(true);
  });

  it('liked posts', async () => {
    await getLikedPosts(new Request('http://t'), { params: Promise.resolve({ userId: 'a' }) });
    expect(hasActiveFilter(where(db.postLike.findMany))).toBe(true);
  });

  it('profile media gallery', async () => {
    await getGallery(new Request('http://t'), { params: Promise.resolve({ userId: 'a' }) });
    expect(where(db.visualMedia.findMany).post).toEqual(ACTIVE_POST_WHERE);
  });
});

describe('comments and replies', () => {
  const visiblePost = { moderationStatus: 'ACTIVE', repostOf: null, userId: 'author' };

  it('comments of a moderated post 404', async () => {
    db.post.findUnique.mockResolvedValue({ ...visiblePost, moderationStatus: 'HIDDEN' });
    const res = await getComments(new Request('http://t'), { params: Promise.resolve({ postId: '1' }) });
    expect(res.status).toBe(404);
    expect(db.comment.findMany).not.toHaveBeenCalled();
  });

  it('only ACTIVE comments are listed', async () => {
    db.post.findUnique.mockResolvedValue(visiblePost);
    await getComments(new Request('http://t'), { params: Promise.resolve({ postId: '1' }) });
    expect(where(db.comment.findMany)).toMatchObject({ postId: 1, parentId: null, moderationStatus: 'ACTIVE' });
  });

  it('replies under a moderated comment 404', async () => {
    db.comment.findUnique.mockResolvedValue({
      userId: 'a',
      postId: 1,
      moderationStatus: 'REMOVED_BY_ADMIN',
      post: { userId: 'b' },
    });
    db.post.findUnique.mockResolvedValue(visiblePost);
    const res = await getReplies(new Request('http://t'), { params: Promise.resolve({ commentId: '7' }) });
    expect(res.status).toBe(404);
  });

  it('replies under a comment on a moderated post 404', async () => {
    db.comment.findUnique.mockResolvedValue({
      userId: 'a',
      postId: 1,
      moderationStatus: 'ACTIVE',
      post: { userId: 'b' },
    });
    db.post.findUnique.mockResolvedValue({ ...visiblePost, moderationStatus: 'HIDDEN' });
    expect((await getReplies(new Request('http://t'), { params: Promise.resolve({ commentId: '7' }) })).status).toBe(
      404,
    );
  });

  it('only ACTIVE replies are listed', async () => {
    db.comment.findUnique.mockResolvedValue({
      userId: 'a',
      postId: 1,
      moderationStatus: 'ACTIVE',
      post: { userId: 'b' },
    });
    db.post.findUnique.mockResolvedValue(visiblePost);
    await getReplies(new Request('http://t'), { params: Promise.resolve({ commentId: '7' }) });
    expect(where(db.comment.findMany)).toMatchObject({ parentId: 7, moderationStatus: 'ACTIVE' });
  });
});
