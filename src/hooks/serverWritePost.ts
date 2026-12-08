import { selectPost } from '@/lib/prisma/selectPost';
import { formDataToObject } from '@/lib/formDataToObject';
import prisma from '@/lib/prisma/prisma';
import { NextResponse } from 'next/server';
import { GetPost } from '@/types/definitions';
import { isValidFileType } from '@/lib/isValidFileType';
import { postWriteSchema } from '@/lib/validations/post';
import { z } from 'zod';
import { toGetPost } from '@/lib/prisma/toGetPost';
import { getServerUser } from '@/lib/getServerUser';
import { rejectIfSanctioned } from '@/lib/moderation/enforcement.service';
import { convertMentionUsernamesToIds } from '@/lib/convertMentionUsernamesToIds';
import { mentionsActivityLogger } from '@/lib/mentionsActivityLogger';
import { deleteObject } from '@/lib/storage/deleteObject';
import { savePostFiles, storedPathOf } from '@/lib/storage/savePostFiles';
import { verifyAccessToPost } from '@/app/api/posts/[postId]/verifyAccessToPost';
import { queuePostForIndexing } from '@/lib/queue/postQueue';
import { syncPostVideos } from '@/lib/videos/syncPostVideos';
import { checkSacredTextSafeguard } from '@/lib/moderation/sacredSafeguard';
import { verifyPostSignature } from '@/lib/moderation/postVerificationSignature';
import { moderateContent, moderateContentInstantGates, getModerationErrorMessage } from '@/lib/contentModeration';
import { UserLifecycleType } from '@prisma/client';
import { recordLifecycleEventOnce } from '@/lib/analytics/recordLifecycleEvent';
import { recordUserActivation } from '@/lib/analytics/record-user-activation';
import { postFilesUsableBy } from '@/lib/storage/postFileGuards';
import { featureDisabledBody, isFeatureEnabled } from '@/lib/featureFlags';
import { FeatureFlagKey } from '@/lib/featureFlagKeys';
import { resolveQuoteTarget } from '@/lib/posts/resolveQuoteTarget';
import { shouldCreateContentNotification } from '@/lib/notification-preferences';
import { redisCache } from '@/lib/redis/redisCache';
import { scheduleDeferredQuoteModeration } from '@/lib/moderation/deferredQuoteModeration';

// If `type` is `edit`, then the `postId` is required
type Props =
  | {
      formData: FormData;
      type: 'create';
      postId?: undefined;
    }
  | {
      formData: FormData;
      type: 'edit';
      postId: number;
    };

