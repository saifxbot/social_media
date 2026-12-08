import { NextResponse } from 'next/server';
import { useUpdateProfileAndCoverPhoto } from '@/features/profile/hooks/useUpdateProfileAndCoverPhoto';
import { getServerUser } from '@/lib/getServerUser';
import prisma from '@/lib/prisma/prisma';

export async function POST(request: Request, props: { params: Promise<{ userId: string }> }) {
  const params = await props.params;
  return useUpdateProfileAndCoverPhoto({
    request,
    toUpdate: 'coverPhoto',
    userIdParam: params.userId,
  });
}

/** Remove the user's cover photo so the profile falls back to the default cover. */
export async function DELETE(_request: Request, props: { params: Promise<{ userId: string }> }) {
  const params = await props.params;
  const [user] = await getServerUser();
  if (!user || user.id !== params.userId) {
    return NextResponse.json({}, { status: 401 });
  }

  await prisma.user.update({
    where: { id: user.id },
    data: { coverPhoto: null },
  });

  return NextResponse.json({ coverPhoto: null });
}
