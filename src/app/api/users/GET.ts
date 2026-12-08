/**
 * GET /api/users
 * - Returns a list of users, it allows filtering by `gender`,
 * `relationshipStatus` and by followers/following.
 * - `suggestions=1` excludes hidden suggestions, friends, and pending requests
 *   so the Friends grid and sidebar stay in sync after relation actions.
 */
import { getServerUser } from '@/lib/getServerUser';
import { includeToUser } from '@/lib/prisma/includeToUser';
import prisma from '@/lib/prisma/prisma';
import { searchUser } from '@/lib/prisma/searchUser';
import { toGetUser } from '@/lib/prisma/toGetUser';
import { Gender, RelationshipStatus } from '@prisma/client';
import { snakeCase, toUpper } from 'lodash';
import { NextResponse } from 'next/server';
import { FindUserResult, GetUser } from '@/types/definitions';
import { visibleUserWhere } from '@/lib/user-blocks';
import { genderVisibilityWhere } from '@/lib/genderRestriction';
import { friendSuggestionExcludeWhere } from '@/lib/hiddenFriendSuggestions';

export async function GET(request: Request) {
  /**
   * The [user] will only be used to check whether the
   * user requesting has followed the Users or not.
  */
  const [user] = await getServerUser();
  if (!user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const genderVisibleUsers = await genderVisibilityWhere(user.id);

  // Fetch logged in user's gender directly from Prisma if available
  let currentUserGender: Gender | undefined;
  if (user.id) {
    const dbUser = await prisma.user.findUnique({
      where: { id: user.id },
      select: { gender: true },
    });
    if (dbUser?.gender) {
      currentUserGender = dbUser.gender;
    }
  }

  const limit = parseInt(searchParams.get('limit') || '4', 10);
  const offset = parseInt(searchParams.get('offset') || '0', 10);

  const search = searchParams.get('search');
  const rawGender = searchParams.get('gender');
  const requestedGender = rawGender ? (toUpper(snakeCase(rawGender)) as Gender) : undefined;

  // Default to logged-in user's gender for friend discovery if not explicitly specified
  const effectiveGender = requestedGender || currentUserGender;
  const relationshipStatus = toUpper(snakeCase(searchParams.get('relationship-status') || undefined));
  const followersOf = searchParams.get('followers-of');
  const followingOf = searchParams.get('following-of');
  const suggestionMode = searchParams.get('suggestions') === '1';

  const isFollowQuery = Boolean(followersOf || followingOf);

  const res: FindUserResult[] | null = await prisma.user.findMany({
    where: {
      AND: [
        visibleUserWhere(user?.id),
        ...(!isFollowQuery ? [genderVisibleUsers] : []),
        ...(suggestionMode && user?.id ? [friendSuggestionExcludeWhere(user.id)] : []),
      ],
      ...(search && searchUser(search)),
      ...(requestedGender
        ? { gender: requestedGender }
        : currentUserGender && !isFollowQuery
          ? { gender: currentUserGender }
          : {}),
      ...(relationshipStatus && {
        relationshipStatus: relationshipStatus as RelationshipStatus,
      }),
      ...(followersOf && {
        following: {
          some: {
            followingId: followersOf,
          },
        },
      }),
      ...(followingOf && {
        followers: {
          some: {
            followerId: followingOf,
          },
        },
      }),
      ...(!isFollowQuery && user?.id
        ? {
            id: {
              not: user.id,
            },
          }
        : {}),
      name: {
        not: null,
      },
      username: {
        not: null,
      },
    },
    include: includeToUser(user.id),
    take: limit,
    skip: offset,
  });

  if (res === null) {
    return NextResponse.json(null);
  }

  const users = res.map((singleUser) => toGetUser(singleUser));
  return NextResponse.json<GetUser[] | null>(users);
}
