import { useUpdateProfileAndCoverPhoto } from '@/features/profile/hooks/useUpdateProfileAndCoverPhoto';
import { getServerUser } from '@/lib/getServerUser';
import prisma from '@/lib/prisma/prisma';
import { NextResponse } from 'next/server';

export async function POST(request: Request, props: { params: Promise<{ userId: string }> }) {
  const params = await props.params;
  return useUpdateProfileAndCoverPhoto({
    request,
    toUpdate: 'profilePhoto',
    userIdParam: params.userId,
  });
}

/** Set a preset avatar URL directly (no file upload needed). */
export async function PUT(request: Request, props: { params: Promise<{ userId: string }> }) {
  const params = await props.params;
  const [user] = await getServerUser();
  if (!user || user.id !== params.userId) {
    return NextResponse.json({}, { status: 401 });
  }

  const body = (await request.json()) as { presetUrl?: string };
  const { presetUrl } = body;

  if (!presetUrl || typeof presetUrl !== 'string') {
    return NextResponse.json({ error: 'presetUrl is required.' }, { status: 400 });
  }

  // Only allow DiceBear avatar URLs as presets
  if (!presetUrl.startsWith('https://api.dicebear.com/')) {
    return NextResponse.json({ error: 'Invalid preset URL.' }, { status: 400 });
  }

  await prisma.user.update({
    where: { id: user.id },
    data: { profilePhoto: presetUrl },
  });

  return NextResponse.json({ uploadedTo: presetUrl });
}
