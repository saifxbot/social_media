import { NextApiRequest, NextApiResponse } from 'next';
import prisma from '@/lib/prisma/prisma';
import { activeUserWhere, areUsersBlocked, getBlockedPeerIds } from '@/lib/user-blocks';
import { resolvePagesApiUserId } from '@/lib/auth/resolvePagesApiUserId';
import { fileNameToUrl } from '@/lib/storage/fileNameToUrl';
import { validateGenderInteraction,validateDirectMessageGender } from '@/lib/genderRestriction';
import { featureDisabledBody, isFeatureEnabled } from '@/lib/featureFlags';
import { getActiveSanction, sanctionErrorBody } from '@/lib/moderation/enforcement.service';
import { FeatureFlagKey } from '@/lib/featureFlagKeys';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const userId = await resolvePagesApiUserId(req);

  if (!userId) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  if (req.method === 'GET') {
    try {
      const blockedPeerIds = new Set(await getBlockedPeerIds(userId));
      // Get all conversations for the current user
      const conversations = await prisma.conversation.findMany({
        // Conversations with a banned or deleted account are left out.
        where: {
          OR: [
            { participant1Id: userId, participant2: activeUserWhere },
            { participant2Id: userId, participant1: activeUserWhere },
          ],
        },
        include: {
          participant1: {
            select: {
              id: true,
              name: true,
              image: true,
              username: true,
            },
          },
          participant2: {
            select: {
              id: true,
              name: true,
              image: true,
              username: true,
            },
          },
          messages: {
            take: 1,
            orderBy: { createdAt: 'desc' },
            select: {
              id: true,
              content: true,
              imageFileName: true,
              createdAt: true,
              sender: {
                select: { id: true, name: true },
              },
            },
          },
          messageStatuses: {
            where: { recipientId: userId, isRead: false },
            select: { id: true },
          },
        },
        orderBy: { lastMessageAt: 'desc' },
      });

      // Format conversations for response, omitting anyone either side has blocked.
      const checkedConversations = await Promise.all(
        conversations.map(async (conversation) => {
          const otherParticipant =
            conversation.participant1Id === userId ? conversation.participant2 : conversation.participant1;
          const lastMessage = conversation.messages[0];
          const genderCheck = await validateDirectMessageGender(userId, otherParticipant.id);

          return {
            conversation: {
              id: conversation.id,
              otherParticipant,
              isBlocked: blockedPeerIds.has(otherParticipant.id),
              isArchived: conversation.participant1Id === userId ? conversation.participant1Archived : conversation.participant2Archived,
              lastMessage: lastMessage
                ? {
                    id: lastMessage.id,
                    content: lastMessage.content,
                    imageUrl: fileNameToUrl(lastMessage.imageFileName),
                    createdAt: lastMessage.createdAt,
                    sender: lastMessage.sender,
                  }
                : null,
              unreadCount: conversation.messageStatuses.length,
              lastMessageAt: conversation.lastMessageAt,
              createdAt: conversation.createdAt,
            },
            isGenderAllowed: genderCheck.isAllowed,
          };
        }),
      );

      const formattedConversations = checkedConversations
        .filter(({ conversation, isGenderAllowed }) => !conversation.isBlocked && isGenderAllowed)
        .map(({ conversation }) => conversation);

      return res.status(200).json(formattedConversations);
    } catch (error) {
      console.error('Error fetching conversations:', error);
      return res.status(500).json({ error: 'Failed to fetch conversations' });
    }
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

      const { participantId } = req.body;

      if (!participantId) {
        return res.status(400).json({ error: 'Participant ID is required' });
      }

      if (participantId === userId) {
        return res.status(400).json({ error: 'Cannot create conversation with yourself' });
      }
      const participantExists = await prisma.user.count({ where: { id: participantId } });
      if (!participantExists || (await areUsersBlocked(userId, participantId))) {
        return res.status(404).json({ error: 'Participant not found' });
      }

      // Validate gender interaction rules for messaging
      const genderCheck = await validateDirectMessageGender(userId, participantId);
      if (!genderCheck.isAllowed) {
        return res.status(403).json({ error: genderCheck.reason });
      }

      // Check if conversation already exists
      let conversation = await prisma.conversation.findFirst({
        where: {
          OR: [
            {
              participant1Id: userId,
              participant2Id: participantId,
            },
            {
              participant1Id: participantId,
              participant2Id: userId,
            },
          ],
        },
      });

      // Create conversation if it doesn't exist
      if (!conversation) {
        conversation = await prisma.conversation.create({
          data: {
            participant1Id: userId,
            participant2Id: participantId,
          },
        });
      }

      return res.status(200).json(conversation);
    } catch (error) {
      console.error('Error creating conversation:', error);
      return res.status(500).json({ error: 'Failed to create conversation' });
    }
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
