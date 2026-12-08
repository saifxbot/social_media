/**
 * GET /api/posts/:postId
 * - Returns the data of a specific post.
 */

import { getServerUser } from '@/lib/getServerUser';
import prisma from '@/lib/prisma/prisma';
import { selectPost } from '@/lib/prisma/selectPost';
import { toGetPost } from '@/lib/prisma/toGetPost';
import { NextResponse } from 'next/server';
import { GetPost, ModerationStatus } from '@/types/definitions';
import { redisCache } from '@/lib/redis/redisCache';
import { canViewPost, getMutualFollowIds, isPostPubliclyVisible } from '@/lib/postVisibility';
import { ensureBusinessPageOnPost } from '@/lib/prisma/ensureBusinessPageOnPost';
import { areUsersBlocked } from '@/lib/user-blocks';

export async function GET(request: Request, props: { params: Promise<{ postId: string }> }) {
  const params = await props.params;
  try {
    /**
     * The [user] will only be used to check whether the
     * user requesting the Post has like it or not.
     */
    const [user] = await getServerUser();
    const viewerId = user?.id;

    const postId = parseInt(params.postId, 10);

    // Content removed by a moderator is reported as 410 so clients can say why it is gone;
    // every other reason it is not visible stays an indistinguishable 404.
    const denyAccess = async () => {
      const removed = await prisma.post.findUnique({
        where: { id: postId },
        select: { moderationStatus: true },
      });
      if (removed?.moderationStatus === ModerationStatus.REMOVED_BY_ADMIN) {
        return NextResponse.json({ removed: true }, { status: 410 });
      }
      return NextResponse.json(null, { status: 404 });
    };

    // A repost renders its original live, so the viewer must be allowed to see the
    // original too (it may have gone private, or its author may have blocked the viewer
    // since the repost was made). Otherwise the whole repost is treated as not visible.
    const canViewRepostOriginal = async (original: { visibility: string; user: { id: string } } | null | undefined) => {
      if (!original) return true;
      if (viewerId && (await areUsersBlocked(viewerId, original.user.id))) return false;
      if (original.visibility === 'PUBLIC') return true;
      const mutualFollowIds = await getMutualFollowIds(viewerId);
      return canViewPost({
        post: { visibility: original.visibility as never, userId: original.user.id },
        viewerId,
        mutualFollowIds,
      });
    };

    // looking for the post in redis
    const cacheKey = `post:v4:${postId}`;
    let cached: string | null = null;
    try {
      cached = await redisCache.get(cacheKey);
    } catch (cacheError) {
      console.warn('Redis Cache not available, reading from Database:', cacheError);
    }
    // cache hit
    if (cached) {
      console.log('--------------cache hit--------------------');
      const parsed = JSON.parse(cached);
      if (!(await isPostPubliclyVisible(postId))) return denyAccess();
      if (viewerId && (await areUsersBlocked(viewerId, parsed.user.id))) return denyAccess();
      if (parsed.visibility !== 'PUBLIC') {
        const mutualFollowIds = await getMutualFollowIds(viewerId);
        const allowed = canViewPost({
          post: { visibility: parsed.visibility, userId: parsed.user.id },
          viewerId,
          mutualFollowIds,
        });
        if (!allowed) return denyAccess();
      }
      if (!(await canViewRepostOriginal(parsed.repostOf))) return denyAccess();

      // The cached payload is up to 120s old: re-read the quoted post's moderation status and
      // visibility so a quote never embeds content that was removed or made private since.
      if (parsed.quoteOf?.id) {
        const quoted = await prisma.post.findUnique({
          where: { id: parsed.quoteOf.id },
          select: { moderationStatus: true, visibility: true },
        });
        if (quoted) Object.assign(parsed.quoteOf, quoted);
        else parsed.quoteOf = null;
      }

      // Dynamically query the current viewer's like/repost status for a post,
      // scoped by that post's own id (used for both the top-level post and,
      // when this post is itself a repost, its nested `repostOf` original).
      const queryViewerState = async (targetPostId: number) => {
        let postLikes: { id: number }[] = [];
        let reposts: { id: number }[] = [];
        if (viewerId) {
          try {
            const userLike = await prisma.postLike.findUnique({
              where: {
                userId_postId: {
                  userId: viewerId,
                  postId: targetPostId,
                },
              },
              select: { id: true },
            });
            if (userLike) postLikes = [userLike];
          } catch (dbError) {
            console.warn('Failed to query user like status from DB:', dbError);
          }
          try {
            const userRepost = await prisma.post.findFirst({
              where: {
                userId: viewerId,
                repostOfId: targetPostId,
              },
              select: { id: true },
            });
            if (userRepost) reposts = [userRepost];
          } catch (dbError) {
            console.warn('Failed to query user repost status from DB:', dbError);
          }
        }
        return { postLikes, reposts };
      };

      Object.assign(parsed, await queryViewerState(postId));
      // The cached `repostOf` (if any) baked in viewer-scoped like/repost data
      // for whichever viewer caused the cache write — that can't be trusted
      // on a hit, so refresh it the same way against the original's own id.
      if (parsed.repostOfId && parsed.repostOf) {
        Object.assign(parsed.repostOf, await queryViewerState(parsed.repostOfId));
      }

      return NextResponse.json<GetPost>(await toGetPost(await ensureBusinessPageOnPost(parsed)));
    }

    let res = await prisma.post.findUnique({
      where: {
        id: postId,
      },
      select: selectPost(viewerId),
    });

    if (res === null) {
      // Fallback: Check if postId was a Video ID
      const video = await prisma.video.findUnique({
        where: { id: postId },
        select: { id: true, uploaderId: true, originalFile: true },
      });
      if (video) {
        const vm = await prisma.visualMedia.findFirst({
          where: { type: 'VIDEO', fileName: video.originalFile },
          select: { postId: true },
        });
        if (vm?.postId) {
          res = await prisma.post.findUnique({
            where: { id: vm.postId },
            select: selectPost(viewerId),
          });
        }
        if (!res) {
          res = await prisma.post.findFirst({
            where: { userId: video.uploaderId, postType: 'VIDEO', moderationStatus: ModerationStatus.ACTIVE },
            select: selectPost(viewerId),
          });
        }
      }
    }

    if (res === null || !(await isPostPubliclyVisible(res.id))) return denyAccess();
    if (viewerId && (await areUsersBlocked(viewerId, res.user.id))) return denyAccess();

    if (res.visibility !== 'PUBLIC') {
      const mutualFollowIds = await getMutualFollowIds(viewerId);
      const allowed = canViewPost({
        post: { visibility: res.visibility, userId: res.user.id },
        viewerId,
        mutualFollowIds,
      });
      if (!allowed) return denyAccess();
    }
    if (!(await canViewRepostOriginal(res.repostOf))) return denyAccess();

    // cache the post (cache miss)
    console.log('---------------------cache miss, caching...-------------------------');
    try {
      await redisCache.set(`post:v4:${res.id}`, JSON.stringify(res), 'EX', 120);
    } catch (cacheError) {
      console.warn('Failed to write to Redis cache:', cacheError);
    }

    return NextResponse.json<GetPost>(await toGetPost(res));
  } catch (error) {
    console.error('Error fetching post:', error);
    return NextResponse.json(
      { error: 'Failed to fetch post', details: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 },
    );
  }
}
