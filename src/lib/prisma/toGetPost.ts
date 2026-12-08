/**
 * Use these functions to convert the result of using the `./selectPost`
 * in a Prisma `post` find query, to the <GetPost> type.
 *
 * `toGetPosts` converts a whole page with a fixed number of queries (viewer, mentions,
 * videos, viewer age), so a page of 10 posts costs about the same as a page of 3.
 * It only reads: post videos are synced to the `Video` table when the post is written
 * (see `@/lib/videos/syncPostVideos`); a video that isn't synced yet comes back without `videoId`.
 */
import { FindPostResult, FindPostResultBase, GetPost, GetPostBase, GetVisualMedia } from '@/types/definitions';
import { fileNameToUrl } from '../storage/fileNameToUrl';
import { getServerUser } from '@/lib/getServerUser';
import prisma from '@/lib/prisma/prisma';
import { videoQualityLabel, sortSourcesByQuality } from '@/lib/videoQuality';
import { isViewerAdult, resolveVideoPolicy } from '@/lib/moderation/videoPolicy';
import { canViewPost, getMutualFollowIds } from '@/lib/postVisibility';
import { getBlockedPeerIds } from '@/lib/user-blocks';

// Same `@` mention pattern as `convertMentionUsernamesToIds`.
const MENTION_PATTERN = /(^|\s)(@)(\w+|\w+)/g;

function mentionedIds(str: string): string[] {
  return str.match(MENTION_PATTERN)?.map((match) => match.slice(match.charAt(1) === '@' ? 2 : 1)) ?? [];
}

/** Convert the stored `@` `id` mentions of every post back to usernames, with one query. */
async function mentionIdsToUsernames(contents: string[]): Promise<string[]> {
  const ids = [...new Set(contents.flatMap(mentionedIds))];
  if (ids.length === 0) return contents;

  const users = await prisma.user.findMany({
    where: { id: { in: ids } },
    select: { id: true, username: true },
  });
  const usernameById = new Map(users.map((u) => [u.id, u.username]));

  return contents.map((str) =>
    str.replace(MENTION_PATTERN, (match, space, char, word) => `${space}${char}${usernameById.get(word) ?? word}`),
  );
}

async function loadPostVideos(fileNames: string[], viewerId: string | undefined) {
  if (fileNames.length === 0) return [];
  return prisma.video.findMany({
    where: { originalFile: { in: fileNames } },
    select: {
      id: true,
      originalFile: true,
      duration: true,
      thumbnail: true,
      isAgeRestricted: true,
      isSensitive: true,
      isCommentsDisabled: true,
      stats: { select: { views: true } },
      transcodes: { where: { status: 'READY' }, select: { quality: true, filePath: true } },
      watchLaters: viewerId ? { where: { userId: viewerId }, select: { id: true } } : false,
    },
  });
}

type PostVideo = Awaited<ReturnType<typeof loadPostVideos>>[number];

function toGetPostCore(
  findPostResult: FindPostResultBase,
  content: string,
  fileToVideoMap: Map<string, PostVideo>,
  viewerIsAdult: boolean | null,
): GetPostBase {
  /**
   * Exclude the `postLikes`/`reposts` properties as these are not needed in
   * <GetPostBase>, they are only used to determine whether the user requesting
   * the post has liked/reposted the post or not.
   */
  const { postLikes, reposts, content: _content, BusinessPage: businessPage, ...rest } = findPostResult;

  const postVideos: PostVideo[] = [];
  const visualMedia: GetVisualMedia[] = rest.visualMedia.map(({ type, fileName, isBlurred }) => {
    const videoData = type === 'VIDEO' ? fileToVideoMap.get(fileName) : undefined;
    if (videoData) postVideos.push(videoData);
    const policy = videoData
      ? resolveVideoPolicy(
          { isAgeRestricted: !!videoData.isAgeRestricted, isSensitive: !!videoData.isSensitive },
          viewerIsAdult,
        )
      : undefined;
    return {
      type,
      // Under-18 viewers of an age-restricted video get no playback URL at all.
      url: policy?.ageGate === 'BLOCKED' ? '' : (fileNameToUrl(fileName) as string),
      isBlurred, // Plan B++: Include blur flag
      videoId: videoData?.id,
      isInWatchLater: videoData ? ((videoData.watchLaters as unknown[] | undefined)?.length ?? 0) > 0 : false,
      views: videoData ? videoData.stats?.views ?? 0 : undefined,
      duration: videoData ? videoData.duration ?? undefined : undefined,
      thumbnail: videoData ? fileNameToUrl(videoData.thumbnail) : null,
      sources:
        videoData && policy?.ageGate !== 'BLOCKED'
          ? sortSourcesByQuality(
              videoData.transcodes.flatMap((t) => {
                const src = fileNameToUrl(t.filePath);
                return src ? [{ label: videoQualityLabel(t.quality), src }] : [];
              }),
            )
          : undefined,
      ...policy,
    };
  });

  return {
    ...rest,
    businessPageId: rest.businessPageId ?? null,
    businessPageOwnerId: businessPage?.ownerId ?? null,
    businessPageStatus: businessPage?.status ?? null,
    user: {
      id: rest.user.id,
      // The `name` and `username` are guaranteed to be filled after the user's registration,
      // thus we can safely use non-null assertion here.
      username: rest.user.username!,
      name: rest.user.name!,
      // Convert the `profilePhoto` file name to a full Bunny CDN URL
      profilePhoto: fileNameToUrl(rest.user.profilePhoto),
    },
    visualMedia,
    content,
    // An admin can switch comments off on a video (CNT-005); that also closes the post carrying it.
    allowComment: rest.allowComment && !postVideos.some((v) => v.isCommentsDisabled),
    isLiked: postLikes.length > 0,
    isReposted: reposts.length > 0,
  };
}

