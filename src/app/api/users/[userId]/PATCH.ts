/**
 * PATCH /api/users/:userId
 * Allows an authenticated user to update their information.
 */
import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { Prisma, UserLifecycleType } from '@prisma/client';
import { getServerUser } from '@/lib/getServerUser';
import { userAboutSchema } from '@/lib/validations/userAbout';
import { toGetUser } from '@/lib/prisma/toGetUser';
import { includeToUser } from '@/lib/prisma/includeToUser';
import { recordLifecycleEventOnce } from '@/lib/analytics/recordLifecycleEvent';

export async function PATCH(request: Request, props: { params: Promise<{ userId: string }> }) {
  const [user] = await getServerUser();
  const { userId } = await props.params;

  if (!user || user.id !== userId) {
    return NextResponse.json({}, { status: 401 });
  }

  const userAbout = await request.json();

  const validate = userAboutSchema.safeParse(userAbout);

  if (validate.success) {
    // Gender is chosen once at sign-up and can't be changed afterwards.
    const { gender: requestedGender, ...profileData } = validate.data;
    const existing = await prisma.user.findUnique({
      where: { id: user.id },
      select: { gender: true, name: true, bio: true },
    });
    if (existing?.gender && requestedGender !== existing.gender) {
      return NextResponse.json({ errorMessage: 'Gender cannot be changed once it has been selected.' }, { status: 403 });
    }

    // Instant gates only; AI runs after save so model warmup/busy never blocks profile save.
    const { moderateContentInstantGates, getModerationErrorMessage } = await import(
      '@/lib/contentModeration'
    );
    type DeferredField = { field: 'name' | 'bio'; submitted: string; previous: string | null };
    const fieldsToDefer: DeferredField[] = [];

    for (const field of ['name', 'bio'] as const) {
      const submitted = validate.data[field];
      if (!submitted?.trim()) continue;
      const moderation = await moderateContentInstantGates(submitted);
      if (!moderation.allowed) {
        return NextResponse.json({ errorMessage: getModerationErrorMessage(moderation) }, { status: 422 });
      }
      const previous = existing?.[field] ?? null;
      if (submitted !== previous && !moderation.isSacred && moderation.source !== 'llm') {
        fieldsToDefer.push({ field, submitted, previous });
      }
    }

    try {
      const res = await prisma.user.update({
        where: {
          id: user.id,
        },
        data: {
          ...profileData,
          ...(!existing?.gender && requestedGender ? { gender: requestedGender } : {}),
          birthDate: validate.data.birthDate && new Date(validate.data.birthDate),
        },
        include: includeToUser(user.id),
      });

      if (fieldsToDefer.length > 0) {
        const { scheduleDeferredProfileModeration } = await import(
          '@/lib/moderation/deferredProfileModeration'
        );
        scheduleDeferredProfileModeration({ userId: user.id, fields: fieldsToDefer });
      }

      // Persist onboarding/profile lifecycle milestones for retention analytics.
      // These writes are intentionally isolated from the main profile update so
      // analytics failures never cause a successful profile update to fail.
      try {
        await Promise.all([
          recordLifecycleEventOnce({
            userId: user.id,
            eventType: UserLifecycleType.PROFILE_COMPLETED,
          }),
          recordLifecycleEventOnce({
            userId: user.id,
            eventType: UserLifecycleType.ONBOARDING_COMPLETED,
          }),
        ]);
      } catch (error) {
        console.error(
          '[PATCH /api/users/:userId] Failed to record lifecycle events:',
          error,
        );
      }

      return NextResponse.json(toGetUser(res));
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError) {
        if (e.code === 'P2002') {
          if (e.meta) {
            const field = (e.meta.target as string[])[0];
            const error = {
              field,
              message: `This ${field} is already taken.`,
            };

            return NextResponse.json(error, { status: 409 });
          }
        }

        return NextResponse.json(
          { errorMessage: 'Database (prisma) error.' },
          { status: 502 },
        );
      }

      console.error('[PATCH /api/users/:userId] Failed to update profile:', e);
      return NextResponse.json({ errorMessage: 'Could not save your profile. Please try again.' }, { status: 500 });
    }
  } else {
    return NextResponse.json(
      { errorMessage: validate.error.issues[0].message },
      { status: 400 },
    );
  }
}
