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
    const formData = await req.formData();
    const name = formData.get('name') as string;
    const handle = formData.get('handle') as string;
    const email = formData.get('email') as string | null;
    const phone = formData.get('phone') as string | null;
    const about = formData.get('about') as string | null;
    const category = formData.get('category') as string | null;
    const avatarFile = formData.get('avatar') as File | null;
    const bannerFile = formData.get('banner') as File | null;
    const facebookUrl = formData.get('facebookUrl') as string | null;
    const youtubeUrl = formData.get('youtubeUrl') as string | null;
    const instagramUrl = formData.get('instagramUrl') as string | null;
    const tiktokUrl = formData.get('tiktokUrl') as string | null;
    const otherUrls = formData.get('otherUrls') as string | null;

    if (!name || typeof name !== 'string' || !name.trim()) {
      return NextResponse.json({ error: 'Channel name is required' }, { status: 400 });
    }

    if (category && !Object.values(ChannelCategory).includes(category as ChannelCategory)) {
      return NextResponse.json({ error: 'Invalid channel category' }, { status: 400 });
    }

    let userId = user?.id;

    if (!userId) {
      if (!email || typeof email !== 'string') {
        return NextResponse.json({ error: 'Email is required' }, { status: 400 });
      }
      if (!phone || typeof phone !== 'string') {
        return NextResponse.json({ error: 'Phone number is required' }, { status: 400 });
      }

      const existingUser = await prisma.user.findUnique({
        where: { email: email.toLowerCase() },
        select: { id: true },
      });
      if (existingUser) {
        return NextResponse.json(
          { error: 'An account with this email already exists. Please log in to request a channel.' },
          { status: 409 },
        );
      }

      // Generate a random username or base it on the email
      const baseUsername = email.split('@')[0].replace(/[^a-zA-Z0-9_]/g, '');
      let username = baseUsername || 'guest';
      // Ensure uniqueness of username
      let userExists = await prisma.user.findUnique({ where: { username } });
      let counter = 1;
      while (userExists) {
        username = `${baseUsername}${counter}`;
        userExists = await prisma.user.findUnique({ where: { username } });
        counter++;
      }

      const guestUser = await prisma.user.create({
        data: {
          name: name.trim() + ' Guest',
          username: username.toLowerCase(),
          email: email.toLowerCase(),
          phoneNumber: phone,
        },
      });
      userId = guestUser.id;
    }
    const blocked = await rejectIfSanctioned(userId);
    if (blocked) return blocked;

    if (!handle || typeof handle !== 'string') {
      return NextResponse.json({ error: 'Channel handle is required' }, { status: 400 });
    }

    if (!/^[a-zA-Z0-9_]+$/.test(handle)) {
      return NextResponse.json({ error: 'Handle can only contain letters, numbers, and underscores' }, { status: 400 });
    }

    // Check handle uniqueness in both Channel and pending ChannelRequests
    const existingHandle = await prisma.channel.findUnique({
      where: { handle: handle.toLowerCase() },
    });

    if (existingHandle) {
      return NextResponse.json({ error: 'This handle is already taken' }, { status: 400 });
    }

    const takenHandleRequest = await prisma.channelRequest.findFirst({
      where: { handle: handle.toLowerCase(), status: 'PENDING' },
    });
    if (takenHandleRequest) {
      return NextResponse.json({ error: 'This handle is already taken' }, { status: 400 });
    }

    // Check if user already has a pending request
    const existing = await prisma.channelRequest.findFirst({
      where: { userId, status: 'PENDING' },
    });
    if (existing) {
      return NextResponse.json({ error: 'You already have a pending channel request.' }, { status: 400 });
    }

    // Also block if they already have a channel
    const existingChannel = await prisma.channel.findFirst({
      where: { ownerId: userId },
    });
    if (existingChannel) {
      return NextResponse.json({ error: 'You already have a channel.' }, { status: 400 });
    }

    // Handle file uploads
    let avatarPath: string | null = null;
    let bannerPath: string | null = null;

    if (avatarFile) {
      const bytes = await avatarFile.arrayBuffer();
      const buffer = Buffer.from(bytes);
      const ext = avatarFile.name.split('.').pop() ?? 'jpg';
      const fileName = `channel-requests/avatar-${Date.now()}-${uuid()}.${ext}`;
      avatarPath = await bunnyUploadBuffer(buffer, fileName);
      uploadedPaths.push(fileName);
    }

    if (bannerFile) {
      const bytes = await bannerFile.arrayBuffer();
      const buffer = Buffer.from(bytes);
      const ext = bannerFile.name.split('.').pop() ?? 'jpg';
      const fileName = `channel-requests/banner-${Date.now()}-${uuid()}.${ext}`;
      bannerPath = await bunnyUploadBuffer(buffer, fileName);
      uploadedPaths.push(fileName);
    }

    // Create the channel request
    const channelRequest = await prisma.channelRequest.create({
      data: {
        userId,
        name: name.trim(),
        handle: handle.toLowerCase(),
        about: about?.trim() || null,
        category: (category || 'OTHER') as ChannelCategory,
        avatarUrl: avatarPath,
        bannerUrl: bannerPath,
        facebookUrl: facebookUrl?.trim() || null,
        youtubeUrl: youtubeUrl?.trim() || null,
        instagramUrl: instagramUrl?.trim() || null,
        tiktokUrl: tiktokUrl?.trim() || null,
        otherUrls: otherUrls?.trim() || null,
      },
    });

    return NextResponse.json({
      success: true,
      message: 'Channel request submitted for approval',
      requestId: channelRequest.id,
    });
  } catch (error) {
    console.error('Error creating channel request:', error);
    await Promise.allSettled(uploadedPaths.map((path) => bunnyDelete(path)));
    if ((error as { code?: string })?.code === 'P2002') {
      return NextResponse.json({ error: 'This handle is already taken' }, { status: 400 });
    }
    return NextResponse.json({ error: 'Failed to create channel request' }, { status: 500 });
  }
}