/**
 * Convert a page of posts. Pass `viewerId` when the route already resolved the viewer
 * (`null` for a signed-out viewer); otherwise it is read from the session once.
 */
export async function toGetPosts(
  findPostResults: FindPostResult[],
  options: { viewerId?: string | null } = {},
): Promise<GetPost[]> {
  if (findPostResults.length === 0) return [];

  let viewerId: string | undefined;
  if (options.viewerId !== undefined) {
    viewerId = options.viewerId ?? undefined;
  } else {
    try {
      const [user] = await getServerUser();
      viewerId = user?.id;
    } catch {
      // Ignore if not in request context
    }
  }

  // A quoted post is only embedded when it is still available to this viewer: not deleted
  // (quoteOf is null once SetNull ran), not removed by a moderator, not blocked either way,
  // and visible under its own visibility. Otherwise the quote shows an "unavailable" placeholder.
  const quoted = findPostResults.flatMap((r) => (r.quoteOf ? [r.quoteOf] : []));
  const mutualFollowIds = quoted.some((q) => q.visibility !== 'PUBLIC') ? await getMutualFollowIds(viewerId) : [];
  const blockedPeerIds = viewerId && quoted.length ? new Set(await getBlockedPeerIds(viewerId)) : new Set<string>();
  const isQuoteAvailable = (q: NonNullable<FindPostResult['quoteOf']>) =>
    q.moderationStatus === 'ACTIVE' &&
    !blockedPeerIds.has(q.user.id) &&
    canViewPost({ post: { visibility: q.visibility, userId: q.user.id }, viewerId, mutualFollowIds });

  const rows = findPostResults.map(({ quoteOf, ...rest }) => {
    const available = quoteOf ? isQuoteAvailable(quoteOf) : false;
    const { moderationStatus: _moderationStatus, ...quoteBase } = quoteOf ?? ({} as NonNullable<typeof quoteOf>);
    return {
      ...rest,
      quoteOf: quoteOf && available ? (quoteBase as FindPostResultBase) : null,
      quoteUnavailable: rest.isQuote && !(quoteOf && available),
    };
  });

  // Every post plus its reposted original and quoted post, so each lookup below covers all.
  const bases: FindPostResultBase[] = rows.flatMap(({ repostOfId, repostOf, quoteOf, quoteUnavailable, ...base }) => [
    base,
    ...(repostOf ? [repostOf] : []),
    ...(quoteOf ? [quoteOf] : []),
  ]);

  const videoFiles = [
    ...new Set(bases.flatMap((b) => b.visualMedia.filter((m) => m.type === 'VIDEO').map((m) => m.fileName))),
  ];
  const [contents, videos] = await Promise.all([
    mentionIdsToUsernames(bases.map((b) => b.content || '')),
    loadPostVideos(videoFiles, viewerId),
  ]);
  const fileToVideoMap = new Map(videos.map((v) => [v.originalFile, v]));

  // Admin-set video policy (age restriction / sensitive blur). The viewer's age is only
  // looked up when one of these videos is actually age-restricted.
  const viewerIsAdult = videos.some((v) => v.isAgeRestricted) ? await isViewerAdult(viewerId) : null;

  let i = 0;
  const next = (base: FindPostResultBase) => toGetPostCore(base, contents[i++], fileToVideoMap, viewerIsAdult);

  return rows.map(({ repostOfId, repostOf, quoteOf, quoteUnavailable, ...base }) => {
    const post = next(base);
    return {
      ...post,
      repostOfId,
      repostOf: repostOf ? next(repostOf) : null,
      quoteOf: quoteOf ? next(quoteOf) : null,
      quoteUnavailable,
    };
  });
}

export async function toGetPost(findPostResult: FindPostResult): Promise<GetPost> {
  const [post] = await toGetPosts([findPostResult]);
  return post;
}
