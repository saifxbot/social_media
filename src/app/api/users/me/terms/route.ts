import { NextRequest, NextResponse } from 'next/server';
import { getUserId } from '@/lib/auth/getUserId';
import prisma from '@/lib/prisma/prisma';
import { CURRENT_TERMS_VERSION } from '@/lib/terms';

export async function GET(request: NextRequest) {
  const userId = await getUserId(request);
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { termsAcceptedAt: true, termsVersion: true },
  });
  return NextResponse.json({
    accepted: !!user?.termsAcceptedAt && user.termsVersion === CURRENT_TERMS_VERSION,
  });
}

/** Records that the signed-in user agreed to the current Terms and Privacy Policy. */
export async function POST(request: NextRequest) {
  const userId = await getUserId(request);
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const body = await request.json().catch(() => null);
  if (body?.accepted !== true) {
    return NextResponse.json({ error: 'You must agree to the Terms and Privacy Policy' }, { status: 400 });
  }

  await prisma.user.update({
    where: { id: userId },
    data: { termsAcceptedAt: new Date(), termsVersion: CURRENT_TERMS_VERSION },
  });
  return NextResponse.json({ accepted: true });
}
