import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { ACTIVE_POST_WHERE } from '@/lib/postVisibility';
import { getUserId } from '@/lib/auth/getUserId';
import { rejectIfSanctioned } from '@/lib/moderation/enforcement.service';
import { businessPagePostsWhereForViewer } from '@/lib/businessPagePostVisibility';
import { isBusinessPagePubliclyActive } from '@/lib/businessPageStatus';
import {
  businessPagePostVideoFiles,
  selectBusinessPagePost,
  serializeBusinessPagePost,
} from '@/lib/businessPage/businessPagePosts';
import { loadVideoPoliciesByFile } from '@/lib/moderation/videoPolicy';
import { visibleUserWhere } from '@/lib/user-blocks';
import {
  businessPageUpdateFieldsSchema,
  formatZodError,
  omitBusinessPageVerificationDocs,
} from '@/lib/validations/businessPage';

export const dynamic = 'force-dynamic';

// GET /api/business-pages/[id]
export async function GET(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  try {
    const { id } = await params;
    const userId = await getUserId(request);

    const page = await prisma.businessPage.findFirst({
      where: { id, owner: visibleUserWhere(userId ?? undefined) },
      include: {
        owner: { select: { id: true, name: true, username: true, profilePhoto: true } },
        _count: { select: { posts: true, follows: true } },
      },
    });

    if (!page) return NextResponse.json({ error: 'Page not found' }, { status: 404 });

    const isOwner = userId === page.ownerId;
    if (!isOwner && !isBusinessPagePubliclyActive(page.status)) {
      return NextResponse.json({ error: 'Page not found' }, { status: 404 });
    }

    const posts =
      isBusinessPagePubliclyActive(page.status)
        ? await prisma.post.findMany({
            where: {
              businessPageId: id,
              ...businessPagePostsWhereForViewer(userId, page.ownerId),
              AND: [ACTIVE_POST_WHERE],
            },
            orderBy: { createdAt: 'desc' },
            take: 10,
            select: selectBusinessPagePost(userId ?? undefined),
          })
        : [];

    let isFollowing = false;
    if (userId) {
      const follow = await prisma.businessPageFollow.findUnique({
        where: { userId_pageId: { userId, pageId: id } },
      });
      isFollowing = Boolean(follow);
    }

    // Verification docs are admin-only — never expose to owners or the public.
    const pagePayload = omitBusinessPageVerificationDocs(page);

    const videoPolicies = await loadVideoPoliciesByFile(businessPagePostVideoFiles(posts), userId ?? undefined);

    return NextResponse.json({
      page: {
        ...pagePayload,
        posts: posts.map((post) => serializeBusinessPagePost(post, videoPolicies)),
        isFollowing,
      },
    });
  } catch (error) {
    console.error('[GET /api/business-pages/[id]]', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// PUT /api/business-pages/[id] — update page details (owner only)
export async function PUT(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  try {
    const { id } = await params;
    const userId = await getUserId(request);
    if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const blocked = await rejectIfSanctioned(userId);
    if (blocked) return blocked;

    const page = await prisma.businessPage.findUnique({ where: { id } });
    if (!page) return NextResponse.json({ error: 'Page not found' }, { status: 404 });
    if (page.ownerId !== userId) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

    const body = await request.json();
    const parsed = businessPageUpdateFieldsSchema.safeParse({
      name: body.name,
      category: body.category,
      about: body.about,
      bio: body.bio,
      address: body.address,
      location: body.location,
      phone: body.phone,
      website: body.website,
      openHours: body.openHours,
      actionButton: body.actionButton,
      actionDestination: body.actionDestination,
    });

    if (!parsed.success) {
      return NextResponse.json({ error: formatZodError(parsed.error) }, { status: 400 });
    }

    const fields = parsed.data;

    // Moderation Najaf check on updated text fields
    const textToCheck = [fields.name, fields.about, fields.bio].filter(Boolean).join(' ');
    if (textToCheck.trim()) {
      const { moderateContent, getModerationErrorMessage } = await import('@/lib/contentModeration');
      const moderation = await moderateContent(textToCheck);
      if (!moderation.allowed) {
        return NextResponse.json({ error: getModerationErrorMessage(moderation) }, { status: 422 });
      }
    }

    const updated = await prisma.businessPage.update({
      where: { id },
      data: {
        name: fields.name ?? page.name,
        category: fields.category ?? page.category,
        about: fields.about !== undefined ? fields.about ?? null : page.about,
        bio: fields.bio !== undefined ? fields.bio ?? null : page.bio,
        address: fields.address !== undefined ? fields.address ?? null : page.address,
        location: fields.location !== undefined ? fields.location ?? null : page.location,
        phone: fields.phone !== undefined ? fields.phone ?? null : page.phone,
        website: fields.website !== undefined ? fields.website ?? null : page.website,
        openHours: fields.openHours !== undefined ? fields.openHours ?? null : page.openHours,
        actionButton: fields.actionButton ?? page.actionButton,
        actionDestination:
          fields.actionDestination !== undefined
            ? fields.actionDestination ?? null
            : page.actionDestination,
        ourValues: body.ourValues ?? page.ourValues,
        halalCertified: body.halalCertified ?? page.halalCertified,
        halalCertificateNo: body.halalCertificateNo ?? page.halalCertificateNo,
      },
    });

    return NextResponse.json({ page: omitBusinessPageVerificationDocs(updated) });
  } catch (error) {
    console.error('[PUT /api/business-pages/[id]]', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// DELETE /api/business-pages/[id] — remove page (owner only)
export async function DELETE(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  try {
    const { id } = await params;
    const userId = await getUserId(request);
    if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const page = await prisma.businessPage.findUnique({ where: { id } });
    if (!page) return NextResponse.json({ error: 'Page not found' }, { status: 404 });
    if (page.ownerId !== userId) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

    await prisma.businessPage.delete({ where: { id } });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('[DELETE /api/business-pages/[id]]', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
