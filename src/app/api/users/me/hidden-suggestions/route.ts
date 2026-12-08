import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getServerUser } from '@/lib/getServerUser';
import { hideFriendSuggestion, HiddenFriendSuggestionError } from '@/lib/hiddenFriendSuggestions';

const hideSuggestionSchema = z.object({ targetUserId: z.string().min(1) });

export async function POST(request: Request) {
  const [user] = await getServerUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const { targetUserId } = hideSuggestionSchema.parse(await request.json());
    await hideFriendSuggestion(user.id, targetUserId);
    return NextResponse.json({ hidden: true, targetUserId });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: 'targetUserId is required' }, { status: 400 });
    }
    if (error instanceof HiddenFriendSuggestionError) {
      if (error.code === 'SELF_HIDE') {
        return NextResponse.json({ error: 'You cannot hide yourself' }, { status: 400 });
      }
      if (error.code === 'USER_NOT_FOUND') {
        return NextResponse.json({ error: 'User not found' }, { status: 404 });
      }
    }

    console.error('Failed to hide friend suggestion:', error);
    return NextResponse.json({ error: 'Failed to hide suggestion' }, { status: 500 });
  }
}
