/**
 * GET /api/users-basic
 * - Returns a list of users and their basic information only
 * i.e. <UserSummaryAfterSetUp> type (id, username, name, profilePhoto).
 *
 * Use this endpoint when other complex data are not needed,
 * an example use case is searching for users to mention when
 * typing a comment or reply.
 */
import { getServerUser } from '@/lib/getServerUser';
import prisma from '@/lib/prisma/prisma';
import { searchUser } from '@/lib/prisma/searchUser';
import { fileNameToUrl } from '@/lib/storage/fileNameToUrl';
import { NextResponse } from 'next/server';
import { visibleUserWhere } from '@/lib/user-blocks';
import { genderVisibilityWhere } from '@/lib/genderRestriction';

export async function GET(request: Request) {
  const [user] = await getServerUser();
  if (!user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const searchParams = new URL(request.url);
  const search = searchParams.searchParams.get('search');
  const followingOnly = searchParams.searchParams.get('followingOnly') === 'true';
  const mentionableOnly = searchParams.searchParams.get('mentionableOnly') === 'true';
  const genderVisibleUsers = await genderVisibilityWhere(user.id);

  const res = await prisma.user.findMany({
    where: {
      AND: [
        visibleUserWhere(user.id),
        genderVisibleUsers,
        ...(mentionableOnly
          ? [
              {
                OR: [{ privacySetting: { is: null } }, { privacySetting: { is: { allowMentions: true } } }],
              },
            ]
          : []),
      ],
      ...(search && searchUser(search)),
      id: { not: user.id },
      name: {
        not: null,
      },
      username: {
        not: null,
      },
      ...(followingOnly && user?.id
        ? {
            OR: [
              {
                followers: {
                  some: {
                    followerId: user.id,
                  },
                },
              },
              {
                channels: {
                  some: {
                    subscribers: {
                      some: {
                        userId: user.id,
                      },
                    },
                  },
                },
              },
            ],
          }
        : {}),
    },
    select: {
      id: true,
      username: true,
      name: true,
      profilePhoto: true,
    },
    take: 10,
  });

  const result = res.map((u) => ({
    ...u,
    // Convert the `profilePhoto` file name to a full Bunny CDN URL
    profilePhoto: fileNameToUrl(u.profilePhoto),
  }));

  return NextResponse.json(result);
}
