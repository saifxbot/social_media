import { NextRequest, NextResponse } from 'next/server';
import { getUserId } from '@/lib/auth/getUserId';
import prisma from '@/lib/prisma/prisma';
import { unlink } from 'fs/promises';
import path from 'path';

export async function DELETE(req: NextRequest) {
  try {
    const userId = await getUserId(req);

    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const channelId = searchParams.get('id');

    if (!channelId) {
      return NextResponse.json({ error: 'Channel ID is required' }, { status: 400 });
    }

    // Find the channel and verify ownership
    const channel = await prisma.channel.findUnique({
      where: { id: parseInt(channelId) },
    });

    if (!channel) {
      return NextResponse.json({ error: 'Channel not found' }, { status: 404 });
    }

    if (channel.ownerId !== userId) {
      return NextResponse.json({ error: 'You do not have permission to delete this channel' }, { status: 403 });
    }

    // Delete avatar and banner files if they exist
    try {
      if (channel.avatar) {
        const avatarPath = path.join(process.cwd(), 'public', channel.avatar);
        await unlink(avatarPath).catch(() => {}); // Ignore errors if file doesn't exist
      }
      if (channel.banner) {
        const bannerPath = path.join(process.cwd(), 'public', channel.banner);
        await unlink(bannerPath).catch(() => {}); // Ignore errors if file doesn't exist
      }
    } catch (error) {
      console.error('Error deleting files:', error);
      // Continue with channel deletion even if file deletion fails
    }

    // Delete the channel (this will cascade delete related data)
    await prisma.channel.delete({
      where: { id: parseInt(channelId) },
    });

    return NextResponse.json({ success: true, message: 'Channel deleted successfully' });
  } catch (error) {
    console.error('Error deleting channel:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to delete channel' },
      { status: 500 },
    );
  }
}
