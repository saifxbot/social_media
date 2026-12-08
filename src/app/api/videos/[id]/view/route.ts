// app/api/videos/[id]/view/route.ts
import prisma from '@/lib/prisma/prisma';
import { headers } from 'next/headers';
import { createHash } from 'crypto';
import { getServerUser } from '@/lib/getServerUser';

export async function POST(req: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const videoId = Number(params.id);
  const headersList = await headers();
  const [user] = await getServerUser();

  const ip = headersList.get('x-forwarded-for')?.split(',')[0] ?? 'unknown';
  const userAgent = headersList.get('user-agent') ?? 'unknown';

  const userId = user?.id ?? null;

  const ipHash = createHash('sha256').update(ip).digest('hex');

  const exists = await prisma.videoView.findFirst({
    where: {
      videoId,
      OR: [userId ? { userId } : {}, { ipHash }],
    },
  });

  if (exists) {
    return Response.json({ ok: true, counted: false });
  }

  await prisma.$transaction([
    prisma.videoView.create({
      data: {
        videoId,
        userId,
        ipHash,
        userAgent,
      },
    }),
    prisma.video.update({
      where: { id: videoId },
      data: {
        stats: {
          upsert: {
            create: { views: 1 },
            update: { views: { increment: 1 } },
          },
        },
      },
    }),
  ]);

  return Response.json({ ok: true, counted: true });
}
