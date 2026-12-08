import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { FindUserResult, GetUser } from '@/types/definitions';
import { includeToUser } from '@/lib/prisma/includeToUser';
import { toGetUser } from '@/lib/prisma/toGetUser';
import { getServerUser } from '@/lib/getServerUser';
import { visibleUserWhere } from '@/lib/user-blocks';
import { genderVisibilityWhere } from '@/lib/genderRestriction';

export async function GET(request: Request, props: { params: Promise<{ userId: string }> }) {
  const params = await props.params;
  // The user is only for checking whether the requestee
  // is following the user being rquested.
  const [user] = await getServerUser();
  if (!user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { userId } = params;
  const genderVisibleUsers = await genderVisibilityWhere(user.id);
  const res: FindUserResult | null = await prisma.user.findFirst({
    where: {
      id: userId,
      AND: [visibleUserWhere(user.id), genderVisibleUsers],
    },
    include: includeToUser(user.id),
  });

  if (res === null) {
    return NextResponse.json(null);
  }

  const userResponse = toGetUser(res);
  return NextResponse.json<GetUser | null>(userResponse);
}
