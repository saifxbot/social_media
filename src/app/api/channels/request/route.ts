import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { bunnyUploadBuffer, bunnyDelete } from '@/lib/bunny';
import { v4 as uuid } from 'uuid';
import { getServerUser } from '@/lib/getServerUser';
import { rejectIfSanctioned } from '@/lib/moderation/enforcement.service';
import { ChannelCategory } from '@prisma/client';

export async function POST(req: NextRequest) {
  const uploadedPaths: string[] = [];
  try {
    const [user] = await getServerUser();

    if (!user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const blocked = await rejectIfSanctioned(user.id);
    if (blocked) return blocked;

    // Only one pending request at a time
    const existing = await prisma.channelRequest.findFirst({
      where: { userId: user.id, status: 'PENDING' },
    });
    if (existing) {
      return NextResponse.json({ error: 'You already have a pending channel request.' }, { status: 400 });
    }

    // Also block if they already have a channel
    const existingChannel = await prisma.channel.findFirst({
      where: { ownerId: user.id },
    });
    if (existingChannel) {
      return NextResponse.json({ error: 'You already have a channel.' }, { status: 400 });
    }

    const formData = await req.formData();
    const name = (formData.get('name') as string)?.trim();
    const handle = (formData.get('handle') as string)?.replace(/[^a-zA-Z0-9_]/g, '');
    const about = (formData.get('about') as string | null)?.trim() || null;
    const category = (formData.get('category') as string) || 'OTHER';
    if (!Object.values(ChannelCategory).includes(category as ChannelCategory)) {
      return NextResponse.json({ error: 'Invalid channel category' }, { status: 400 });
    }
    const facebookUrl = (formData.get('facebookUrl') as string | null)?.trim() || null;
    const youtubeUrl = (formData.get('youtubeUrl') as string | null)?.trim() || null;
    const instagramUrl = (formData.get('instagramUrl') as string | null)?.trim() || null;
    const tiktokUrl = (formData.get('tiktokUrl') as string | null)?.trim() || null;
    const otherUrls = (formData.get('otherUrls') as string | null)?.trim() || null;
    const avatarFile = formData.get('avatar') as File | null;
    const bannerFile = formData.get('banner') as File | null;

    if (!name) return NextResponse.json({ error: 'Channel name is required' }, { status: 400 });
    if (!handle) return NextResponse.json({ error: 'Channel handle is required' }, { status: 400 });
    if (!/^[a-zA-Z0-9_]+$/.test(handle)) {
      return NextResponse.json({ error: 'Handle can only contain letters, numbers, and underscores' }, { status: 400 });
    }

    // Check handle uniqueness in both Channel and pending ChannelRequests
    const takenHandle = await prisma.channel.findUnique({ where: { handle: handle.toLowerCase() } });
    if (takenHandle) return NextResponse.json({ error: 'This handle is already taken' }, { status: 400 });

    const takenHandleRequest = await prisma.channelRequest.findFirst({
      where: { handle: handle.toLowerCase(), status: 'PENDING' },
    });
    if (takenHandleRequest) return NextResponse.json({ error: 'This handle is already taken' }, { status: 400 });

    // Upload images if provided
    let avatarUrl: string | null = null;
    let bannerUrl: string | null = null;

    if (avatarFile) {
      const buffer = Buffer.from(await avatarFile.arrayBuffer());
      const ext = avatarFile.name.split('.').pop() ?? 'jpg';
      const fileName = `channel-requests/avatar-${Date.now()}-${uuid()}.${ext}`;
      avatarUrl = await bunnyUploadBuffer(buffer, fileName);
      uploadedPaths.push(fileName);
    }

    if (bannerFile) {
      const buffer = Buffer.from(await bannerFile.arrayBuffer());
      const ext = bannerFile.name.split('.').pop() ?? 'jpg';
      const fileName = `channel-requests/banner-${Date.now()}-${uuid()}.${ext}`;
      bannerUrl = await bunnyUploadBuffer(buffer, fileName);
      uploadedPaths.push(fileName);
    }

    const request = await prisma.channelRequest.create({
      data: {
        userId: user.id,
        name,
        handle: handle.toLowerCase(),
        about,
        category: category as ChannelCategory,
        avatarUrl,
        bannerUrl,
        facebookUrl,
        youtubeUrl,
        instagramUrl,
        tiktokUrl,
        otherUrls,
      },
    });

    return NextResponse.json({ success: true, requestId: request.id });
  } catch (error) {
    console.error('Error creating channel request:', error);
    await Promise.allSettled(uploadedPaths.map((path) => bunnyDelete(path)));
    if ((error as { code?: string })?.code === 'P2002') {
      return NextResponse.json({ error: 'This handle is already taken' }, { status: 400 });
    }
    return NextResponse.json({ error: 'Failed to submit request' }, { status: 500 });
  }
}
