// app/api/videos/[id]/rewatch/route.ts
import prisma from '@/lib/prisma/prisma';

export async function POST(req: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const videoId = Number(params.id);

  try {
    // Upsert the VideoStats record
    const stats = await prisma.videoStats.upsert({
      where: { videoId },
      create: { videoId, rewatch_count: 1 },
      update: { rewatch_count: { increment: 1 } },
    });

    return Response.json({ ok: true, rewatchCount: stats.rewatch_count ?? 0 });
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error('Rewatch error:', error);
    return Response.json({ ok: false, error: String(error) }, { status: 500 });
  }
}
