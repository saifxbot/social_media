/**
 * GET /api/users/:userId/photos
 * - Returns the visual media URLs of the specified user.
 */

import prisma from '@/lib/prisma/prisma';
import { ACTIVE_POST_WHERE } from '@/lib/postVisibility';
import { fileNameToUrl } from '@/lib/storage/fileNameToUrl';
import { NextResponse } from 'next/server';
import { GetVisualMedia } from '@/types/definitions';
import { getServerUser } from '@/lib/getServerUser';
import { areUsersBlocked } from '@/lib/user-blocks';
import { validateGenderInteraction } from '@/lib/genderRestriction';
import { loadVideoPoliciesByFile } from '@/lib/moderation/videoPolicy';

export async function GET(request: Request, props: { params: Promise<{ userId: string }> }) {
  const params = await props.params;
  const [viewer] = await getServerUser();
  if (viewer && (await areUsersBlocked(viewer.id, params.userId))) {
    return NextResponse.json(null, { status: 404 });
  }
  if (viewer && !(await validateGenderInteraction(viewer.id, params.userId)).isAllowed) {
    return NextResponse.json(null, { status: 404 });
  }
  const res = await prisma.visualMedia.findMany({
    where: {
      userId: params.userId,
      // Media from moderated posts is hidden with the post (checklist item 2).
      post: ACTIVE_POST_WHERE,
    },
    orderBy: {
      id: 'desc',
    },
  });

  const videoPolicies = await loadVideoPoliciesByFile(
    res.filter((item) => item.type === 'VIDEO').map((item) => item.fileName),
    viewer?.id,
  );

  const visualMedia: GetVisualMedia[] | null = res.map((item) => {
    const policy = videoPolicies.get(item.fileName);
    return {
      type: item.type,
      // Under-18 viewers of an age-restricted video get no playback URL at all.
      url: policy?.ageGate === 'BLOCKED' ? '' : fileNameToUrl(item.fileName)!,
      ...policy,
    };
  });

  return NextResponse.json(visualMedia);
}
