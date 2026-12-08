import prisma from '@/lib/prisma/prisma';
import { getServerUser } from '@/lib/getServerUser';

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const [user] = await getServerUser();

    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await params;
    const videoId = parseInt(id, 10);

    if (isNaN(videoId)) {
      return Response.json({ error: 'Invalid video ID' }, { status: 400 });
    }

    await prisma.watchHistory.deleteMany({
      where: {
        userId: user.id,
        videoId,
      },
    });

    return Response.json({ ok: true });
  } catch (error) {
    console.error('Error deleting from watch history:', error);
    return Response.json(
      { error: error instanceof Error ? error.message : 'Internal server error' },
      { status: 500 },
    );
  }
}
