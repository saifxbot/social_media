import { NextRequest, NextResponse } from 'next/server';
import type { ChannelCategory, Prisma } from '@prisma/client';
import prisma from '@/lib/prisma/prisma';
import { getServerUser } from '@/lib/getServerUser';
import { ModerationStatus } from '@/types/definitions';
import { visibleUserWhere } from '@/lib/user-blocks';
import { getInterestContentProfile } from '@/lib/interests/interestProfile';

export const dynamic = 'force-dynamic';

// How many top channels to consider before spreading them across categories.
const CANDIDATE_POOL = 60;

const candidateSelect = {
  id: true,
  name: true,
  handle: true,
  avatar: true,
  banner: true,
  category: true,
  _count: { select: { subscribers: true } },
} satisfies Prisma.ChannelSelect;

type Candidate = Prisma.ChannelGetPayload<{ select: typeof candidateSelect }>;

/** Round-robin over `categoryOrder`, keeping each category's channels in popularity order. */
function interleaveByCategory(candidates: Candidate[], categoryOrder?: string[]) {
  const byCategory = new Map<string, Candidate[]>();
  for (const category of categoryOrder ?? []) byCategory.set(category, []);
  for (const channel of candidates) {
    const list = byCategory.get(channel.category) ?? [];
    list.push(channel);
    byCategory.set(channel.category, list);
  }
  const queues = Array.from(byCategory.values());
  const result: Candidate[] = [];
  while (queues.some((q) => q.length > 0)) {
    for (const queue of queues) {
      const next = queue.shift();
      if (next) result.push(next);
    }
  }
  return result;
}

/**
 * Suggested Channels API
 *
 * Channels in the categories the user picked as interests come first, then channels in categories
 * they already follow ("Because you follow X"). Everyone else, and any remaining slots, get the
 * most-subscribed channels interleaved by category ("Popular in Y").
 * Channels the user already follows or owns are excluded.
 */
export async function GET(req: NextRequest) {
  try {
    const [user] = await getServerUser();
    const userId = user?.id;

    const { searchParams } = new URL(req.url);
    const limit = Math.min(parseInt(searchParams.get('limit') || '12', 10) || 12, 50);

    const [subscriptions, interestProfile] = await Promise.all([
      userId
        ? prisma.subscription.findMany({
            where: { userId },
            select: { channel: { select: { name: true, category: true } } },
            orderBy: { createdAt: 'desc' },
          })
        : Promise.resolve([]),
      getInterestContentProfile(userId),
    ]);

    // Categories the user follows, most-followed first, with the latest followed channel as the reason.
    const followedByCategory = new Map<string, { count: number; channelName: string }>();
    for (const { channel } of subscriptions) {
      const entry = followedByCategory.get(channel.category);
      if (entry) entry.count += 1;
      else followedByCategory.set(channel.category, { count: 1, channelName: channel.name });
    }
    const followedCategories = Array.from(followedByCategory.entries())
      .sort((a, b) => b[1].count - a[1].count)
      .map(([category]) => category);

    // Interest categories first (strongest first), then followed categories not already covered.
    const interestCategories = interestProfile.channel.map((c) => c.category as string);
    const interestSet = new Set(interestCategories);
    const suggestionCategories = [
      ...interestCategories,
      ...followedCategories.filter((category) => !interestSet.has(category)),
    ];

    const baseWhere: Prisma.ChannelWhereInput = {
      moderationStatus: ModerationStatus.ACTIVE,
      terminatedAt: null,
      owner: { deletedAt: null, ...visibleUserWhere(userId) },
      ...(userId ? { ownerId: { not: userId }, subscribers: { none: { userId } } } : {}),
    };
    const orderBy: Prisma.ChannelOrderByWithRelationInput[] = [
      { subscribers: { _count: 'desc' } },
      { createdAt: 'desc' },
    ];

    const [related, popular] = await Promise.all([
      suggestionCategories.length > 0
        ? prisma.channel.findMany({
            where: { ...baseWhere, category: { in: suggestionCategories as ChannelCategory[] } },
            select: candidateSelect,
            orderBy,
            take: CANDIDATE_POOL,
          })
        : Promise.resolve([] as Candidate[]),
      prisma.channel.findMany({ where: baseWhere, select: candidateSelect, orderBy, take: CANDIDATE_POOL }),
    ]);

    const seen = new Set<number>();
    const picked: { channel: Candidate; reason: { type: 'similar'; channelName: string } | { type: 'popular' } }[] = [];
    // Interleave for variety, but keep every picked-interest channel ahead of the rest.
    const relatedOrdered = interleaveByCategory(related, suggestionCategories);
    const prioritized = [
      ...relatedOrdered.filter((channel) => interestSet.has(channel.category)),
      ...relatedOrdered.filter((channel) => !interestSet.has(channel.category)),
    ];
    for (const channel of prioritized) {
      if (picked.length >= limit) break;
      seen.add(channel.id);
      const followed = followedByCategory.get(channel.category);
      picked.push({
        channel,
        reason: followed ? { type: 'similar', channelName: followed.channelName } : { type: 'popular' },
      });
    }
    for (const channel of interleaveByCategory(popular)) {
      if (picked.length >= limit) break;
      if (seen.has(channel.id)) continue;
      picked.push({ channel, reason: { type: 'popular' } });
    }

    return NextResponse.json({
      personalized: suggestionCategories.length > 0,
      channels: picked.map(({ channel, reason }) => ({
        id: channel.id,
        name: channel.name,
        handle: channel.handle,
        avatar: channel.avatar,
        banner: channel.banner,
        category: channel.category,
        subscriberCount: channel._count.subscribers,
        isSubscribedByMe: false,
        reason,
      })),
    });
  } catch (error) {
    console.error('Error fetching suggested channels:', error);
    return NextResponse.json({ error: 'Failed to fetch suggested channels', channels: [] }, { status: 500 });
  }
}
