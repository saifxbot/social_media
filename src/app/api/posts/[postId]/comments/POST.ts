/**
 * POST /api/posts/:postId/comments
 * - Allows an authenticated user to comment on a post specified
 * by the :postId.
 */

import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { redisCache } from '@/lib/redis/redisCache';
import { z } from 'zod';
import { getServerUser } from '@/lib/getServerUser';
import { rejectIfCommentsDisabled, rejectIfSanctioned } from '@/lib/moderation/enforcement.service';
import { FindCommentResult } from '@/types/definitions';
import { commentWriteSchema } from '@/lib/validations/comment';
import { includeToComment } from '@/lib/prisma/includeToComment';
import { toGetComment } from '@/lib/prisma/toGetComment';
import { convertMentionUsernamesToIds } from '@/lib/convertMentionUsernamesToIds';
import { mentionsActivityLogger } from '@/lib/mentionsActivityLogger';
import { canViewPost, getMutualFollowIds } from '@/lib/postVisibility';
import { areUsersBlocked } from '@/lib/user-blocks';
import { shouldCreateContentNotification } from '@/lib/notification-preferences';
import { moderateContentInstantGates, getModerationErrorMessage } from '@/lib/contentModeration';
import { scheduleDeferredCommentModeration } from '@/lib/moderation/deferredCommentModeration';
import { rejectIfFeatureDisabled } from '@/lib/featureFlags';
import { FeatureFlagKey } from '@/lib/featureFlagKeys';
import { recordUserActivation } from '@/lib/analytics/record-user-activation';

export async function POST(request: Request, props: { params: Promise<{ postId: string }> }) {
  const params = await props.params;
  const [user] = await getServerUser();
  if (!user) return NextResponse.json({}, { status: 401 });
  const blocked = await rejectIfSanctioned(user.id);
  if (blocked) return blocked;
  const disabled = await rejectIfFeatureDisabled(FeatureFlagKey.COMMENTS_ENABLED);
  if (disabled) return disabled;
  const userId = user.id;
  const postId = parseInt(params.postId, 10);
  const commentsClosed = await rejectIfCommentsDisabled({ postId });
  if (commentsClosed) return commentsClosed;

  try {
    const body = await request.json();
    let { content } = commentWriteSchema.parse(body);
    const { str, usersMentioned } = await convertMentionUsernamesToIds({
      str: content,
      viewerId: userId,
    });
    content = str;

    // Instant gates only; AI runs after create so model warmup/busy never blocks Send.
    const moderation = await moderateContentInstantGates(content);
    if (!moderation.allowed) {
      return NextResponse.json(
        { error: getModerationErrorMessage(moderation) },
        { status: 422 },
      );
    }

    // Block commenting on posts the viewer can't see (PRIVATE / non-friend UNLISTED).
    const post = await prisma.post.findUnique({
      where: { id: postId },
      select: { userId: true, visibility: true },
    });
    if (!post) return NextResponse.json({}, { status: 404 });
    if (await areUsersBlocked(userId, post.userId)) return NextResponse.json({}, { status: 404 });
    if (post.visibility !== 'PUBLIC') {
      const mutualFollowIds = await getMutualFollowIds(userId);
      if (!canViewPost({ post, viewerId: userId, mutualFollowIds })) {
        return NextResponse.json({}, { status: 403 });
      }
    }

    const res: FindCommentResult = await prisma.comment.create({
      data: {
        content,
        userId,
        postId,
      },
      include: includeToComment(userId),
    });
    await recordUserActivation(userId, 'comment_submitted', res.createdAt);

    if (!moderation.isSacred && moderation.source !== 'llm') {
      scheduleDeferredCommentModeration({
        kind: 'comment',
        commentId: res.id,
        userId,
        content,
        postId,
      });
    }

    // Record a 'CREATE_COMMENT' activity
    if (
      post &&
      (await shouldCreateContentNotification({
        sourceUserId: userId,
        targetUserId: post.userId,
      }))
    ) {
      await prisma.activity.create({
        data: {
          type: 'CREATE_COMMENT',
          sourceId: res.id,
          sourceUserId: userId,
          targetId: postId,
          targetUserId: post.userId,
        },
      });
    }

    // Log the 'COMMENT_MENTION' activity if applicable
    await mentionsActivityLogger({
      usersMentioned,
      activity: {
        type: 'COMMENT_MENTION',
        sourceUserId: userId,
        sourceId: res.id,
        targetId: res.postId,
      },
      isUpdate: false,
    });

    // Invalidate Redis cache
    try {
      await redisCache.del(`post:v4:${postId}`);
    } catch (cacheError) {
      console.warn('Failed to delete Redis cache:', cacheError);
    }

    return NextResponse.json(await toGetComment(res));
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(null, {
        status: 422,
        statusText: error.issues[0].message || 'Input validation error',
      });
    }

    return NextResponse.json(null, { status: 500 });
  }
}
