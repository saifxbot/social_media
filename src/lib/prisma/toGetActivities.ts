import { FindActivityResults, GetActivities } from '@/types/definitions';
import { ActivityType } from '@prisma/client';
import prisma from './prisma';
import { convertMentionUsernamesToIds } from '../convertMentionUsernamesToIds';
import { fileNameToUrl } from '../storage/fileNameToUrl';

/** True for every `MARKETPLACE_*` activity, which resolve against listings, not posts. */
function isMarketplaceActivity(type: ActivityType): boolean {
  return type.startsWith('MARKETPLACE_');
}

/**
 * For marketplace activities `sourceId` is always the listing id (see
 * `src/lib/marketplaceActivity.ts`), so the listing title is what gets quoted in the
 * notification.
 */
async function getDetailsFromListing(
  sourceId: number,
): Promise<{ content: string; postId: number | null; listingSellerId: string | null }> {
  const listing = await prisma.marketplaceListing.findUnique({
    where: { id: sourceId },
    select: { title: true, sellerId: true },
  });

  return {
    content: listing?.title ?? 'This listing was removed.',
    postId: null,
    listingSellerId: listing?.sellerId ?? null,
  };
}

async function getDetailsFromPostOrComment(
  type: ActivityType,
  sourceId: number,
  targetId: number | null,
): Promise<{ content: string; postId: number | null }> {
  if (type === 'POST_LIKE' || type === 'POST_REPOST' || type === 'POST_MENTION' || type === 'POST_QUOTE') {
    // A mention/quote lives in the source post; a like/repost is about the target post.
    const postId = type === 'POST_MENTION' || type === 'POST_QUOTE' ? sourceId : targetId;
    if (!postId) return { content: 'This was deleted by the owner.', postId: null };

    const entity = await prisma.post.findUnique({
      where: {
        id: postId,
      },
      select: {
        content: true,
        moderationStatus: true,
      },
    });

    let content = 'This was deleted by the owner.';
    if (entity && entity.moderationStatus !== 'ACTIVE') {
      // Removed by a moderator: don't echo the removed content in the notification.
      content = 'This content is no longer available.';
    } else if (entity?.content) {
      content = (
        await convertMentionUsernamesToIds({
          str: entity.content,
          reverse: true,
        })
      ).str;
    }
    return { content, postId };
  } else {
    const commentId = type.includes('LIKE') ? targetId : sourceId;
    if (!commentId) return { content: 'This was deleted by the owner.', postId: null };

    const entity = await prisma.comment.findFirst({
      where: {
        id: commentId,
      },
      select: {
        content: true,
        postId: true,
      },
    });

    let content = 'This was deleted by the owner.';
    if (entity?.content) {
      content = (
        await convertMentionUsernamesToIds({
          str: entity.content,
          reverse: true,
        })
      ).str;
    }
    return { content, postId: entity?.postId ?? null };
  }
}

export async function toGetActivities(findActivityResults: FindActivityResults): Promise<GetActivities> {
  const notificationsPromises = findActivityResults.map(async (activity) => {
    const { type, sourceId, targetId, sourceUser, targetUser, notificationMessage, businessPageId } = activity;

    // The `name` and `username` are guaranteed to be filled after the user's registration,
    // thus we can safely use non-null assertion here.
    const sourceUserWithPhotoUrl = {
      ...sourceUser,
      name: sourceUser.name!,
      username: sourceUser.username!,
      profilePhoto: fileNameToUrl(sourceUser.profilePhoto),
    };
    const targetUserWithPhotoUrl = {
      ...targetUser,
      name: targetUser.name!,
      username: targetUser.username!,
      profilePhoto: fileNameToUrl(targetUser.profilePhoto),
    };

    if (type === 'CREATE_FOLLOW' || type === 'FRIEND_REQUEST_ACCEPTED') {
      return {
        ...activity,
        postId: null,
        sourceUser: sourceUserWithPhotoUrl,
        targetUser: targetUserWithPhotoUrl,
      };
    }

    if (
      type === 'BUSINESS_PAGE_APPROVED' ||
      type === 'BUSINESS_PAGE_REJECTED' ||
      type === 'BUSINESS_PAGE_BLOCKED' ||
      type === 'AD_SET_APPROVED' ||
      type === 'AD_SET_REJECTED' ||
      type === 'AD_APPROVED' ||
      type === 'AD_REJECTED' ||
      type === 'AD_CAMPAIGN_APPROVED' ||
      type === 'AD_CAMPAIGN_REJECTED' ||
      type === 'ADVERTISER_ACCOUNT_SUBMITTED' ||
      type === 'ADVERTISER_ACCOUNT_APPROVED' ||
      type === 'ADVERTISER_ACCOUNT_REJECTED' ||
      type === 'ADVERTISER_ACCOUNT_SUSPENDED' ||
      type === 'ADVERTISER_WALLET_CREDITED' ||
      // Moderation notices written by the admin panel: message-only, no post/comment to look up.
      type === 'CONTENT_REMOVED' ||
      type === 'ACCOUNT_SUSPENDED' ||
      type === 'WARNING'
    ) {
      return {
        ...activity,
        content: notificationMessage,
        postId: null,
        businessPageId,
        sourceUser: sourceUserWithPhotoUrl,
        targetUser: targetUserWithPhotoUrl,
      };
    }

    if (isMarketplaceActivity(type)) {
      return {
        ...activity,
        ...(await getDetailsFromListing(sourceId)),
        sourceUser: sourceUserWithPhotoUrl,
        targetUser: targetUserWithPhotoUrl,
      };
    }

    const { content, postId } = await getDetailsFromPostOrComment(type, sourceId, targetId);
    return {
      ...activity,
      content,
      postId,
      sourceUser: sourceUserWithPhotoUrl,
      targetUser: targetUserWithPhotoUrl,
    };
  });

  return Promise.all(notificationsPromises);
}
