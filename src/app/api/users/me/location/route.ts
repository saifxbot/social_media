import { NextRequest, NextResponse } from 'next/server';
import { getUserId } from '@/lib/auth/getUserId';
import prisma from '@/lib/prisma/prisma';
import { locationSchema } from '@/lib/location/validation';

export async function GET(request: NextRequest) {
  const userId = await getUserId(request);
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { country: true, locationSource: true },
  });
  return NextResponse.json({ location: user });
}

export async function PUT(request: NextRequest) {
  const userId = await getUserId(request);
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const parsed = locationSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Invalid location' }, { status: 400 });
  }

  const { country, source } = parsed.data;
  const location = await prisma.user.update({
    where: { id: userId },
    data: { country, locationSource: source },
    select: { country: true, locationSource: true },
  });
  return NextResponse.json({ location });
}
