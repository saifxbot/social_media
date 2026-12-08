import prisma from '@/lib/prisma/prisma';
import { getServerUser } from '@/lib/getServerUser';
import { fileNameToUrl } from '@/lib/storage/fileNameToUrl';
import { visibleUserWhere } from '@/lib/user-blocks';
import { isViewerAdult, resolveVideoPolicy, videoAgeWhere, VIDEO_POLICY_SELECT } from '@/lib/moderation/videoPolicy';
import { videoQualityLabel } from '@/lib/videoQuality';

// Reads request headers/URL — never prerender at build time
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const [user] = await getServerUser();

    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // A viewer known to be under 18 isn't shown age-restricted videos.
    const viewerIsAdult = await isViewerAdult(user.id);

    // A. Fetch direct video comments
    const directComments = await prisma.videoComment.findMany({
      where: {
        userId: user.id,
        video: {
          status: 'READY',
          visibility: 'PUBLIC',
          moderationStatus: 'ACTIVE',
          ...videoAgeWhere(viewerIsAdult),
          uploader: visibleUserWhere(user.id),
          OR: [{ channelId: null }, { channel: { owner: visibleUserWhere(user.id) } }],
        },
      },
      select: {
        createdAt: true,
        video: {
          select: {
            id: true,
            title: true,
            description: true,
            thumbnail: true,
            ...VIDEO_POLICY_SELECT,
            duration: true,
            createdAt: true,
            originalFile: true,
            transcodes: {
              select: {
                quality: true,
                filePath: true,
                status: true,
              },
              where: {
                status: 'READY',
              },
            },
            uploader: {
              select: {
                id: true,
                name: true,
                username: true,
                profilePhoto: true,
              },
            },
            channel: {
              select: {
                id: true,
                name: true,
                handle: true,
                avatar: true,
              },
            },
            stats: {
              select: {
                views: true,
                comments: true,
              },
            },
            likes: {
              where: { userId: user.id },
              select: { id: true },
            },
            _count: {
              select: {
                likes: true,
                comments: true,
              },
            },
          },
        },
      },
    });

    // B. Fetch post comments
    const postComments = await prisma.comment.findMany({
      where: {
        userId: user.id,
        post: {
          moderationStatus: 'ACTIVE',
          user: visibleUserWhere(user.id),
          visualMedia: {
            some: { type: 'VIDEO' },
          },
        },
      },
      select: {
        createdAt: true,
        post: {
          select: {
            id: true,
            visualMedia: {
              where: { type: 'VIDEO' },
              select: { fileName: true },
            },
          },
        },
      },
    });

    const postCommentedFiles = postComments.flatMap((pc) => pc.post.visualMedia.map((vm) => vm.fileName));
    const fileToCommentDateMap = new Map<string, Date>();
    for (const pc of postComments) {
      for (const vm of pc.post.visualMedia) {
        const existing = fileToCommentDateMap.get(vm.fileName);
        if (!existing || existing < pc.createdAt) {
          fileToCommentDateMap.set(vm.fileName, pc.createdAt);
        }
      }
    }

    const postCommentedVideos =
      postCommentedFiles.length > 0
        ? await prisma.video.findMany({
            where: {
              originalFile: { in: postCommentedFiles },
              status: 'READY',
              visibility: 'PUBLIC',
              moderationStatus: 'ACTIVE',
              ...videoAgeWhere(viewerIsAdult),
              uploader: visibleUserWhere(user.id),
            },
            select: {
              id: true,
              title: true,
              description: true,
              thumbnail: true,
              ...VIDEO_POLICY_SELECT,
              duration: true,
              createdAt: true,
              originalFile: true,
              transcodes: {
                select: {
                  quality: true,
                  filePath: true,
                  status: true,
                },
                where: {
                  status: 'READY',
                },
              },
              uploader: {
                select: {
                  id: true,
                  name: true,
                  username: true,
                  profilePhoto: true,
                },
              },
              channel: {
                select: {
                  id: true,
                  name: true,
                  handle: true,
                  avatar: true,
                },
              },
              stats: {
                select: {
                  views: true,
                  comments: true,
                },
              },
              likes: {
                where: { userId: user.id },
                select: { id: true },
              },
              _count: {
                select: {
                  likes: true,
                  comments: true,
                },
              },
            },
          })
        : [];

    const mappedDirectVideos = directComments.map((dc) => ({
      addedAt: dc.createdAt,
      video: dc.video,
    }));

    const mappedPostVideos = postCommentedVideos.map((video) => ({
      addedAt: fileToCommentDateMap.get(video.originalFile) ?? video.createdAt,
      video,
    }));

    const combined = [...mappedDirectVideos, ...mappedPostVideos];
    const seenIds = new Set<number>();
    const deduplicated = [];
    for (const item of combined) {
      if (!seenIds.has(item.video.id)) {
        seenIds.add(item.video.id);
        deduplicated.push(item);
      }
    }

    deduplicated.sort((a, b) => b.addedAt.getTime() - a.addedAt.getTime());

    // Fetch corresponding VisualMedia records to get the postId
    const originalFiles = deduplicated.map((d) => d.video.originalFile).filter(Boolean);
    const visualMedias =
      originalFiles.length > 0
        ? await prisma.visualMedia.findMany({
            where: {
              type: 'VIDEO',
              fileName: { in: originalFiles },
            },
            select: {
              fileName: true,
              postId: true,
            },
          })
        : [];
    const fileToPostIdMap = new Map(visualMedias.map((vm) => [vm.fileName, vm.postId]));

    const postIds = Array.from(fileToPostIdMap.values()).filter((id): id is number => id !== null);
    const postsData =
      postIds.length > 0
        ? await prisma.post.findMany({
            where: { id: { in: postIds }, user: visibleUserWhere(user.id) },
            select: {
              id: true,
              _count: {
                select: {
                  comments: true,
                  postLikes: true,
                },
              },
              postLikes: {
                where: { userId: user.id },
                select: { id: true },
              },
            },
          })
        : [];
    const postDataMap = new Map(postsData.map((p) => [p.id, p]));

    const videos = deduplicated
      .map((d) => {
        const video = d.video;

        // Get the highest quality available transcode
        const transcode720 = video.transcodes.find((t) => t.quality === 'P720');
        const transcode480 = video.transcodes.find((t) => t.quality === 'P480');
        const bestTranscode = transcode720 || transcode480;

        // Map transcodes to sources format for video player
        const sources = video.transcodes
          .map((t) => ({
            label: videoQualityLabel(t.quality),
            src: fileNameToUrl(t.filePath) || '',
          }))
          .filter((s) => s.src);

        const filePath = bestTranscode?.filePath ?? video.originalFile ?? '';
        const postId = fileToPostIdMap.get(video.originalFile) ?? null;
        const postData = postId ? postDataMap.get(postId) : null;

        return {
          id: video.id,
          postId,
          title: video.title,
          description: video.description,
          thumbnail: fileNameToUrl(video.thumbnail),
          ...resolveVideoPolicy(video, viewerIsAdult),
          duration: video.duration,
          createdAt: video.createdAt,
          url: filePath ? fileNameToUrl(filePath) || '' : '',
          sources: sources.length > 0 ? sources : undefined,
          addedAt: d.addedAt,

          uploader: {
            id: video.uploader.id,
            name: video.uploader.name,
            username: video.uploader.username,
            profilePhoto: video.uploader.profilePhoto,
          },

          channel: video.channel
            ? {
                id: video.channel.id,
                name: video.channel.name,
                handle: video.channel.handle,
                avatar: video.channel.avatar,
              }
            : null,

          stats: {
            views: video.stats?.views ?? 0,
            comments: postId !== null ? postData?._count.comments ?? 0 : video._count.comments ?? 0,
          },
          likedByMe: postId !== null ? (postData ? postData.postLikes.length > 0 : false) : video.likes.length > 0,
          videoLikes: postId !== null ? postData?._count.postLikes ?? 0 : video._count.likes ?? 0,
        };
      })
      .filter((v) => {
        if (v.postId !== null) {
          return postComments.some((pc) => pc.post.id === v.postId);
        } else {
          return directComments.some((dc) => dc.video.id === v.id);
        }
      });

    return Response.json({ videos });
  } catch (error) {
    console.error('Error fetching commented videos:', error);
    return Response.json({ error: error instanceof Error ? error.message : 'Internal server error' }, { status: 500 });
  }
}
