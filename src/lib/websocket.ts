import { Server as HTTPServer } from 'http';
import { Server as SocketIOServer, Socket } from 'socket.io';
import { areUsersBlocked, visibleUserWhere } from '@/lib/user-blocks';
import { resolveSocketUserId } from '@/lib/auth/socketAuth';
import { shouldCreateContentNotification } from '@/lib/notification-preferences';
import { trackBusinessPageMessageIfApplicable } from '@/lib/analytics/server-event';
import { fileNameToUrl } from '@/lib/storage/fileNameToUrl';
import { validateGenderInteraction,validateDirectMessageGender } from '@/lib/genderRestriction';
import { getActiveSanction } from '@/lib/moderation/enforcement.service';
import prisma from '@/lib/prisma/prisma';
import { getIO, setIO } from './socket-io';
import { featureDisabledBody, isFeatureEnabled } from '@/lib/featureFlags';
import { FeatureFlagKey } from '@/lib/featureFlagKeys';
import { recordUserActivation } from '@/lib/analytics/record-user-activation';

const MESSAGING_UNAVAILABLE = 'Messaging is unavailable between these users';

/** Why `userId` can't message in this conversation, or null when they can. */
async function conversationInteractionError(conversationId: string, userId: string): Promise<string | null> {
  const conversation = await prisma.conversation.findUnique({
    where: { id: conversationId },
    select: { participant1Id: true, participant2Id: true },
  });
  if (!conversation || (conversation.participant1Id !== userId && conversation.participant2Id !== userId)) {
    return MESSAGING_UNAVAILABLE;
  }
  const peerId = conversation.participant1Id === userId ? conversation.participant2Id : conversation.participant1Id;
  if (await areUsersBlocked(userId, peerId)) return MESSAGING_UNAVAILABLE;
  const genderCheck = await validateDirectMessageGender(userId, peerId);
  return genderCheck.isAllowed ? null : genderCheck.reason || MESSAGING_UNAVAILABLE;
}

async function canInteractInConversation(conversationId: string, userId: string): Promise<boolean> {
  return (await conversationInteractionError(conversationId, userId)) === null;
}

