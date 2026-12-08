import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { getUserId } from '@/lib/auth/getUserId';
import { uploadBusinessPageImage } from '@/lib/businessPage/uploadBusinessPageImage';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  try {
    const { id } = await params;
    const userId = await getUserId(request);
    if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const page = await prisma.businessPage.findUnique({ where: { id } });
    if (!page) return NextResponse.json({ error: 'Page not found' }, { status: 404 });
    if (page.ownerId !== userId) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

    const formData = await request.formData();
    const file = formData.get('file') as Blob | null;
    if (!file || file.size === 0) {
      return NextResponse.json({ error: 'File is required.' }, { status: 400 });
    }

    const result = await uploadBusinessPageImage(file, 'logo');
    if ('error' in result) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    const updated = await prisma.businessPage.update({
      where: { id },
      data: { logo: result.url },
    });

    return NextResponse.json({ logo: updated.logo });
  } catch (error) {
    console.error('[POST /api/business-pages/[id]/logo]', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
