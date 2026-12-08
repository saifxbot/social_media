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
  const conversationId = req.query.id as string;

  if (req.method === 'PATCH') {
    try {
      const conversation = await prisma.conversation.findUnique({
        where: { id: conversationId },
        select: { participant1Id: true, participant2Id: true },
      });

      if (!conversation) {
        return res.status(404).json({ error: 'Conversation not found' });
      }

      if (conversation.participant1Id !== userId && conversation.participant2Id !== userId) {
        return res.status(403).json({ error: 'Forbidden' });
      }

      const action = req.body?.action || 'archive';
      const isArchived = action === 'archive';
      // Figure out which participant the user is
      const dataToUpdate =
        conversation.participant1Id === userId ? { participant1Archived: isArchived } : { participant2Archived: isArchived };

      await prisma.conversation.update({
        where: { id: conversationId },
        data: dataToUpdate,
      });

      return res.status(200).json({ success: true });
    } catch (error) {
      console.error('Error archiving conversation:', error);
      return res.status(500).json({ error: 'Failed to archive conversation' });
    }
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
