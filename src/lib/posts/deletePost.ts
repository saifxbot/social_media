import 'server-only';
import prisma from '@/lib/prisma/prisma';
import { deleteObject } from '@/lib/storage/deleteObject';
import { redisCache } from '@/lib/redis/redisCache';

/**
 * Deletes a post with its media rows and the videos made for its media (see toGetPost: the
 * foreign key would only clear their postId, leaving them listed and their files in use), then
 * the files no other post or video uses. Returns the post's id, or null if there was none.
 */
export async function deletePostWithMedia(postId: number): Promise<number | null> {
  const author = await prisma.post.findUnique({
    where: { id: postId },
    select: { userId: true, quoteOfId: true, repostOfId: true },
  });
  if (!author) return null;

  // Plain reposts of this post are removed by the DB cascade; collect their ids so their
  // notifications (Activity has no foreign key) can be cleared too.
  const reposts = await prisma.post.findMany({ where: { repostOfId: postId }, select: { id: true } });
  const repostIds = reposts.map((r) => r.id);

  const [, , res] = await prisma.$transaction([
    prisma.video.deleteMany({ where: { postId, uploaderId: author.userId } }),
    // Activity.sourceId/targetId are shared across entity types, so always filter by type.
    prisma.activity.deleteMany({
      where: {
        OR: [
          { type: { in: ['POST_MENTION', 'POST_REPOST', 'POST_QUOTE'] }, sourceId: postId },
          { type: { in: ['POST_LIKE', 'POST_REPOST', 'POST_QUOTE'] }, targetId: postId },
          ...(repostIds.length
            ? [
                {
                  type: { in: ['POST_MENTION', 'POST_REPOST'] as ('POST_MENTION' | 'POST_REPOST')[] },
                  sourceId: { in: repostIds },
                },
              ]
            : []),
        ],
      },
    }),
    prisma.post.delete({
      select: {
        id: true,
        visualMedia: true,
      },
      where: {
        id: postId,
      },
    }),
  ]);

  // The original's cached copy still shows the old repost count
  const originalId = author.quoteOfId ?? author.repostOfId;
  if (originalId) await redisCache.del(`post:v4:${originalId}`).catch(() => undefined);

  const filenames = res.visualMedia.map((m) => m.fileName).filter(Boolean);
  await Promise.allSettled(filenames.map((fileName) => deleteObject(fileName)));
  return res.id;
}
