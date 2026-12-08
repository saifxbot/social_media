// No 'server-only' guard: it throws under the Pages Router, and this module is used by
// src/pages/api/messages and the socket server (src/lib/websocket.ts via src/pages/api/socket).
import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { UserModerationStatus } from '@prisma/client';

export interface ActiveSanction {
  status: typeof UserModerationStatus.BANNED | typeof UserModerationStatus.SUSPENDED | 'RESTRICTED';
  code: 'ACCOUNT_BANNED' | 'ACCOUNT_SUSPENDED' | 'ACCOUNT_RESTRICTED';
  suspendedUntil: Date | null;
  message: string;
}

/**
 * Re-checks a user's moderation status against the DB, not the JWT (which is only
 * filled in at login), so a ban or suspension an admin applies mid-session blocks
 * the user's next post/comment/upload instead of waiting for them to log in again.
 */
export async function getActiveSanction(userId: string): Promise<ActiveSanction | null> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { moderationStatus: true, suspendedUntil: true, restrictedUntil: true },
  });

  if (!user) return null;

  if (user.moderationStatus === UserModerationStatus.BANNED) {
    return {
      status: UserModerationStatus.BANNED,
      code: 'ACCOUNT_BANNED',
      suspendedUntil: null,
      message: 'Your account has been banned.',
    };
  }

  // A suspension with no end date is open-ended (lasts until an admin lifts it), not expired.
  if (
    user.moderationStatus === UserModerationStatus.SUSPENDED &&
    (!user.suspendedUntil || user.suspendedUntil > new Date())
  ) {
    return {
      status: UserModerationStatus.SUSPENDED,
      code: 'ACCOUNT_SUSPENDED',
      suspendedUntil: user.suspendedUntil,
      message: user.suspendedUntil
        ? `Your account is suspended until ${user.suspendedUntil.toISOString()}.`
        : 'Your account is suspended.',
    };
  }

  // A restriction (restrictedUntil in the future) makes the account read-only: unlike a
  // ban or suspension it doesn't sign the user out, it only blocks creating content.
  if (user.restrictedUntil && user.restrictedUntil > new Date()) {
    return {
      status: 'RESTRICTED',
      code: 'ACCOUNT_RESTRICTED',
      suspendedUntil: null,
      message: `Your account is restricted until ${user.restrictedUntil.toISOString()}.`,
    };
  }

  return null;
}

/** Body sent back to a sanctioned user, shared by App Router, Pages Router and socket handlers. */
export function sanctionErrorBody(sanction: ActiveSanction) {
  return {
    error: sanction.message,
    code: sanction.code,
    suspendedUntil: sanction.suspendedUntil?.toISOString() ?? null,
  };
}

/**
 * App Router helper: returns a 403 response if the user is banned or suspended,
 * otherwise null. Usage: `const blocked = await rejectIfSanctioned(user.id); if (blocked) return blocked;`
 */
export async function rejectIfSanctioned(userId: string): Promise<NextResponse | null> {
  const sanction = await getActiveSanction(userId);
  return sanction ? NextResponse.json(sanctionErrorBody(sanction), { status: 403 }) : null;
}

/**
 * Rejects a new comment when comments are switched off for the target: the post's own
 * `allowComment`, or an admin's "Disable Comments for Video" (CNT-005) on the video itself
 * or on any video carried by the post. Feed posts link to their video either by
 * `Video.postId` or by matching `originalFile` to the post's VIDEO media, so check both.
 */
export async function rejectIfCommentsDisabled(target: {
  postId?: number | null;
  videoId?: number | null;
}): Promise<NextResponse | null> {
  const closed = NextResponse.json(
    { error: 'Comments are turned off for this content.', code: 'COMMENTS_DISABLED' },
    { status: 403 },
  );

  if (target.videoId) {
    const video = await prisma.video.findUnique({
      where: { id: target.videoId },
      select: { isCommentsDisabled: true, post: { select: { allowComment: true } } },
    });
    if (video?.isCommentsDisabled || video?.post?.allowComment === false) return closed;
  }

  if (target.postId) {
    const post = await prisma.post.findUnique({
      where: { id: target.postId },
      select: { allowComment: true, visualMedia: { where: { type: 'VIDEO' }, select: { fileName: true } } },
    });
    if (!post) return null;
    if (!post.allowComment) return closed;

    const fileNames = post.visualMedia.map((m) => m.fileName);
    const disabledVideo = await prisma.video.findFirst({
      where: {
        isCommentsDisabled: true,
        OR: [{ postId: target.postId }, ...(fileNames.length ? [{ originalFile: { in: fileNames } }] : [])],
      },
      select: { id: true },
    });
    if (disabledVideo) return closed;
  }

  return null;
}
