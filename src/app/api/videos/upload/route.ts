import { NextRequest, NextResponse } from 'next/server';
import { randomBytes } from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import { getServerUser } from '@/lib/getServerUser';
import { rejectIfSanctioned } from '@/lib/moderation/enforcement.service';
import { createVideoUploadToken } from '@/lib/auth/videoUploadToken';

const MAX_VIDEO_SIZE_BYTES = 500 * 1024 * 1024;

export async function POST(req: NextRequest) {
  try {
    const [user] = await getServerUser();
    if (!user?.id) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }
    const blocked = await rejectIfSanctioned(user.id);
    if (blocked) return blocked;

    const data = await req.formData();
    const file = data.get('video') as File;

    if (!file) {
      return NextResponse.json({ success: false, error: 'No video file provided' }, { status: 400 });
    }

    // Validate file type
    if (!file.type.startsWith('video/')) {
      return NextResponse.json({ success: false, error: 'File must be a video' }, { status: 400 });
    }

    if (file.size > MAX_VIDEO_SIZE_BYTES) {
      return NextResponse.json({ success: false, error: 'Video must be 500 MB or smaller' }, { status: 413 });
    }

    // Create uploads directory if it doesn't exist
    const uploadsDir = path.join(process.cwd(), 'public', 'uploads');
    await fs.mkdir(uploadsDir, { recursive: true });

    // Generate a unique filename. The renditions and thumbnail are named after it, so it has a
    // random part (their URLs can't be guessed from the time and the user's file name) and a
    // bounded length (it becomes part of a media id).
    const timestamp = Date.now();
    const sanitizedName = file.name.replace(/[^a-zA-Z0-9.-]/g, '_');
    const extension = path.extname(sanitizedName).slice(0, 10);
    const stem = path.basename(sanitizedName, path.extname(sanitizedName)).slice(0, 60);
    const filename = `${timestamp}-${randomBytes(6).toString('hex')}_${stem}${extension}`;
    const filepath = path.join(uploadsDir, filename);

    // Write file to disk
    const arrayBuffer = await file.arrayBuffer();
    await fs.writeFile(filepath, new Uint8Array(arrayBuffer));

    return NextResponse.json({
      success: true,
      filename,
      uploadToken: createVideoUploadToken(user.id, filename),
      size: file.size,
      type: file.type,
    });
  } catch (error) {
    console.error('Upload error:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Upload failed',
      },
      { status: 500 },
    );
  }
}
