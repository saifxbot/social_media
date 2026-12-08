import { NextApiRequest, NextApiResponse } from 'next';
import prisma from '@/lib/prisma/prisma';
import { getIO } from '@/lib/socket-io';
import { areUsersBlocked } from '@/lib/user-blocks';
import { resolvePagesApiUserId } from '@/lib/auth/resolvePagesApiUserId';
import { trackBusinessPageMessageIfApplicable } from '@/lib/analytics/server-event';
import { fileNameToUrl } from '@/lib/storage/fileNameToUrl';
import { validateGenderInteraction,validateDirectMessageGender } from '@/lib/genderRestriction';
import { getActiveSanction, sanctionErrorBody } from '@/lib/moderation/enforcement.service';
import { featureDisabledBody, isFeatureEnabled } from '@/lib/featureFlags';
import { FeatureFlagKey } from '@/lib/featureFlagKeys';


export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const userId = await resolvePagesApiUserId(req);

  if (!userId) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  if (req.method === 'POST') {
    try {
      const sanction = await getActiveSanction(userId);
      if (sanction) {
        return res.status(403).json(sanctionErrorBody(sanction));
      }
      if (!(await isFeatureEnabled(FeatureFlagKey.PRIVATE_MESSAGES_ENABLED))) {
        return res.status(403).json(featureDisabledBody(FeatureFlagKey.PRIVATE_MESSAGES_ENABLED));
      }

      const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
      const { conversationId, content, imageFileName } = body || {};
      const trimmedContent = typeof content === 'string' ? content.trim() : '';

      if (!conversationId || (!trimmedContent && !imageFileName)) {
        return res.status(400).json({ error: 'Conversation ID and content or image are required' });
      }

      // Verify user is part of this conversation
      const conversation = await prisma.conversation.findUnique({
        where: { id: conversationId },
      });

      if (!conversation || (conversation.participant1Id !== userId && conversation.participant2Id !== userId)) {
        return res.status(403).json({ error: 'Access denied' });
      }

      const recipientId =
        conversation.participant1Id === userId ? conversation.participant2Id : conversation.participant1Id;
      if (await areUsersBlocked(userId, recipientId)) {
        return res.status(403).json({ error: 'Messaging is unavailable between these users' });
      }
      const genderCheck = await validateDirectMessageGender(userId, recipientId);
      if (!genderCheck.isAllowed) {
        return res.status(403).json({ error: genderCheck.reason });
      }

      if (trimmedContent) {
        const { moderateContent, getModerationErrorMessage } = await import('@/lib/contentModeration');
        const moderation = await moderateContent(trimmedContent);
        if (!moderation.allowed) {
          return res.status(422).json({ error: getModerationErrorMessage(moderation) });
        }
      }

      // Create message
      const message = await prisma.message.create({
        data: {
          conversationId,
          senderId: userId,
          content: trimmedContent || null,
          imageFileName: imageFileName || null,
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

      // Update conversation last message
      await prisma.conversation.update({
        where: { id: conversationId },
        data: {
          lastMessageId: message.id,
          lastMessageAt: new Date(),
          participant1Archived: false,
          participant2Archived: false,
        },
      });

      void trackBusinessPageMessageIfApplicable(userId, recipientId);

      // Emit via Socket.io if available (do not fail HTTP response if emit fails)
      try {
        const io = getIO();
        if (io && typeof io.to === 'function') {
          const payload = {
            id: message.id,
            conversationId,
            sender: message.sender,
            content: message.content,
            imageUrl: fileNameToUrl(message.imageFileName),
            createdAt: message.createdAt,
            isRead: false,
          };
          io.to(`conversation:${conversationId}`).emit('message:receive', payload);
          io.to(`user:${recipientId}`).emit('message:receive', payload);
          io.to(`user:${userId}`).emit('message:receive', payload);
        }
      } catch (socketError) {
        console.warn('Failed to emit message via Socket.io:', socketError);
      }

      return res.status(201).json({
        id: message.id,
        conversationId: message.conversationId,
        sender: message.sender,
        content: message.content,
        imageUrl: fileNameToUrl(message.imageFileName),
        createdAt: message.createdAt,
        isRead: false,
      });
    } catch (error: any) {
      console.error('Error creating message:', error);
      return res.status(500).json({
        error: 'Failed to create message',
        details: error?.message || String(error),
      });
    }
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
