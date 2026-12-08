// app/api/videos/[id]/watch-status/route.ts
import prisma from '@/lib/prisma/prisma';
import { getServerUser } from '@/lib/getServerUser';

export async function GET(req: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const videoId = Number(params.id);
  const url = new URL(req.url);
  const userIdParam = url.searchParams.get('userId');
  const [user] = await getServerUser();

  const userId = userIdParam || user?.id;

  if (!userId) {
    return Response.json({ previously_watched: false });
  }

  try {
    const watchHistory = await prisma.watchHistory.findUnique({
      where: {
        userId_videoId: {
          userId,
          videoId,
        },
      },
    });

    return Response.json({ previously_watched: !!watchHistory });
  } catch (e) {
    return Response.json({ previously_watched: false });
  }
}
