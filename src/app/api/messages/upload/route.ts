import { NextRequest, NextResponse } from 'next/server';
import { v4 as uuid } from 'uuid';
import { getUserId } from '@/lib/auth/getUserId';
import { rejectIfSanctioned } from '@/lib/moderation/enforcement.service';
import prisma from '@/lib/prisma/prisma';
import { areUsersBlocked } from '@/lib/user-blocks';
import { bunnyUploadBuffer } from '@/lib/bunny';
import { rejectIfFeatureDisabled } from '@/lib/featureFlags';
import { FeatureFlagKey } from '@/lib/featureFlagKeys';
import { isBunnyConfigured, saveBufferLocally } from '@/lib/storage/localFileStore';
import { extensionForChatMedia, isAllowedChatVideoType } from '@/lib/messaging/mediaUrl';
import { ChatVideoTooLongError, processChatVideoForBunny } from '@/lib/messaging/processChatVideo';

export const dynamic = 'force-dynamic';

const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const MAX_VIDEO_BYTES = 50 * 1024 * 1024;

export async function POST(request: NextRequest) {
  const userId = await getUserId(request);
  if (!userId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const blocked = await rejectIfSanctioned(userId);
  if (blocked) return blocked;
  const disabled = await rejectIfFeatureDisabled(FeatureFlagKey.PRIVATE_MESSAGES_ENABLED);
  if (disabled) return disabled;

  const formData = await request.formData();
  const conversationId = formData.get('conversationId') as string | null;
  const image = formData.get('image') as File | null;

  if (!conversationId || !image) {
    return NextResponse.json({ error: 'Conversation ID and file are required' }, { status: 400 });
  }

  const isImage = image.type.startsWith('image/');
  const isVideo = isAllowedChatVideoType(image.type);
  if (!isImage && !isVideo) {
    return NextResponse.json({ error: 'Only image and video files are supported' }, { status: 400 });
  }

  const maxBytes = isVideo ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES;
  if (image.size > maxBytes) {
    return NextResponse.json(
      { error: isVideo ? 'Video must be smaller than 50MB' : 'Image must be smaller than 8MB' },
      { status: 400 },
    );
  }

  const conversation = await prisma.conversation.findUnique({ where: { id: conversationId } });
  if (!conversation || (conversation.participant1Id !== userId && conversation.participant2Id !== userId)) {
    return NextResponse.json({ error: 'Access denied' }, { status: 403 });
  }

  const recipientId = conversation.participant1Id === userId ? conversation.participant2Id : conversation.participant1Id;
  if (await areUsersBlocked(userId, recipientId)) {
    return NextResponse.json({ error: 'Messaging is unavailable between these users' }, { status: 403 });
  }

  const buffer = Buffer.from(await image.arrayBuffer());
  const bunnyReady = isBunnyConfigured();

  if (isVideo && bunnyReady) {
    const baseName = `${Date.now()}-${uuid()}`;
    const inputExt = extensionForChatMedia(image.type);
    try {
      const processed = await processChatVideoForBunny(buffer, inputExt, baseName);
      await bunnyUploadBuffer(processed.videoBuffer, processed.videoRelativePath);
      if (processed.posterBuffer && processed.posterRelativePath) {
        await bunnyUploadBuffer(processed.posterBuffer, processed.posterRelativePath).catch((err) => {
          console.warn('[messages/upload] Poster upload failed:', err);
        });
      }
      return NextResponse.json({ imageFileName: processed.videoRelativePath }, { status: 201 });
    } catch (err) {
      if (err instanceof ChatVideoTooLongError) {
        return NextResponse.json({ error: err.message }, { status: 400 });
      }
      console.warn('[messages/upload] Transcode failed, uploading original:', err);
      const fileName = `${baseName}.${inputExt}`;
      const relativePath = `messages/${fileName}`;
      await bunnyUploadBuffer(buffer, relativePath);
      return NextResponse.json({ imageFileName: relativePath }, { status: 201 });
    }
  }

  const fileExtension = extensionForChatMedia(image.type);
  const fileName = `${Date.now()}-${uuid()}.${fileExtension}`;
  const relativePath = `messages/${fileName}`;
  const storedName = bunnyReady
    ? (await bunnyUploadBuffer(buffer, relativePath), relativePath)
    : await saveBufferLocally(buffer, relativePath);

  return NextResponse.json({ imageFileName: storedName }, { status: 201 });
}
