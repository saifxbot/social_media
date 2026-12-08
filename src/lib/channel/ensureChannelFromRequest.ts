import prisma from '@/lib/prisma/prisma';
import { ChannelRequest } from '@prisma/client';
import { normalizeChannelCategory } from './normalizeChannelCategory';

export async function ensureChannelFromRequest(channelRequest: ChannelRequest) {
  const handle = channelRequest.handle.toLowerCase();

  const existing = await prisma.channel.findUnique({ where: { handle } });
  if (existing) {
    if (existing.ownerId !== channelRequest.userId) {
      return existing;
    }
    await prisma.subscription.upsert({
      where: { channelId_userId: { channelId: existing.id, userId: channelRequest.userId } },
      create: { channelId: existing.id, userId: channelRequest.userId },
      update: {},
    });
    return existing;
  }

  const created = await prisma.channel.create({
    data: {
      ownerId: channelRequest.userId,
      name: channelRequest.name,
      handle,
      about: channelRequest.about,
      category: normalizeChannelCategory(channelRequest.category),
      avatar: channelRequest.avatarUrl,
      banner: channelRequest.bannerUrl,
      moderationStatus: 'ACTIVE',
    },
  });

  await prisma.subscription.upsert({
    where: { channelId_userId: { channelId: created.id, userId: channelRequest.userId } },
    create: { channelId: created.id, userId: channelRequest.userId },
    update: {},
  });

  return created;
}

/** Create Channel rows for approved requests that never got a public channel. */
export async function materializeOrphanedApprovedChannels() {
  const approved = await prisma.channelRequest.findMany({
    where: { status: 'APPROVED' },
    orderBy: { reviewedAt: 'desc' },
    take: 50,
  });
  if (approved.length === 0) return;

  const handles = approved.map((r) => r.handle.toLowerCase());
  const existing = await prisma.channel.findMany({
    where: { handle: { in: handles } },
    select: { handle: true },
  });
  const existingHandles = new Set(existing.map((c) => c.handle.toLowerCase()));

  for (const request of approved) {
    if (!existingHandles.has(request.handle.toLowerCase())) {
      try {
        await ensureChannelFromRequest(request);
      } catch (error) {
        console.error('[materializeOrphanedApprovedChannels]', request.id, error);
      }
    }
  }
}