export function initializeSocket(server: HTTPServer): SocketIOServer {
  const existing = getIO();
  if (existing) {
    return existing;
  }

  const io = new SocketIOServer(server, {
    path: '/socket.io',
    cors: {
      origin: (origin, callback) => {
        // Allow mobile apps (no origin / undefined / null) and web clients
        callback(null, true);
      },
      methods: ['GET', 'POST'],
      credentials: true,
    },
  });
  setIO(io);

  // Middleware to authenticate socket connections
  io.use(async (socket, next) => {
    const authorization = socket.handshake.headers.authorization;
    const userId = await resolveSocketUserId({
      cookieHeader: socket.handshake.headers.cookie,
      authorization: Array.isArray(authorization) ? authorization[0] : authorization,
      authToken: typeof socket.handshake.auth.token === 'string' ? socket.handshake.auth.token : undefined,
    });
    if (!userId) {
      return next(new Error('Authentication failed'));
    }
    socket.data.userId = userId;
    next();
  });

  // Connection handler
  io.on('connection', (socket: Socket) => {
    console.log(`User ${socket.data.userId} connected`);

    // Join user's personal room for notifications
    socket.join(`user:${socket.data.userId}`);

    // Handle message send event
    socket.on(
      'message:send',
      async (
        data: { conversationId: string; content: string; imageFileName?: string },
        ack?: (response: any) => void,
      ) => {
        try {
          const { conversationId, content, imageFileName } = data || {};
          const trimmedContent = typeof content === 'string' ? content.trim() : '';
          const senderId = socket.data.userId;

          const sanction = await getActiveSanction(senderId);
          if (sanction) {
            const errPayload = { message: sanction.message, code: sanction.code };
            if (typeof ack === 'function') ack({ success: false, ...errPayload });
            socket.emit('error', errPayload);
            return;
          }
          if (!(await isFeatureEnabled(FeatureFlagKey.PRIVATE_MESSAGES_ENABLED))) {
            const { error: message, ...rest } = featureDisabledBody(FeatureFlagKey.PRIVATE_MESSAGES_ENABLED);
            const errPayload = { message, ...rest };
            if (typeof ack === 'function') ack({ success: false, ...errPayload });
            socket.emit('error', errPayload);
            return;
          }

          if (!conversationId || (!trimmedContent && !imageFileName)) {
            const errPayload = { message: 'Content or image is required' };
            if (typeof ack === 'function') ack({ success: false, ...errPayload });
            socket.emit('error', errPayload);
            return;
          }

          // Validate conversation access
          const conversation = await prisma.conversation.findUnique({
            where: { id: conversationId },
          });

          if (!conversation) {
            const errPayload = { message: 'Conversation not found' };
            if (typeof ack === 'function') ack({ success: false, ...errPayload });
            socket.emit('error', errPayload);
            return;
          }

          if (conversation.participant1Id !== senderId && conversation.participant2Id !== senderId) {
            const errPayload = { message: 'Access denied' };
            if (typeof ack === 'function') ack({ success: false, ...errPayload });
            socket.emit('error', errPayload);
            return;
          }

          const recipientId =
            conversation.participant1Id === senderId ? conversation.participant2Id : conversation.participant1Id;
          const interactionError = await conversationInteractionError(conversationId, senderId);
          if (interactionError) {
            const errPayload = { message: interactionError };
            if (typeof ack === 'function') ack({ success: false, ...errPayload });
            socket.emit('error', errPayload);
            return;
          }

          if (trimmedContent) {
            const { moderateContent, getModerationErrorMessage } = await import('@/lib/contentModeration');
            const moderation = await moderateContent(trimmedContent);
            if (!moderation.allowed) {
              const errPayload = { message: getModerationErrorMessage(moderation) };
              if (typeof ack === 'function') ack({ success: false, ...errPayload });
              socket.emit('message:error', errPayload);
              socket.emit('error', errPayload);
              return;
            }
          }

          // Create message
          const message = await prisma.message.create({
            data: {
              conversationId,
              senderId,
              content: trimmedContent || null,
              ...(imageFileName ? { imageFileName } : {}),
            },
            include: {
              sender: {
                select: { id: true, name: true, image: true, username: true },
              },
            },
          });

          // Create message status for recipient
          await prisma.messageStatus.create({
            data: {
              messageId: message.id,
              conversationId,
              recipientId,
              isRead: false,
            },
          });

          // Update conversation last message and unarchive for both participants
          await prisma.conversation.update({
            where: { id: conversationId },
            data: {
              lastMessageId: message.id,
              lastMessageAt: new Date(),
              participant1Archived: false,
              participant2Archived: false,
            },
          });

          try {
            await trackBusinessPageMessageIfApplicable(senderId, recipientId);
          } catch (analyticsErr) {
            console.warn('Analytics tracking error in socket message:send:', analyticsErr);
          }

          const messagePayload = {
            id: message.id,
            conversationId,
            sender: message.sender,
            content: message.content,
            imageUrl: fileNameToUrl(message.imageFileName),
            createdAt: message.createdAt,
            isRead: false,
          };

          // Emit message to conversation room and to both participants' personal rooms
          io?.to(`conversation:${conversationId}`).emit('message:receive', messagePayload);
          io?.to(`user:${recipientId}`).emit('message:receive', messagePayload);
          io?.to(`user:${senderId}`).emit('message:receive', messagePayload);

          if (typeof ack === 'function') {
            ack({ success: true, data: messagePayload });
          }
        } catch (error: any) {
          console.error('Error sending message via WebSocket:', error);
          const errPayload = {
            message: 'Failed to send message',
            details: error?.message || String(error),
          };
          if (typeof ack === 'function') {
            ack({ success: false, ...errPayload });
          }
          socket.emit('error', errPayload);
        }
      },
    );

    // Handle conversation join
    socket.on('conversation:join', async (conversationId: string) => {
      const conversation = await prisma.conversation.findUnique({
        where: { id: conversationId },
        select: { participant1Id: true, participant2Id: true },
      });
      if (conversation && (await canInteractInConversation(conversationId, socket.data.userId))) {
        socket.join(`conversation:${conversationId}`);
      }
    });

    // Handle conversation leave
    socket.on('conversation:leave', (conversationId: string) => {
      socket.leave(`conversation:${conversationId}`);
    });

    // Handle live room join
    socket.on('live:join', async (data: { postId: number }) => {
      const { postId } = data;
      const roomName = `live:${postId}`;

      try {
        const post = await prisma.post.findUnique({ where: { id: postId }, select: { userId: true } });
        if (!post || (await areUsersBlocked(socket.data.userId, post.userId))) {
          socket.emit('error', { message: 'Live stream not found' });
          return;
        }
        socket.join(roomName);
        console.log(`User ${socket.data.userId} joined live chat room: ${roomName}`);
        // Fetch last 50 comments for this post to seed the stream chat history
        const comments = await prisma.comment.findMany({
          where: { postId, user: visibleUserWhere(socket.data.userId) },
          orderBy: { createdAt: 'asc' },
          take: 50,
          select: {
            id: true,
            content: true,
            createdAt: true,
            userId: true,
            user: {
              select: {
                id: true,
                name: true,
                username: true,
                image: true,
              },
            },
          },
        });

        // Fetch total likes count and check if the current user has liked it
        const [likeCount, userLike] = await Promise.all([
          prisma.postLike.count({ where: { postId } }),
          prisma.postLike.findUnique({
            where: {
              userId_postId: {
                userId: socket.data.userId,
                postId,
              },
            },
          }),
        ]);

        // Send history back to the joining socket only
        socket.emit('live:history', {
          comments,
          likeCount,
          isLiked: !!userLike,
        });
      } catch (err) {
        console.error('Error joining live room:', err);
      }
    });

    // Handle live room leave
    socket.on('live:leave', (data: { postId: number }) => {
      const { postId } = data;
      const roomName = `live:${postId}`;
      socket.leave(roomName);
      console.log(`User ${socket.data.userId} left live chat room: ${roomName}`);
    });

    // Handle live comment submission
    socket.on('live:comment', async (data: { postId: number; content: string }) => {
      try {
        const { postId, content } = data;
        const userId = socket.data.userId;

        const sanction = await getActiveSanction(userId);
        if (sanction) {
          socket.emit('error', { message: sanction.message, code: sanction.code });
          return;
        }
        if (!(await isFeatureEnabled(FeatureFlagKey.COMMENTS_ENABLED))) {
          const { error: message, ...rest } = featureDisabledBody(FeatureFlagKey.COMMENTS_ENABLED);
          socket.emit('error', { message, ...rest });
          return;
        }

        if (!content || content.trim().length === 0) {
          socket.emit('error', { message: 'Comment content cannot be empty' });
          return;
        }
        const post = await prisma.post.findUnique({ where: { id: postId }, select: { userId: true } });
        if (!post || (await areUsersBlocked(userId, post.userId))) {
          socket.emit('error', { message: 'Live stream not found' });
          return;
        }

        const { moderateContent, getModerationErrorMessage } = await import('@/lib/contentModeration');
        const moderation = await moderateContent(content.trim());
        if (!moderation.allowed) {
          socket.emit('error', { message: getModerationErrorMessage(moderation) });
          return;
        }

        // Insert comment in database
        const comment = await prisma.comment.create({
          data: {
            content: content.trim(),
            userId,
            postId,
          },
          select: {
            id: true,
            content: true,
            createdAt: true,
            userId: true,
            user: {
              select: {
                id: true,
                name: true,
                username: true,
                image: true,
              },
            },
          },
        });
        await recordUserActivation(userId, 'comment_submitted', comment.createdAt);

        // Broadcast to all clients in the live stream room
        io?.to(`live:${postId}`).emit('live:comment_received', comment);
      } catch (error) {
        console.error('Error creating live comment:', error);
        socket.emit('error', { message: 'Failed to send comment' });
      }
    });

    // Handle live stream liking
    socket.on('live:like', async (data: { postId: number }) => {
      try {
        const { postId } = data;
        const userId = socket.data.userId;
        const post = await prisma.post.findUnique({ where: { id: postId }, select: { userId: true } });
        if (!post || (await areUsersBlocked(userId, post.userId))) {
          socket.emit('error', { message: 'Live stream not found' });
          return;
        }

        // Toggle like: check if already liked
        const userLike = await prisma.postLike.findUnique({
          where: {
            userId_postId: {
              userId,
              postId,
            },
          },
        });

        let isLiked = false;
        if (userLike) {
          // Unlike
          await prisma.postLike.delete({
            where: {
              userId_postId: {
                userId,
                postId,
              },
            },
          });
          // Delete activity
          await prisma.activity.deleteMany({
            where: {
              type: 'POST_LIKE',
              sourceUserId: userId,
              sourceId: userLike.id,
              targetId: postId,
            },
          });
          isLiked = false;
        } else {
          // Like
          const newLike = await prisma.postLike.create({
            data: {
              userId,
              postId,
            },
          });
          await recordUserActivation(userId, 'like_added', newLike.createdAt);
          isLiked = true;

          // Record a 'POST_LIKE' activity
          const postOwner = await prisma.post.findUnique({
            where: { id: postId },
            select: { userId: true },
          });
          if (
            postOwner &&
            (await shouldCreateContentNotification({
              sourceUserId: userId,
              targetUserId: postOwner.userId,
            }))
          ) {
            await prisma.activity.create({
              data: {
                type: 'POST_LIKE',
                sourceId: newLike.id,
                sourceUserId: userId,
                targetId: postId,
                targetUserId: postOwner.userId,
              },
            });
          }
        }

        // Get total likes count
        const likeCount = await prisma.postLike.count({
          where: { postId },
        });

        // Broadcast like update to all clients in the live stream room
        io?.to(`live:${postId}`).emit('live:like_received', {
          postId,
          userId,
          isLiked,
          likeCount,
        });
      } catch (error) {
        console.error('Error updating live like:', error);
        socket.emit('error', { message: 'Failed to update like' });
      }
    });

    // Handle message read
    socket.on('message:read', async (data: { messageId: string; conversationId: string }) => {
      try {
        const { messageId, conversationId } = data;
        const recipientId = socket.data.userId;

        await prisma.messageStatus.updateMany({
          where: {
            messageId,
            recipientId,
          },
          data: {
            isRead: true,
            readAt: new Date(),
          },
        });

        // Notify sender that message was read
        io?.to(`conversation:${conversationId}`).emit('message:read', {
          messageId,
        });
      } catch (error) {
        console.error('Error marking message as read:', error);
      }
    });

    // Handle typing indicator
    socket.on('typing:start', async (conversationId: string) => {
      if (await canInteractInConversation(conversationId, socket.data.userId)) {
        socket.to(`conversation:${conversationId}`).emit('typing:start', {
          userId: socket.data.userId,
        });
      }
    });

    socket.on('typing:stop', async (conversationId: string) => {
      if (await canInteractInConversation(conversationId, socket.data.userId)) {
        socket.to(`conversation:${conversationId}`).emit('typing:stop', {
          userId: socket.data.userId,
        });
      }
    });

    // Handle disconnect
    socket.on('disconnect', () => {
      console.log(`User ${socket.data.userId} disconnected`);
    });
  });

  return io;
}
