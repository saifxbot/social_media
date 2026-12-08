import { NextApiRequest, NextApiResponse } from 'next';
import { getToken, decode } from 'next-auth/jwt';
import prisma from '@/lib/prisma/prisma';
import { areUsersBlocked } from '@/lib/user-blocks';
import { fileNameToUrl } from '@/lib/storage/fileNameToUrl';
import { validateDirectMessageGender } from '@/lib/genderRestriction';

async function resolveUserId(req: NextApiRequest): Promise<string | null> {
  const authHeader = req.headers['authorization'];
  let rawToken: string | undefined;

  if (authHeader?.startsWith('Bearer ')) {
    rawToken = authHeader.substring(7);
  } else {
    const secureCookieName = '__Secure-authjs.session-token';
    const devCookieName = 'authjs.session-token';
    const legacySecureCookieName = '__Secure-next-auth.session-token';
    const legacyDevCookieName = 'next-auth.session-token';

    rawToken =
      req.cookies[secureCookieName] ||
      req.cookies[devCookieName] ||
      req.cookies[legacySecureCookieName] ||
      req.cookies[legacyDevCookieName];
  }

  if (!rawToken) {
    return null;
  }

  const secrets = [process.env.AUTH_SECRET!, process.env.NEXTAUTH_SECRET!].filter(Boolean);
  const salts = [
    process.env.NODE_ENV === 'production' ? '__Secure-authjs.session-token' : 'authjs.session-token',
    process.env.NODE_ENV === 'production' ? '__Secure-next-auth.session-token' : 'next-auth.session-token',
  ];

  for (const secret of secrets) {
    for (const salt of salts) {
      try {
        const decoded = await decode({ token: rawToken, secret, salt });
        if (decoded?.sub || decoded?.id) {
          return (decoded.id as string) ?? decoded.sub ?? null;
        }
      } catch {
        // try next combination
      }
    }
  }

  return null;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const userId = await resolveUserId(req);

  if (!userId) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  const { id } = req.query;

  if (!id || typeof id !== 'string') {
    return res.status(400).json({ error: 'Conversation ID is required' });
  }

  if (req.method === 'GET') {
    try {
      // Verify user is part of this conversation
      const conversation = await prisma.conversation.findUnique({
        where: { id },
      });

      if (!conversation || (conversation.participant1Id !== userId && conversation.participant2Id !== userId)) {
        return res.status(403).json({ error: 'Access denied' });
      }

      const peerId = conversation.participant1Id === userId ? conversation.participant2Id : conversation.participant1Id;
      if (await areUsersBlocked(userId, peerId)) {
        return res.status(403).json({ error: 'Access denied' });
      }
      const genderCheck = await validateDirectMessageGender(userId, peerId);
      if (!genderCheck.isAllowed) {
        return res.status(403).json({ error: genderCheck.reason });
      }

      // Get pagination parameters
      const page = parseInt(req.query.page as string) || 1;
      const pageSize = 50;
      const skip = (page - 1) * pageSize;

      // Fetch messages with pagination (newest first)
      const messages = await prisma.message.findMany({
        where: { conversationId: id },
        include: {
          sender: {
            select: { id: true, name: true, image: true, username: true },
          },
          messageStatus: {
            where: { recipientId: userId },
            select: { isRead: true, readAt: true },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: pageSize,
      });

      // Reverse to get chronological order
      messages.reverse();

      // Format messages
      const formattedMessages = messages.map((message) => ({
        id: message.id,
        conversationId: message.conversationId,
        sender: message.sender,
        content: message.content,
        imageUrl: fileNameToUrl(message.imageFileName),
        createdAt: message.createdAt,
        isRead: message.messageStatus[0]?.isRead || false,
        readAt: message.messageStatus[0]?.readAt || null,
      }));

      // Get total message count
      const totalCount = await prisma.message.count({
        where: { conversationId: id },
      });

      return res.status(200).json({
        messages: formattedMessages,
        pagination: {
          page,
          pageSize,
          total: totalCount,
          totalPages: Math.ceil(totalCount / pageSize),
        },
      });
    } catch (error) {
      console.error('Error fetching messages:', error);
      return res.status(500).json({ error: 'Failed to fetch messages' });
    }
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
