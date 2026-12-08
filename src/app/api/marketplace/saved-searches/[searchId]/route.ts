/**
 * PATCH  /api/marketplace/saved-searches/:searchId — rename, or mute/unmute alerts.
 * DELETE /api/marketplace/saved-searches/:searchId
 * POST   /api/marketplace/saved-searches/:searchId — mark as opened, clearing its badge.
 *
 * `POST` carries no body on purpose: opening a search is not an edit, it just moves the
 * `lastOpenedAt` watermark the new-match count is measured against.
 */
import { NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma/prisma';
import { getServerUser } from '@/lib/getServerUser';
import { marketplaceSavedSearchUpdateSchema } from '@/lib/validations/marketplace';

/** Resolves the id and confirms it belongs to the caller — every verb here needs both. */
async function findOwnedSearch(searchId: string, userId: string) {
  const id = parseInt(searchId, 10);
  if (Number.isNaN(id)) return null;

  const search = await prisma.marketplaceSavedSearch.findUnique({
    where: { id },
    select: { id: true, userId: true },
  });

  return search?.userId === userId ? search : null;
}

interface Context {
  params: { searchId: string };
}

export async function PATCH(request: Request, { params }: Context) {
  const [user] = await getServerUser();
  if (!user) return NextResponse.json({}, { status: 401 });

  const search = await findOwnedSearch(params.searchId, user.id);
  if (!search) return NextResponse.json({ error: 'Saved search not found.' }, { status: 404 });

  try {
    const body = marketplaceSavedSearchUpdateSchema.parse(await request.json());

    const updated = await prisma.marketplaceSavedSearch.update({
      where: { id: search.id },
      data: {
        ...(body.name !== undefined && { name: body.name }),
        ...(body.notify !== undefined && { notify: body.notify }),
      },
      select: { id: true, name: true, queryString: true, notify: true, createdAt: true },
    });

    return NextResponse.json({ ...updated, newMatchCount: 0 });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.issues[0]?.message ?? 'Invalid update.' }, { status: 422 });
    }
    console.error('[PATCH /api/marketplace/saved-searches/:searchId]', error);
    return NextResponse.json({ error: 'Failed to update this search.' }, { status: 500 });
  }
}

export async function DELETE(request: Request, { params }: Context) {
  const [user] = await getServerUser();
  if (!user) return NextResponse.json({}, { status: 401 });

  const search = await findOwnedSearch(params.searchId, user.id);
  if (!search) return NextResponse.json({ error: 'Saved search not found.' }, { status: 404 });

  await prisma.marketplaceSavedSearch.delete({ where: { id: search.id } });
  return NextResponse.json({ ok: true });
}

export async function POST(request: Request, { params }: Context) {
  const [user] = await getServerUser();
  if (!user) return NextResponse.json({}, { status: 401 });

  const search = await findOwnedSearch(params.searchId, user.id);
  if (!search) return NextResponse.json({ error: 'Saved search not found.' }, { status: 404 });

  await prisma.marketplaceSavedSearch.update({
    where: { id: search.id },
    data: { lastOpenedAt: new Date() },
  });

  return NextResponse.json({ ok: true });
}