export async function serverWritePost({ formData, type, postId }: Props) {
  const [user] = await getServerUser();
  if (!user) return NextResponse.json({}, { status: 401 });
  const userId = user.id;
  const blocked = await rejectIfSanctioned(userId);
  if (blocked) return blocked;

  if (type === 'edit') {
    if (!(await verifyAccessToPost(postId))) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
    }
  }

  try {
    const body = postWriteSchema.parse(formDataToObject(formData));
    const {
      content,
      files,
      description,
      visibility,
      category,
      postType,
      allowComment,
      allowShare,
      allowRepost,
      quoteOfId,
      aiSignature,
      aiTimestamp,
    } = body;

    if (type === 'create' && postType === 'SHORT' && !(await isFeatureEnabled(FeatureFlagKey.SHORT_VIDEOS_ENABLED))) {
      return NextResponse.json(featureDisabledBody(FeatureFlagKey.SHORT_VIDEOS_ENABLED), { status: 403 });
    }

    // A quote's target is fixed at creation, and a plain repost has no content to edit.
    let quoteTarget: { targetId: number; targetUserId: string } | null = null;
    // Quotes skip the sacred-text / AI-refiner gate; instant keyword gates + deferred AI still run.
    let isQuoteWrite = false;
    if (type === 'edit') {
      const existing = await prisma.post.findUnique({
        where: { id: postId },
        select: { isQuote: true, repostOfId: true },
      });
      isQuoteWrite = !!existing?.isQuote;
      if (existing?.repostOfId && !existing.isQuote) {
        return NextResponse.json({ error: 'A repost cannot be edited.' }, { status: 403 });
      }
      if (
        existing?.isQuote &&
        (content === undefined || (Array.isArray(files) ? files.length > 0 : files !== undefined))
      ) {
        return NextResponse.json({ error: 'A quote needs text and cannot include media.' }, { status: 422 });
      }
    } else if (quoteOfId !== undefined) {
      const resolved = await resolveQuoteTarget(userId, quoteOfId);
      if (!resolved.ok) return NextResponse.json({}, { status: resolved.status });
      quoteTarget = resolved;
      isQuoteWrite = true;
    }

    const { str, usersMentioned } = await convertMentionUsernamesToIds({
      str: content || '',
      viewerId: userId,
    });

    const filesArr = !files ? [] : Array.isArray(files) ? files : [files];
    const hasMedia = filesArr.length > 0;
    const filesBlurredRaw = formData.getAll('filesBlurred');
    const filesBlurredFlags = filesBlurredRaw.map((v) => v === 'true');

    // Hard Enforcement: Verify that post text is either authentic Sacred Scripture or AI-Verified for text posts
    // (not applied to quotes)
    if (str && str.trim()) {
      if (!hasMedia && !isQuoteWrite) {
        const scriptureCheck = await checkSacredTextSafeguard(str);
        if (!scriptureCheck.isSacred) {
          const isVerifiedByAI = verifyPostSignature(userId, content || str, aiSignature, aiTimestamp);

          if (!isVerifiedByAI) {
            return NextResponse.json(
              {
                error:
                  'Only AI-generated Islamic text or verified Sacred Scripture can be posted for text-only posts. Please refine your thoughts with the Islamic AI Refiner before posting.',
              },
              { status: 403 },
            );
          }
        }
      }

      // Quotes: instant gates here; full AI runs after write via scheduleDeferredQuoteModeration.
      // Regular posts get the full sync check.
      const postModeration = isQuoteWrite ? await moderateContentInstantGates(str) : await moderateContent(str);
      if (!postModeration.allowed) {
        return NextResponse.json({ error: getModerationErrorMessage(postModeration) }, { status: 422 });
      }
    }

    // Moderate optional post description
    if (description && description.trim()) {
      const descModeration = await moderateContent(description);
      if (!descModeration.allowed) {
        return NextResponse.json({ error: getModerationErrorMessage(descModeration) }, { status: 422 });
      }
    }

    // Validate if files are valid
    for (const file of filesArr) {
      if (typeof file === 'string') continue;
      if (!isValidFileType(file.type)) {
        return NextResponse.json({ error: 'Invalid file type.' }, { status: 415 });
      }
    }
    // Files the client refers to by URL must not be anyone else's (checked before uploading anything).
    const linkedFiles = filesArr.filter((file): file is string => typeof file === 'string').map(storedPathOf);
    if (!(await postFilesUsableBy(userId, linkedFiles))) {
      return NextResponse.json({ error: 'Invalid file.' }, { status: 400 });
    }
    const savedFiles = (await savePostFiles(filesArr)).map((savedFile, i) => ({
      ...savedFile,
      isBlurred: savedFile.isBlurred ?? filesBlurredFlags[i] ?? false,
    }));

    if (type === 'create') {
      const res = await prisma.post.create({
        data: {
          content: str,
          description,
          postType,
          visibility,
          category,
          allowComment,
          allowShare,
          allowRepost,
          ...(quoteTarget && { isQuote: true, quoteOfId: quoteTarget.targetId }),
          ...(files !== undefined && {
            visualMedia: {
              create: savedFiles.map((savedFile) => ({
                type: savedFile.type,
                fileName: savedFile.fileName,
                userId,
                isBlurred: savedFile.isBlurred ?? false,
                ...(savedFile.moderationScore !== undefined && {
                  moderationScore: savedFile.moderationScore,
                  moderationCategory: savedFile.moderationCategory,
                  moderationModel: savedFile.moderationModel,
                  moderatedAt: savedFile.moderatedAt,
                }),
              })),
            },
          }),
          userId,
        },
        select: selectPost(userId),
      });

      // Notify the quoted post's author, and refresh the quoted post's cached counts.
      if (quoteTarget) {
        if (
          quoteTarget.targetUserId !== userId &&
          (await shouldCreateContentNotification({ sourceUserId: userId, targetUserId: quoteTarget.targetUserId }))
        ) {
          await prisma.activity.create({
            data: {
              type: 'POST_QUOTE',
              sourceId: res.id,
              sourceUserId: userId,
              targetId: quoteTarget.targetId,
              targetUserId: quoteTarget.targetUserId,
            },
          });
        }
        try {
          await redisCache.del(`post:v4:${quoteTarget.targetId}`);
        } catch (cacheError) {
          console.warn('Failed to delete Redis cache:', cacheError);
        }
      }

      // Persist FIRST_POST lifecycle milestone for onboarding funnel reporting.
      await recordUserActivation(userId, 'post_published', res.createdAt);
      // Keep this isolated so analytics failure never causes post creation to fail.
      try {
        await recordLifecycleEventOnce({
          userId,
          eventType: UserLifecycleType.FIRST_POST,
          metadata: {
            postId: res.id,
          },
        });
      } catch (error) {
        console.error(`[serverWritePost] Failed to record FIRST_POST lifecycle event for user ${userId}:`, error);
      }

      // Log the 'POST_MENTION' activity if applicable
      await mentionsActivityLogger({
        usersMentioned,
        activity: {
          type: 'POST_MENTION',
          sourceUserId: userId,
          sourceId: res.id,
        },
        isUpdate: false,
      });

      // Create the Video rows now so the post shows up in the Shorts row and Videos page.
      if (savedFiles.some((f) => f.type === 'VIDEO')) await syncPostVideos(res.id);

      // Queue post for vector indexing (background job)
      queuePostForIndexing(res.id).catch((err) =>
        console.error(`[serverWritePost] Failed to queue post ${res.id}:`, err),
      );

      if (isQuoteWrite && str.trim()) {
        scheduleDeferredQuoteModeration({ postId: res.id, userId, content: str });
      }

      return NextResponse.json<GetPost>(await toGetPost(res));
    }

    // if (type === 'edit')
    const post = await prisma.post.findFirst({
      where: {
        id: postId,
      },
      select: {
        visualMedia: true,
      },
    });

    // If there are previously associated `visuaMedia` files
    if (post && post.visualMedia.length > 0) {
      // Delete files that are no longer needed from the Bunny CDN bucket
      const savedFileNames = savedFiles.map(({ fileName }) => fileName);
      const filesToDelete = post.visualMedia.filter(
        // If the `fileName` is not included in `savedFileNames`, it must be deleted
        ({ fileName }) => !savedFileNames.includes(fileName),
      );
      // The videos made for the removed files (see toGetPost) go too, or they would stay listed.
      await prisma.video.deleteMany({
        where: { postId, uploaderId: userId, originalFile: { in: filesToDelete.map(({ fileName }) => fileName) } },
      });
      for (const { fileName } of filesToDelete) {
        // eslint-disable-next-line no-await-in-loop
        await deleteObject(fileName, { ignorePostId: postId });
      }

      // Delete the related `visuaMedia` record to avoid duplicating the records
      // as the next step will write the `savedFiles` into the `post`
      await prisma.post.update({
        where: {
          id: postId,
        },
        data: {
          visualMedia: {
            deleteMany: {},
          },
        },
      });
    }

    const res = await prisma.post.update({
      where: {
        id: postId,
      },
      data: {
        content: str,
        description,
        postType,
        visibility,
        category,
        allowComment,
        allowShare,
        allowRepost,
        ...(files !== undefined && {
          visualMedia: {
            create: savedFiles.map((savedFile) => ({
              type: savedFile.type,
              fileName: savedFile.fileName,
              userId,
              isBlurred: savedFile.isBlurred ?? false,
              ...(savedFile.moderationScore !== undefined && {
                moderationScore: savedFile.moderationScore,
                moderationCategory: savedFile.moderationCategory,
                moderationModel: savedFile.moderationModel,
                moderatedAt: savedFile.moderatedAt,
              }),
            })),
          },
        }),
        ...(files === undefined && {
          visualMedia: {
            deleteMany: {},
          },
        }),
      },
      select: selectPost(userId),
    });

    // Log the 'POST_MENTION' activity if applicable
    await mentionsActivityLogger({
      usersMentioned,
      activity: {
        type: 'POST_MENTION',
        sourceUserId: userId,
        sourceId: res.id,
      },
      isUpdate: true,
    });

    if (savedFiles.some((f) => f.type === 'VIDEO')) await syncPostVideos(res.id);

    if (isQuoteWrite && str.trim()) {
      scheduleDeferredQuoteModeration({ postId: res.id, userId, content: str });
    }

    return NextResponse.json<GetPost>(await toGetPost(res));
  } catch (error) {
    if (error instanceof z.ZodError) {
      console.error('[serverWritePost] Validation error:', error.issues);
      return NextResponse.json(null, {
        status: 422,
        statusText: error.issues[0].message,
      });
    }

    const message = error instanceof Error ? error.message : String(error);
    console.error('[serverWritePost] Unknown error:', message, error);
    return NextResponse.json({ error: 'Error creating post.', detail: message }, { status: 500 });
  }
}
