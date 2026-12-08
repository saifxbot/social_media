import prisma from '@/lib/prisma/prisma';
import type { CustomAudienceType } from '@prisma/client';

/**
 * Returns user IDs that currently match an audience definition.
 * Remarketing is query-time over AdImpression; lookalike expands by shared location keywords.
 */
export async function resolveAudienceUserIds(audienceId: string, limit = 5000): Promise<Set<string>> {
  const audience = await prisma.customAudience.findUnique({ where: { id: audienceId } });
  if (!audience?.sourceCampaignId && audience?.type !== 'LOOKALIKE') return new Set();

  if (audience.type === 'REMARKETING_CLICKERS' && audience.sourceCampaignId) {
    const rows = await prisma.adImpression.findMany({
      where: {
        campaignId: audience.sourceCampaignId,
        clicked: true,
        userId: { not: null },
      },
      select: { userId: true },
      distinct: ['userId'],
      take: limit,
    });
    return new Set(rows.map((r) => r.userId!).filter(Boolean));
  }

  if (audience.type === 'REMARKETING_VIEWERS' && audience.sourceCampaignId) {
    const rows = await prisma.adImpression.findMany({
      where: {
        campaignId: audience.sourceCampaignId,
        userId: { not: null },
      },
      select: { userId: true },
      distinct: ['userId'],
      take: limit,
    });
    return new Set(rows.map((r) => r.userId!).filter(Boolean));
  }

  if (audience.type === 'LOOKALIKE') {
    const seedId = audience.seedAudienceId;
    const seedCampaignId = audience.sourceCampaignId;
    let seedUsers = new Set<string>();
    if (seedId) {
      seedUsers = await resolveAudienceUserIds(seedId, 1000);
    } else if (seedCampaignId) {
      const rows = await prisma.adImpression.findMany({
        where: { campaignId: seedCampaignId, clicked: true, userId: { not: null } },
        select: { userId: true },
        distinct: ['userId'],
        take: 1000,
      });
      seedUsers = new Set(rows.map((r) => r.userId!).filter(Boolean));
    }
    if (seedUsers.size === 0) return new Set();

    const seeds = await prisma.user.findMany({
      where: { id: { in: [...seedUsers].slice(0, 200) } },
      select: { address: true },
    });
    const tokens = new Set<string>();
    for (const s of seeds) {
      const parts = (s.address || '')
        .toLowerCase()
        .split(/[\s,]+/)
        .map((p) => p.trim())
        .filter((p) => p.length >= 3);
      for (const p of parts.slice(0, 3)) tokens.add(p);
    }
    if (tokens.size === 0) return seedUsers;

    const or = [...tokens].slice(0, 8).map((t) => ({ address: { contains: t, mode: 'insensitive' as const } }));
    const similar = await prisma.user.findMany({
      where: { OR: or, id: { notIn: [...seedUsers].slice(0, 500) } },
      select: { id: true },
      take: Math.min(limit, 2000),
    });
    return new Set(similar.map((u) => u.id));
  }

  return new Set();
}

export async function estimateAudienceSize(audienceId: string) {
  const users = await resolveAudienceUserIds(audienceId, 5000);
  await prisma.customAudience.update({
    where: { id: audienceId },
    data: { sizeEstimate: users.size },
  });
  return users.size;
}

export async function createCustomAudience(params: {
  advertiserId: string;
  name: string;
  type: CustomAudienceType;
  sourceCampaignId?: number | null;
  seedAudienceId?: string | null;
}) {
  const audience = await prisma.customAudience.create({
    data: {
      advertiserId: params.advertiserId,
      name: params.name,
      type: params.type,
      sourceCampaignId: params.sourceCampaignId ?? null,
      seedAudienceId: params.seedAudienceId ?? null,
    },
  });
  const size = await estimateAudienceSize(audience.id);
  return { ...audience, sizeEstimate: size };
}

export async function listCustomAudiences(advertiserId: string) {
  return prisma.customAudience.findMany({
    where: { advertiserId },
    orderBy: { createdAt: 'desc' },
  });
}

export async function getCustomAudienceForAdvertiser(id: string, advertiserId: string) {
  return prisma.customAudience.findFirst({ where: { id, advertiserId } });
}
