import prisma from '@/lib/prisma/prisma';
import { getServerUser } from '@/lib/getServerUser';

export async function DELETE() {
  try {
    const [user] = await getServerUser();

    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    await prisma.watchHistory.deleteMany({
      where: {
        userId: user.id,
      },
    });

    return Response.json({ ok: true });
  } catch (error) {
    console.error('Error clearing watch history:', error);
    return Response.json({ error: error instanceof Error ? error.message : 'Internal server error' }, { status: 500 });
  }
}
