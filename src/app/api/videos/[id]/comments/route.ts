import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { RateLimitAction, ModerationStatus } from '@/types/definitions';
import { withRateLimit } from '@/lib/rate-limit/withRateLimit';
import { getServerUser } from '@/lib/getServerUser';
import { rejectIfCommentsDisabled, rejectIfSanctioned } from '@/lib/moderation/enforcement.service';
import { areUsersBlocked, visibleUserWhere } from '@/lib/user-blocks';
import { rejectIfFeatureDisabled } from '@/lib/featureFlags';
import { FeatureFlagKey } from '@/lib/featureFlagKeys';
import { recordUserActivation } from '@/lib/analytics/record-user-activation';

export async function GET(req: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const videoId = Number(params.id);
  const [viewer] = await getServerUser();
  const video = await prisma.video.findUnique({ where: { id: videoId }, select: { uploaderId: true } });
  if (!video || (viewer && (await areUsersBlocked(viewer.id, video.uploaderId)))) {
    return NextResponse.json({ error: 'Video not found' }, { status: 404 });
  }

  const comments = await prisma.videoComment.findMany({
    where: {
      videoId,
      parentId: null,
      isHidden: false,
      moderationStatus: ModerationStatus.ACTIVE,
      user: visibleUserWhere(viewer?.id),
    },
    orderBy: { createdAt: 'desc' },

    include: {
      user: {
        select: {
          id: true,
          name: true,
          image: true,
        },
      },
      _count: {
        select: { likes: true },
      },

      replies: {
        where: {
          isHidden: false,
          moderationStatus: ModerationStatus.ACTIVE,
          user: visibleUserWhere(viewer?.id),
        },
        orderBy: { createdAt: 'asc' },
        include: {
          user: {
            select: {
              id: true,
              name: true,
              image: true,
            },
          },
          _count: {
            select: { likes: true },
          },

          replies: {
            where: {
              isHidden: false,
              moderationStatus: ModerationStatus.ACTIVE,
              user: visibleUserWhere(viewer?.id),
            },
            orderBy: { createdAt: 'asc' },
            include: {
              user: {
                select: {
                  id: true,
                  name: true,
                  image: true,
                },
              },
              _count: {
                select: { likes: true },
              },
            },
          },
        },
      },
    },
  });

  return NextResponse.json(comments);
}

export const POST = withRateLimit(
  async (req: Request, props: { params: Promise<{ id: string }> }) => {
    const params = await props.params;
    const videoId = Number(params.id);
    const [user] = await getServerUser();
    if (!user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const userId = user.id;
    const blocked = await rejectIfSanctioned(userId);
    if (blocked) return blocked;
    const disabled = await rejectIfFeatureDisabled(FeatureFlagKey.COMMENTS_ENABLED);
    if (disabled) return disabled;
    const commentsClosed = await rejectIfCommentsDisabled({ videoId });
    if (commentsClosed) return commentsClosed;

    const { content, parentId } = await req.json();

    if (!content?.trim()) {
      return NextResponse.json({ error: 'Content required' }, { status: 400 });
    }

    const { moderateContentInstantGates, getModerationErrorMessage } = await import(
      '@/lib/contentModeration'
    );
    const moderation = await moderateContentInstantGates(content);
    if (!moderation.allowed) {
      return NextResponse.json(
        { error: getModerationErrorMessage(moderation) },
        { status: 422 },
      );
    }

    const video = await prisma.video.findUnique({
      where: { id: videoId },
      select: { id: true, uploaderId: true },
    });

    if (!video || (await areUsersBlocked(userId, video.uploaderId))) {
      return NextResponse.json({ error: 'Video not found' }, { status: 404 });
    }
    if (parentId) {
      const parent = await prisma.videoComment.findUnique({
        where: { id: Number(parentId) },
        select: { userId: true },
      });
      if (!parent || (await areUsersBlocked(userId, parent.userId))) {
        return NextResponse.json({ error: 'Comment not found' }, { status: 404 });
      }
    }

    const comment = await prisma.videoComment.create({
      data: {
        content,
        videoId,
        userId: user.id,
        parentId: parentId ?? null,
        moderationStatus: ModerationStatus.ACTIVE,
      },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            image: true,
            username: true,
          },
        },
      },
    });
    await recordUserActivation(userId, 'comment_submitted', comment.createdAt);

    if (!moderation.isSacred && moderation.source !== 'llm') {
      const { scheduleDeferredCommentModeration } = await import(
        '@/lib/moderation/deferredCommentModeration'
      );
      scheduleDeferredCommentModeration({
        kind: 'video_comment',
        commentId: comment.id,
        userId,
        content,
        videoId,
      });
    }

    return NextResponse.json(comment);
  },
  {
    action: RateLimitAction.COMMENT,
    requireUser: true,
  },
);
