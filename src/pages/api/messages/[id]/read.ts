import { NextApiRequest, NextApiResponse } from 'next';
import { getToken, decode } from 'next-auth/jwt';
import prisma from '@/lib/prisma/prisma';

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
    return res.status(400).json({ error: 'Message ID is required' });
  }

  if (req.method === 'PATCH') {
    try {
      // Verify the message exists and user is the recipient
      const messageStatus = await prisma.messageStatus.findFirst({
        where: {
          messageId: id,
          recipientId: userId,
        },
      });

      if (!messageStatus) {
        return res.status(404).json({ error: 'Message not found' });
      }

      // Mark all unread messages in this conversation as read
      const updated = await prisma.messageStatus.updateMany({
        where: {
          conversationId: messageStatus.conversationId,
          recipientId: userId,
          isRead: false,
        },
        data: {
          isRead: true,
          readAt: new Date(),
        },
      });

      return res.status(200).json(updated);
    } catch (error) {
      console.error('Error marking message as read:', error);
      return res.status(500).json({ error: 'Failed to mark message as read' });
    }
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
