import { NextResponse } from 'next/server';
import { getServerUser } from '@/lib/getServerUser';
import { unblockUser } from '@/lib/user-blocks';

export async function DELETE(_request: Request, props: { params: Promise<{ targetUserId: string }> }) {
  const params = await props.params;
  const [user] = await getServerUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  await unblockUser(user.id, params.targetUserId);
  return NextResponse.json({ blocked: false, targetUserId: params.targetUserId });
}
