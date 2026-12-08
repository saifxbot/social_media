/**
 * POST /api/comments/:commentId/replies
 * - Allows an authenticated user to create a reply to
 * a comment specified on the :commentId param.
 */

import { convertMentionUsernamesToIds } from '@/lib/convertMentionUsernamesToIds';
import { getServerUser } from '@/lib/getServerUser';
import { rejectIfCommentsDisabled, rejectIfSanctioned } from '@/lib/moderation/enforcement.service';
import { mentionsActivityLogger } from '@/lib/mentionsActivityLogger';
import { includeToComment } from '@/lib/prisma/includeToComment';
import prisma from '@/lib/prisma/prisma';
import { toGetComment } from '@/lib/prisma/toGetComment';
import { commentWriteSchema } from '@/lib/validations/comment';
import { NextResponse } from 'next/server';
import { GetComment } from '@/types/definitions';
import { z } from 'zod';
import { areUsersBlocked } from '@/lib/user-blocks';
import { shouldCreateContentNotification } from '@/lib/notification-preferences';
import { rejectIfFeatureDisabled } from '@/lib/featureFlags';
import { FeatureFlagKey } from '@/lib/featureFlagKeys';
import { recordUserActivation } from '@/lib/analytics/record-user-activation';

export async function POST(request: Request, props: { params: Promise<{ commentId: string }> }) {
  const params = await props.params;
  const [user] = await getServerUser();
  if (!user) return NextResponse.json({}, { status: 401 });
  const blocked = await rejectIfSanctioned(user.id);
  if (blocked) return blocked;
  const disabled = await rejectIfFeatureDisabled(FeatureFlagKey.COMMENTS_ENABLED);
  if (disabled) return disabled;
  const userId = user.id;
  const commentId = parseInt(params.commentId, 10);

  try {
    const body = await request.json();
    let { content } = commentWriteSchema.parse(body);

    const { moderateContentInstantGates, getModerationErrorMessage } = await import(
      '@/lib/contentModeration'
    );
    const moderation = await moderateContentInstantGates(content);
    if (!moderation.allowed) {
      return NextResponse.json({ errorMessage: getModerationErrorMessage(moderation) }, { status: 422 });
    }

    const { str, usersMentioned } = await convertMentionUsernamesToIds({
      str: content,
      viewerId: userId,
    });
    content = str;

    const comment = await prisma.comment.findUnique({
      where: {
        id: commentId,
      },
      select: {
        userId: true,
        postId: true,
      },
    });

    if (!comment) return NextResponse.json({ error: 'The comment to reply to does not exist.' }, { status: 404 });
    if (await areUsersBlocked(userId, comment.userId)) {
      return NextResponse.json({ error: 'The comment to reply to does not exist.' }, { status: 404 });
    }
    const commentsClosed = await rejectIfCommentsDisabled({ postId: comment.postId });
    if (commentsClosed) return commentsClosed;

    const res = await prisma.comment.create({
      data: {
        content,
        userId,
        parentId: commentId,
        postId: comment.postId,
      },
      include: includeToComment(userId),
    });
    await recordUserActivation(userId, 'comment_submitted', res.createdAt);

    if (!moderation.isSacred && moderation.source !== 'llm') {
      const { scheduleDeferredCommentModeration } = await import(
        '@/lib/moderation/deferredCommentModeration'
      );
      scheduleDeferredCommentModeration({
        kind: 'comment',
        commentId: res.id,
        userId,
        content,
        postId: comment.postId,
      });
    }

    // Record a 'CREATE_REPLY' activity
    // Find the owner of the comment being replied to
    if (
      comment &&
      (await shouldCreateContentNotification({
        sourceUserId: userId,
        targetUserId: comment.userId,
      }))
    ) {
      await prisma.activity.create({
        data: {
          type: 'CREATE_REPLY',
          sourceId: res.id,
          sourceUserId: userId,
          targetId: commentId,
          targetUserId: comment.userId,
        },
      });
    }

    // Log the 'REPLY_MENTION' activity if applicable
    await mentionsActivityLogger({
      usersMentioned,
      activity: {
        type: 'REPLY_MENTION',
        sourceUserId: userId,
        sourceId: res.id,
        targetId: res.parentId,
      },
      isUpdate: false,
    });

    return NextResponse.json((await toGetComment(res)) as GetComment);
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
