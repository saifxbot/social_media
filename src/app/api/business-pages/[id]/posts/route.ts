import { NextRequest, NextResponse } from 'next/server';
import { Blob } from 'buffer';
import { VisualMediaType } from '@prisma/client';
import prisma from '@/lib/prisma/prisma';
import { ACTIVE_POST_WHERE } from '@/lib/postVisibility';
import { getUserId } from '@/lib/auth/getUserId';
import { rejectIfSanctioned } from '@/lib/moderation/enforcement.service';
import { businessPagePostsWhereForViewer, isValidBusinessPagePostVisibility } from '@/lib/businessPagePostVisibility';
import { businessPagePostingError, isBusinessPagePubliclyActive } from '@/lib/businessPageStatus';
import {
  deleteSavedPostFiles,
  PostFileError,
  savePostFiles,
  storedPathOf,
} from '@/lib/storage/savePostFiles';
import {
  businessPagePostVideoFiles,
  selectBusinessPagePost,
  serializeBusinessPagePost,
} from '@/lib/businessPage/businessPagePosts';
import { loadVideoPoliciesByFile } from '@/lib/moderation/videoPolicy';
import { queuePostForIndexing } from '@/lib/queue/postQueue';
import { areUsersBlocked } from '@/lib/user-blocks';
import { postFilesUsableBy } from '@/lib/storage/postFileGuards';
import { syncPostVideos } from '@/lib/videos/syncPostVideos';
import { recordUserActivation } from '@/lib/analytics/record-user-activation';

export const dynamic = 'force-dynamic';

function parsePostPayload(request: NextRequest) {
  const contentType = request.headers.get('content-type') ?? '';
  if (contentType.includes('multipart/form-data')) {
    return request.formData().then(async (formData) => {
      const content = (formData.get('content') as string | null)?.trim() || null;
      const rawVisibility = formData.get('visibility') as string | null;
      const files: (File | string)[] = [];

      for (const entry of formData.getAll('files')) {
        if (typeof entry === 'string') {
          const trimmed = entry.trim();
          if (trimmed) files.push(trimmed);
          continue;
        }
        if (!(entry instanceof Blob) || entry.size === 0) continue;
        if (entry.type.startsWith('image/') || entry.type.startsWith('video/')) {
          files.push(entry as File);
        } else {
          throw new Error('INVALID_MEDIA');
        }
      }

      // Legacy single-image / single-video fields
      const legacyImage = formData.get('image') as File | null;
      if (legacyImage && legacyImage.size > 0) {
        if (!legacyImage.type.startsWith('image/')) throw new Error('INVALID_MEDIA');
        files.push(legacyImage);
      }
      const legacyVideoUrl = (formData.get('videoUrl') as string | null)?.trim();
      if (legacyVideoUrl) files.push(legacyVideoUrl);

      const filesBlurred = formData.getAll('filesBlurred').map((v) => v === 'true');
      return { content, rawVisibility, files, filesBlurred };
    });
  }

  return request.json().then((body) => {
    const files: string[] = [];
    if (typeof body.image === 'string') files.push(body.image);
    if (typeof body.video === 'string') files.push(body.video);
    if (Array.isArray(body.files)) {
      for (const file of body.files) {
        if (typeof file === 'string') files.push(file);
      }
    }

    return {
      content: typeof body.content === 'string' ? body.content.trim() || null : null,
      rawVisibility: body.visibility as string | null | undefined,
      files,
      filesBlurred: [] as boolean[],
    };
  });
}

