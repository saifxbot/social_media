import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { v4 as uuid } from 'uuid';
import { uploadObject } from '@/lib/storage/uploadObject';
import { fileNameToUrl } from '@/lib/storage/fileNameToUrl';
import { getServerUser } from '@/lib/getServerUser';

const ALLOWED_FILE_TYPES = ['image/jpeg', 'image/jpg', 'image/png'];
export async function useUpdateProfileAndCoverPhoto({
  request,
  userIdParam,
  toUpdate,
}: {
  request: Request;
  userIdParam: string;
  toUpdate: 'profilePhoto' | 'coverPhoto';
}) {
  const [user] = await getServerUser();
  if (!user || user.id !== userIdParam) {
    return NextResponse.json({}, { status: 401 });
  }
  const userId = user.id;

  const formData = await request.formData();
  const file = formData.get('file') as Blob | null;

  if (!file) {
    return NextResponse.json({ error: 'File blob is required.' }, { status: 400 });
  }

  try {
    const fileExtension = file.type.split('/')[1];
    if (!ALLOWED_FILE_TYPES.includes(file.type)) {
      return NextResponse.json({ error: 'Unsupported file type.' }, { status: 400 });
    }

    // Upload image to Bunny CDN
    const buffer = Buffer.from(await file.arrayBuffer());
    const fileName = `${Date.now()}-${uuid()}.${fileExtension}`;
    await uploadObject(buffer, fileName, fileExtension);

    await prisma.user.update({
      where: {
        id: userId,
      },
      data: {
        [toUpdate]: fileName,
      },
    });

    await prisma.post.create({
      data: {
        userId,
        content: toUpdate === 'profilePhoto' ? '#NewProfilePhoto' : '#NewCoverPhoto',
        visualMedia: {
          create: [
            {
              userId,
              fileName,
              type: 'PHOTO',
            },
          ],
        },
      },
    });

    const uploadedTo = fileNameToUrl(fileName);

    return NextResponse.json({ uploadedTo });
  } catch (error) {
    console.error('Profile/Cover photo upload error:', error);
    const errorDetails =
      error instanceof Error
        ? { message: error.message, stack: error.stack, name: error.name }
        : { error: String(error) };

    return NextResponse.json(
      {
        error: 'Server error.',
        details: errorDetails,
        env: {
          hasStorageZone: !!process.env.BUNNY_STORAGE_ZONE,
          hasApiKey: !!process.env.BUNNY_API_KEY,
          hasCdnBase: !!process.env.BUNNY_CDN_BASE,
        },
      },
      { status: 500 },
    );
  }
}
