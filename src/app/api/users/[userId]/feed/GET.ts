import { NextResponse } from 'next/server';
import { GetPost } from '@/types/definitions';
import { getServerUser } from '@/lib/getServerUser';
import { getFeedPageFromUrl } from '@/lib/feed/getFeedPage';

export async function GET(request: Request, props: { params: Promise<{ userId: string }> }) {
  const params = await props.params;

  const [user] = await getServerUser();
  if (!user || params.userId !== user.id) return NextResponse.json({}, { status: 401 });

  const posts = await getFeedPageFromUrl(user.id, request.url);
  return NextResponse.json<GetPost[]>(posts);
}
