import 'server-only';
import prisma from '@/lib/prisma/prisma';
import { Prisma } from '@prisma/client';
import { deletePostWithMedia } from '@/lib/posts/deletePost';
import { deleteObject } from '@/lib/storage/deleteObject';
import { bunnyDeleteVideo } from '@/lib/bunny';
import { isTieredPath, renditionFamily } from '@/lib/media/tiering';
import { deleteTieredMediaIfUnused } from '@/lib/media/tieredUsage';
import { revokeAppleRefreshToken } from '@/lib/apple-auth';
import { setSessionsRevokedAt } from '@/lib/moderation/sanctionCache';

/** Prisma's "foreign key constraint failed": something still references the user row. */
const FK_VIOLATION = 'P2003';

async function deleteVideosWithFiles(userId: string) {
  const videos = await prisma.video.findMany({
    where: { uploaderId: userId },
    select: { id: true, originalFile: true, videoFileName: true, transcodes: { select: { filePath: true } } },
  });

  for (const video of videos) {
    await prisma.video.delete({ where: { id: video.id } });
    await bunnyDeleteVideo(String(video.id)).catch((e) => console.error(`[purge] bunny video ${video.id}:`, e));

    const files = [video.originalFile, video.videoFileName, ...video.transcodes.map((t) => t.filePath)];
    const tiered = [...new Map(files.filter(isTieredPath).map((p) => [renditionFamily(p)[0], p])).values()];
    await Promise.allSettled(tiered.map((filePath) => deleteTieredMediaIfUnused(filePath)));
  }
  return videos.length;
}

async function deletePostsWithFiles(userId: string) {
  const posts = await prisma.post.findMany({ where: { userId }, select: { id: true } });
  for (const { id } of posts) await deletePostWithMedia(id);
  return posts.length;
}

/** Profile and cover photos are posts too (already gone); this catches any that are not. */
async function deleteProfileImages(userId: string) {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { profilePhoto: true, coverPhoto: true } });
  // Presets are external URLs, not stored files.
  const files = [user?.profilePhoto, user?.coverPhoto].filter((f): f is string => Boolean(f) && !f!.startsWith('http'));
  await Promise.allSettled(files.map((fileName) => deleteObject(fileName)));
}

/** Rows that block `user.delete` because their relation has no cascade. */
async function clearRestrictingRows(userId: string) {
  await prisma.$transaction([
    prisma.watchHistory.deleteMany({ where: { userId } }),
    prisma.videoView.deleteMany({ where: { userId } }),
    prisma.importJob.deleteMany({ where: { userId } }),
  ]);
}

/** Last resort when moderation history still points at the user: keep the row, strip the person. */
async function anonymizeUser(userId: string, now: Date) {
  await prisma.$transaction([
    prisma.account.deleteMany({ where: { userId } }),
    prisma.session.deleteMany({ where: { userId } }),
    prisma.userSession.deleteMany({ where: { userId } }),
    prisma.follow.deleteMany({ where: { OR: [{ followerId: userId }, { followingId: userId }] } }),
    prisma.friendRequest.deleteMany({ where: { OR: [{ senderId: userId }, { receiverId: userId }] } }),
    prisma.userBlock.deleteMany({ where: { OR: [{ blockerId: userId }, { blockedId: userId }] } }),
    prisma.userInterest.deleteMany({ where: { userId } }),
    prisma.postLike.deleteMany({ where: { userId } }),
    prisma.commentLike.deleteMany({ where: { userId } }),
    prisma.videoLike.deleteMany({ where: { userId } }),
    prisma.videoComment.deleteMany({ where: { userId } }),
    prisma.comment.deleteMany({ where: { userId } }),
    prisma.message.deleteMany({ where: { senderId: userId } }),
    prisma.conversation.deleteMany({ where: { OR: [{ participant1Id: userId }, { participant2Id: userId }] } }),
    prisma.activity.deleteMany({ where: { OR: [{ sourceUserId: userId }, { targetUserId: userId }] } }),
    prisma.channel.deleteMany({ where: { ownerId: userId } }),
    prisma.marketplaceListing.deleteMany({ where: { sellerId: userId } }),
    prisma.user.update({
      where: { id: userId },
      data: {
        name: 'Deleted User',
        email: null,
        emailVerified: null,
        username: null,
        image: null,
        coverPhoto: null,
        profilePhoto: null,
        address: null,
        country: null,
        locationSource: null,
        bio: null,
        birthDate: null,
        gender: null,
        phoneNumber: null,
        relationshipStatus: null,
        website: null,
        company: null,
        levelOfEducation: null,
        position: null,
        studyField: null,
        password: null,
        mfaSecret: null,
        isMfaEnabled: false,
        googleAccountId: null,
        googleRefreshToken: null,
        googleScopes: null,
        googleTokenUpdatedAt: null,
        importSourceId: null,
        deletedAt: now,
      },
    }),
  ]);
}

/**
 * Permanently removes an account whose grace period has ended, together with everything tied to
 * it: posts and videos (with their stored files), comments, likes, messages, follows, listings and
 * the rest that cascades from the user row. If moderation history (reports, appeals, violations)
 * still references the user, the row is kept but anonymized so that history stays intact.
 */
export async function purgeAccount(userId: string): Promise<'deleted' | 'anonymized'> {
  const now = new Date();
  await setSessionsRevokedAt(userId, now);

  // The Account rows go with the user, so read the Apple refresh token first.
  const appleAccount = await prisma.account.findFirst({
    where: { userId, provider: 'apple', refresh_token: { not: null } },
    select: { refresh_token: true },
  });

  const [posts, videos] = [await deletePostsWithFiles(userId), await deleteVideosWithFiles(userId)];
  await deleteProfileImages(userId);
  await clearRestrictingRows(userId);

  let outcome: 'deleted' | 'anonymized' = 'deleted';
  try {
    await prisma.user.delete({ where: { id: userId } });
  } catch (error) {
    if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== FK_VIOLATION) throw error;
    await anonymizeUser(userId, now);
    outcome = 'anonymized';
  }

  // Apple requires the Sign in with Apple grant to be revoked on deletion. Best-effort: the account is already gone.
  if (appleAccount?.refresh_token) await revokeAppleRefreshToken(appleAccount.refresh_token);

  await prisma.userDeletionJob.updateMany({
    where: { userId, status: { in: ['PENDING', 'PROCESSING'] } },
    data: { status: 'COMPLETED', completedAt: now, confirmedBy: userId, affectedCounts: JSON.stringify({ posts, videos, outcome }) },
  });
  return outcome;
}
