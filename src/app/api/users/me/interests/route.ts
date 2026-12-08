import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getUserId } from '@/lib/auth/getUserId';
import prisma from '@/lib/prisma/prisma';
import { ALL_INTEREST_KEYS, MAX_INTERESTS } from '@/lib/interests/catalog';

const updateInterestsSchema = z.object({
  interests: z
    .array(z.string())
    .max(MAX_INTERESTS, `You can pick up to ${MAX_INTERESTS} interests`)
    .refine((keys) => keys.every((key) => ALL_INTEREST_KEYS.has(key)), 'Unknown interest selected'),
});

export async function GET(request: NextRequest) {
  const userId = await getUserId(request);
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const [rows, user] = await Promise.all([
    prisma.userInterest.findMany({ where: { userId }, select: { interestKey: true } }),
    prisma.user.findUnique({ where: { id: userId }, select: { interestsOnboardedAt: true } }),
  ]);
  return NextResponse.json({
    // Keys saved before the catalog changed are ignored, so the picker never re-submits an unknown one.
    interests: rows.map((row) => row.interestKey).filter((key) => ALL_INTEREST_KEYS.has(key)),
    onboarded: !!user?.interestsOnboardedAt,
  });
}

/** Replaces the user's interests. An empty list is valid (used by "Skip" and by clearing in Settings). */
export async function PUT(request: NextRequest) {
  const userId = await getUserId(request);
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const parsed = updateInterestsSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Invalid interests' }, { status: 400 });
  }

  const keys = [...new Set(parsed.data.interests)];
  await prisma.$transaction([
    prisma.userInterest.deleteMany({ where: { userId } }),
    prisma.userInterest.createMany({ data: keys.map((interestKey) => ({ userId, interestKey })) }),
    prisma.user.update({ where: { id: userId }, data: { interestsOnboardedAt: new Date() } }),
  ]);
  return NextResponse.json({ interests: keys });
}
