import { includeUserSummary } from './includeUserSummary';

/**
 * Fields shared by a Post and its (one level deep) `repostOf` original.
 * A repost is never nested more than one level deep — reposting a repost
 * resolves to the canonical original at write time — so `repostOf` itself
 * never needs its own `repostOf`/`repostOfId`.
 */
const selectPostBase = (userId: string | undefined) => ({
  id: true,
  content: true,
  description: true,
  postType: true,
  visibility: true,
  category: true,
  allowComment: true,
  allowShare: true,
  allowRepost: true,
  createdAt: true,
  isQuote: true,
  quoteOfId: true,
  businessPageId: true,
  BusinessPage: {
    select: {
      ownerId: true,
      status: true,
    },
  },
  ...includeUserSummary(),
  visualMedia: true,
  liveStream: {
    select: {
      id: true,
      status: true,
      viewerCount: true,
    },
  },
  /**
   * Use postLikes to store the <PostLike>'s id of the user to the Post.
   * If there is a <PostLike> id, that means the user requesting has
   * liked the Post.
   *
   * NOTE: `where: { userId }` would be dropped entirely by Prisma when
   * `userId` is `undefined` (anonymous viewer), matching every like instead
   * of none. The `{ id: -1 }` fallback guarantees no match in that case.
   */
  postLikes: {
    select: {
      id: true,
    },
    where: userId ? { userId } : { id: -1 },
  },
  /**
   * Use reposts to store the requesting user's own repost <Post> (if any)
   * of this Post. If there is a row here, the user requesting has
   * reposted the Post. See the `postLikes` note above for why `userId`
   * can't be passed directly when it may be `undefined`.
   */
  reposts: {
    select: {
      id: true,
    },
    where: userId ? { userId } : { id: -1 },
  },
  _count: {
    select: {
      postLikes: true,
      comments: true,
      reposts: true,
      quotes: { where: { moderationStatus: 'ACTIVE' as const } },
    },
  },
});

export const selectPost = (userId: string | undefined) => ({
  ...selectPostBase(userId),
  repostOfId: true,
  repostOf: {
    select: selectPostBase(userId),
  },
  // moderationStatus is needed (not exposed to clients) to hide a removed quoted post.
  quoteOf: {
    select: { ...selectPostBase(userId), moderationStatus: true },
  },
});
