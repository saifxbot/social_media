import prisma from '@/lib/prisma/prisma';
import type { FindPostResult } from '@/types/definitions';

/** Backfill business page meta when Redis cache predates the relation select. */
export async function ensureBusinessPageOnPost(post: FindPostResult): Promise<FindPostResult> {
  if (!post.businessPageId || post.BusinessPage) return post;

  const businessPage = await prisma.businessPage.findUnique({
    where: { id: post.businessPageId },
    select: { ownerId: true, status: true },
  });

  if (!businessPage) return post;

  return { ...post, BusinessPage: businessPage };
}
