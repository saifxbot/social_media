import { NextRequest, NextResponse } from 'next/server';
import { getUserId } from '@/lib/auth/getUserId';
import { rejectIfSanctioned } from '@/lib/moderation/enforcement.service';
import prisma from '@/lib/prisma/prisma';
import { bunnyUploadBuffer } from '@/lib/bunny';
import { v4 as uuid } from 'uuid';

export async function PUT(req: NextRequest) {
  try {
    const userId = await getUserId(req);

    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const blocked = await rejectIfSanctioned(userId);
    if (blocked) return blocked;

    const formData = await req.formData();
    const channelId = parseInt(formData.get('channelId') as string);
    const name = formData.get('name') as string;
    const about = formData.get('about') as string | null;
    const category = formData.get('category') as string | null;
    const avatarFile = formData.get('avatar') as File | null;
    const bannerFile = formData.get('banner') as File | null;

    if (!channelId || isNaN(channelId)) {
      return NextResponse.json({ error: 'Invalid channel ID' }, { status: 400 });
    }

    const trimmedName = typeof name === 'string' ? name.trim() : '';
    if (!trimmedName) {
      return NextResponse.json({ error: 'Channel name is required' }, { status: 400 });
    }

    if (trimmedName.length > 100) {
      return NextResponse.json({ error: 'Channel name cannot exceed 100 characters' }, { status: 400 });
    }

    if (about !== null && typeof about === 'string' && about.length > 1000) {
      return NextResponse.json({ error: 'Channel description cannot exceed 1000 characters' }, { status: 400 });
    }

    // Verify ownership
    const existingChannel = await prisma.channel.findFirst({
      where: {
        id: channelId,
        ownerId: userId,
      },
    });

    if (!existingChannel) {
      return NextResponse.json({ error: 'Channel not found or access denied' }, { status: 404 });
    }

    // Prevent duplicate channel names for the same owner
    if (trimmedName !== existingChannel.name) {
      const duplicateChannel = await prisma.channel.findFirst({
        where: {
          ownerId: userId,
          name: trimmedName,
          id: { not: channelId },
        },
      });

      if (duplicateChannel) {
        return NextResponse.json({ error: 'You already have another channel with this name' }, { status: 400 });
      }
    }

    // Handle file uploads
    let avatarPath: string | undefined = undefined;
    let bannerPath: string | undefined = undefined;

    if (avatarFile && avatarFile.size > 0) {
      const bytes = await avatarFile.arrayBuffer();
      const buffer = Buffer.from(bytes);
      const ext = avatarFile.name.split('.').pop() ?? 'jpg';
      const fileName = `channels/avatar-${Date.now()}-${uuid()}.${ext}`;
      avatarPath = await bunnyUploadBuffer(buffer, fileName);
    }

    if (bannerFile && bannerFile.size > 0) {
      const bytes = await bannerFile.arrayBuffer();
      const buffer = Buffer.from(bytes);
      const ext = bannerFile.name.split('.').pop() ?? 'jpg';
      const fileName = `channels/banner-${Date.now()}-${uuid()}.${ext}`;
      bannerPath = await bunnyUploadBuffer(buffer, fileName);
    }

    // Moderate channel name and about description
    const textToCheck = [trimmedName, about].filter(Boolean).join(' ');
    if (textToCheck.trim()) {
      const { moderateContent, getModerationErrorMessage } = await import('@/lib/contentModeration');
      const mod = await moderateContent(textToCheck);
      if (!mod.allowed) {
        return NextResponse.json({ error: getModerationErrorMessage(mod) }, { status: 422 });
      }
    }

    // Update the channel.
    // Only fields actually present in the request are updated — otherwise a partial
    // update (e.g. an avatar/banner-only upload) would wipe the channel description.
    const updateData: any = {
      name: trimmedName,
    };

    if (about !== null) {
      updateData.about = about.trim() || null;
    }

    if (category) {
      updateData.category = category;
    }

    if (avatarPath) {
      updateData.avatar = avatarPath;
    }

    if (bannerPath) {
      updateData.banner = bannerPath;
    }

    const channel = await prisma.channel.update({
      where: { id: channelId },
      data: updateData,
    });

    return NextResponse.json({
      success: true,
      channel: {
        id: channel.id,
        name: channel.name,
        handle: channel.handle,
        about: channel.about,
        category: channel.category,
        avatar: channel.avatar,
        banner: channel.banner,
        createdAt: channel.createdAt,
      },
    });
  } catch (error) {
    console.error('Error updating channel:', error);
    if (error instanceof Error && error.message.includes('Media upload failed')) {
      return NextResponse.json({ error: 'Media upload failed. Please try again.' }, { status: 502 });
    }
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to update channel' },
      { status: 500 },
    );
  }
}