// GET /api/business-pages/[id]/posts
export async function GET(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  try {
    const { id } = await params;
    const userId = await getUserId(request);
    const { searchParams } = new URL(request.url);
    const page = parseInt(searchParams.get('page') || '1');
    const limit = parseInt(searchParams.get('limit') || '10');
    const skip = (page - 1) * limit;

    const businessPage = await prisma.businessPage.findUnique({
      where: { id },
      select: { ownerId: true, status: true },
    });
    if (!businessPage) return NextResponse.json({ error: 'Page not found' }, { status: 404 });
    if (userId && (await areUsersBlocked(userId, businessPage.ownerId))) {
      return NextResponse.json({ error: 'Page not found' }, { status: 404 });
    }

    if (!isBusinessPagePubliclyActive(businessPage.status)) {
      return NextResponse.json({ posts: [], total: 0, page, limit });
    }

    const visibilityFilter = businessPagePostsWhereForViewer(userId, businessPage.ownerId);
    const where = { businessPageId: id, ...visibilityFilter, AND: [ACTIVE_POST_WHERE] };

    const posts = await prisma.post.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
      select: selectBusinessPagePost(userId ?? undefined),
    });

    const total = await prisma.post.count({ where });

    const videoPolicies = await loadVideoPoliciesByFile(businessPagePostVideoFiles(posts), userId ?? undefined);

    return NextResponse.json({
      posts: posts.map((post) => serializeBusinessPagePost(post, videoPolicies)),
      total,
      page,
      limit,
    });
  } catch (error) {
    console.error('[GET /api/business-pages/[id]/posts]', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// POST /api/business-pages/[id]/posts — publish a post as the page (stored in unified Post table)
export async function POST(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  try {
    const { id } = await params;
    const userId = await getUserId(request);
    if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const blocked = await rejectIfSanctioned(userId);
    if (blocked) return blocked;

    const businessPage = await prisma.businessPage.findUnique({ where: { id } });
    if (!businessPage) return NextResponse.json({ error: 'Page not found' }, { status: 404 });
    if (businessPage.ownerId !== userId)
      return NextResponse.json({ error: 'Forbidden — only page owner can post' }, { status: 403 });
    if (!isBusinessPagePubliclyActive(businessPage.status)) {
      return NextResponse.json({ error: businessPagePostingError(businessPage.status) }, { status: 400 });
    }

    let content: string | null;
    let rawVisibility: string | null | undefined;
    let files: (File | string)[];
    let filesBlurred: boolean[] = [];

    try {
      ({ content, rawVisibility, files, filesBlurred = [] } = await parsePostPayload(request));
    } catch (err) {
      if (err instanceof Error && err.message === 'INVALID_MEDIA') {
        return NextResponse.json({ error: 'Only image and video files are allowed' }, { status: 400 });
      }
      // Malformed JSON or a broken/oversized multipart body is the client's mistake, not a server error.
      console.warn(`[POST /api/business-pages/${id}/posts] Unreadable request body:`, err);
      return NextResponse.json({ error: 'Invalid request body' }, { status: 400 });
    }

    if (!content && files.length === 0) {
      return NextResponse.json({ error: 'Post must have text, a photo, or a video' }, { status: 400 });
    }

    if (content && content.trim()) {
      const { moderateContent, getModerationErrorMessage } = await import('@/lib/contentModeration');
      const moderation = await moderateContent(content.trim());
      if (!moderation.allowed) {
        return NextResponse.json({ error: getModerationErrorMessage(moderation) }, { status: 422 });
      }
    }

    if (rawVisibility !== undefined && rawVisibility !== null && !isValidBusinessPagePostVisibility(rawVisibility)) {
      return NextResponse.json({ error: 'Visibility must be PUBLIC or PRIVATE' }, { status: 400 });
    }

    const visibility = rawVisibility === 'PRIVATE' ? 'PRIVATE' : 'PUBLIC';
    // Files the client refers to by URL must not be anyone else's (checked before uploading anything).
    const linkedFiles = files.filter((file): file is string => typeof file === 'string').map(storedPathOf);
    if (!(await postFilesUsableBy(userId, linkedFiles))) {
      return NextResponse.json({ error: 'Invalid file.' }, { status: 400 });
    }
    const savedFiles = (files.length > 0 ? await savePostFiles(files as (Blob | string)[]) : []).map(
      (savedFile, i) => ({
        ...savedFile,
        isBlurred: savedFile.isBlurred ?? filesBlurred[i] ?? false,
      }),
    );

    let post;
    try {
      post = await prisma.post.create({
        data: {
          content,
          visibility,
          userId,
          businessPageId: id,
          ...(savedFiles.length > 0 && {
            visualMedia: {
              create: savedFiles.map((savedFile) => ({
                type: savedFile.type as VisualMediaType,
                fileName: savedFile.fileName,
                userId,
                isBlurred: savedFile.isBlurred ?? false,
              })),
            },
          }),
        },
        select: selectBusinessPagePost(userId),
      });
    } catch (error) {
      // The post was not saved, so don't leave the files this request uploaded on the storage host.
      await deleteSavedPostFiles(savedFiles);
      throw error;
    }
    await recordUserActivation(userId, 'post_published', post.createdAt);

    // Create the Video rows now so the post shows up in the Shorts row and Videos page.
    // The post is already saved: a failure here must not turn into a 500 (the client would retry and duplicate it).
    if (savedFiles.some((f) => f.type === 'VIDEO')) {
      await syncPostVideos(post.id).catch((err) =>
        console.error(`[POST /api/business-pages/${id}/posts] Failed to sync videos for post ${post.id}:`, err),
      );
    }

    queuePostForIndexing(post.id).catch((err) =>
      console.error(`[POST /api/business-pages/${id}/posts] Failed to queue post ${post.id}:`, err),
    );

    return NextResponse.json({ post: serializeBusinessPagePost(post) }, { status: 201 });
  } catch (error) {
    console.error('[POST /api/business-pages/[id]/posts]', error);
    if (error instanceof PostFileError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    const message = error instanceof Error ? error.message : 'Internal server error';
    if (message.includes('Bunny') || message.includes('Media upload failed')) {
      return NextResponse.json({ error: 'Media upload failed. Please try again.' }, { status: 502 });
    }
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
