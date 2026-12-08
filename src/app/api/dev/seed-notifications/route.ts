/**
 * POST /api/dev/seed-notifications
 * Seeds test notifications for the currently logged-in user.
 * Only available in development mode.
 */

import { getServerUser } from '@/lib/getServerUser';
import prisma from '@/lib/prisma/prisma';
import { NextResponse } from 'next/server';

export async function POST() {
  if (process.env.NODE_ENV !== 'development') {
    return NextResponse.json({ error: 'Not available in production' }, { status: 403 });
  }

  const [currentUser] = await getServerUser();
  if (!currentUser) return NextResponse.json({}, { status: 401 });

  // Find or create a "sender" user to act as the notification source
  let sender = await prisma.user.findFirst({
    where: { id: { not: currentUser.id } },
    select: { id: true, name: true, username: true },
  });

  if (!sender) {
    return NextResponse.json({ error: 'No other users found. Create at least one other user first.' }, { status: 400 });
  }

  // Find or create a post belonging to the current user
  let targetPost = await prisma.post.findFirst({
    where: { userId: currentUser.id },
    select: { id: true },
  });

  if (!targetPost) {
    targetPost = await prisma.post.create({
      data: {
        userId: currentUser.id,
        content: 'This is a test post for notification seeds.',
      },
      select: { id: true },
    });
  }

  // Find or create a comment on that post
  let targetComment = await prisma.comment.findFirst({
    where: { postId: targetPost.id, userId: sender.id },
    select: { id: true },
  });

  if (!targetComment) {
    targetComment = await prisma.comment.create({
      data: {
        postId: targetPost.id,
        userId: sender.id,
        content: 'Great post! This is a test comment.',
      },
      select: { id: true },
    });
  }

  // Delete any existing seeded notifications to avoid duplicates
  await prisma.activity.deleteMany({
    where: {
      targetUserId: currentUser.id,
      sourceUserId: sender.id,
    },
  });

  // Seed a variety of notification types
  await prisma.activity.createMany({
    data: [
      // Follow notification
      {
        type: 'CREATE_FOLLOW',
        sourceId: 1,
        sourceUserId: sender.id,
        targetUserId: currentUser.id,
        isNotificationRead: false,
        createdAt: new Date(Date.now() - 2 * 60 * 1000), // 2 min ago
      },
      // Post like notification
      {
        type: 'POST_LIKE',
        sourceId: 1,
        targetId: targetPost.id,
        sourceUserId: sender.id,
        targetUserId: currentUser.id,
        isNotificationRead: false,
        createdAt: new Date(Date.now() - 15 * 60 * 1000), // 15 min ago
      },
      // Comment notification
      {
        type: 'CREATE_COMMENT',
        sourceId: targetComment.id,
        targetId: targetPost.id,
        sourceUserId: sender.id,
        targetUserId: currentUser.id,
        isNotificationRead: false,
        createdAt: new Date(Date.now() - 1 * 60 * 60 * 1000), // 1 h ago
      },
      // Comment like notification (read)
      {
        type: 'COMMENT_LIKE',
        sourceId: 1,
        targetId: targetComment.id,
        sourceUserId: sender.id,
        targetUserId: currentUser.id,
        isNotificationRead: true,
        createdAt: new Date(Date.now() - 3 * 60 * 60 * 1000), // 3 h ago
      },
      // Post mention notification
      {
        type: 'POST_MENTION',
        sourceId: targetPost.id,
        targetId: targetPost.id,
        sourceUserId: sender.id,
        targetUserId: currentUser.id,
        isNotificationRead: true,
        createdAt: new Date(Date.now() - 14 * 60 * 60 * 1000), // 14 h ago
      },
    ],
  });

  return NextResponse.json({ seeded: 5, sender: sender.name });
}
