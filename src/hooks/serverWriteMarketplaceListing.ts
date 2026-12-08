import { NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma/prisma';
import { selectMarketplaceListing } from '@/lib/prisma/selectMarketplaceListing';
import { toGetMarketplaceListing } from '@/lib/prisma/toGetMarketplaceListing';
import { formDataToObject } from '@/lib/formDataToObject';
import { isValidFileType } from '@/lib/isValidFileType';
import { marketplaceListingWriteSchema } from '@/lib/validations/marketplace';
import { saveMarketplaceListingFiles } from '@/lib/storage/saveMarketplaceListingFiles';
import { deleteLocalFile, isLocalFileName } from '@/lib/storage/localFileStore';
import { bunnyDelete } from '@/lib/bunny';
import { getServerUser } from '@/lib/getServerUser';
import { rejectIfSanctioned } from '@/lib/moderation/enforcement.service';
import { GetMarketplaceListing } from '@/types/definitions';
import { verifyAccessToListing } from '@/app/api/marketplace/[id]/verifyAccessToListing';
import { isValidSubcategory } from '@/features/marketplace/categoryTree';
import { allowedAttributeKeys } from '@/features/marketplace/categoryFields';
import { listingExpiryFrom } from '@/features/marketplace/listingLifecycle';
import { notifyMarketplaceMany } from '@/lib/marketplaceActivity';

type Props =
  | {
      formData: FormData;
      type: 'create';
      listingId?: undefined;
    }
  | {
      formData: FormData;
      type: 'edit';
      listingId: number;
    };

export async function serverWriteMarketplaceListing({ formData, type, listingId }: Props) {
  const [user] = await getServerUser();
  if (!user) return NextResponse.json({}, { status: 401 });
  const blocked = await rejectIfSanctioned(user.id);
  if (blocked) return blocked;
  const userId = user.id;

  if (type === 'edit' && !(await verifyAccessToListing(listingId))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
  }

  try {
    const body = marketplaceListingWriteSchema.parse(formDataToObject(formData));
    const {
      title,
      description,
      price,
      currency,
      category,
      subcategory,
      condition,
      quantity,
      isNegotiable,
      isDraft,
      attributes,
      location,
      latitude,
      longitude,
      files,
    } = body;

    const { moderateContent, getModerationErrorMessage } = await import('@/lib/contentModeration');
    const titleModeration = await moderateContent(title);
    if (!titleModeration.allowed) {
      return NextResponse.json({ error: `Title: ${getModerationErrorMessage(titleModeration)}` }, { status: 422 });
    }

    const descModeration = await moderateContent(description);
    if (!descModeration.allowed) {
      return NextResponse.json({ error: `Description: ${getModerationErrorMessage(descModeration)}` }, { status: 422 });
    }

    if (!isValidSubcategory(category, subcategory)) {
      return NextResponse.json({ error: 'That subcategory does not belong to the chosen category.' }, { status: 422 });
    }

    // Drop anything the category does not define, so a crafted request cannot write
    // arbitrary key/value pairs onto a listing.
    const allowedKeys = allowedAttributeKeys(category);
    const attributeRows = Object.entries(attributes)
      .filter(([key, value]) => allowedKeys.has(key) && String(value).trim() !== '')
      .map(([key, value]) => ({ key, value: String(value).trim().slice(0, 200) }));

    const filesArr = !files ? [] : Array.isArray(files) ? files : [files];

    for (const file of filesArr) {
      if (typeof file === 'string') continue;
      if (!isValidFileType(file.type)) {
        return NextResponse.json({ error: 'Invalid file type.' }, { status: 415 });
      }
    }

    const savedFiles = await saveMarketplaceListingFiles(filesArr);

    if (type === 'create') {
      const res = await prisma.marketplaceListing.create({
        data: {
          title,
          description,
          price,
          currency,
          category,
          subcategory: subcategory || null,
          condition,
          quantity,
          isNegotiable,
          status: isDraft ? 'DRAFT' : 'ACTIVE',
          // Drafts are not browsable, so they do not start the expiry clock.
          expiresAt: isDraft ? null : listingExpiryFrom(),
          location,
          latitude,
          longitude,
          sellerId: userId,
          images: {
            create: savedFiles.map((savedFile, index) => ({
              fileName: savedFile.fileName,
              position: index,
            })),
          },
          attributes: { create: attributeRows },
        },
        select: selectMarketplaceListing(userId),
      });

      return NextResponse.json<GetMarketplaceListing>(await toGetMarketplaceListing(res));
    }

    // type === 'edit'
    const existing = await prisma.marketplaceListing.findUnique({
      where: { id: listingId },
      select: { images: true, price: true, status: true, expiresAt: true },
    });

    if (existing && existing.images.length > 0) {
      const savedFileNames = savedFiles.map(({ fileName }) => fileName);
      const filesToDelete = existing.images.filter(({ fileName }) => !savedFileNames.includes(fileName));

      // A dropped photo must never block the edit itself, and the two stores need
      // different calls — locally-saved files are not on Bunny at all.
      await Promise.allSettled(
        filesToDelete.map(({ fileName }) =>
          isLocalFileName(fileName) ? deleteLocalFile(fileName) : bunnyDelete(fileName),
        ),
      );

      await prisma.marketplaceListing.update({
        where: { id: listingId },
        data: { images: { deleteMany: {} } },
      });
    }

    // Attributes are replaced wholesale — the form always submits the full set for the
    // category, and changing category invalidates the old keys anyway.
    await prisma.marketplaceListingAttribute.deleteMany({ where: { listingId } });

    const res = await prisma.marketplaceListing.update({
      where: { id: listingId },
      data: {
        title,
        description,
        price,
        currency,
        category,
        subcategory: subcategory || null,
        condition,
        quantity,
        isNegotiable,
        // Publishing a draft starts its expiry clock; an already-live listing keeps its own.
        ...(existing?.status === 'DRAFT' &&
          !isDraft && {
            status: 'ACTIVE' as const,
            expiresAt: listingExpiryFrom(),
          }),
        location,
        latitude,
        longitude,
        images: {
          create: savedFiles.map((savedFile, index) => ({
            fileName: savedFile.fileName,
            position: index,
          })),
        },
        attributes: { create: attributeRows },
      },
      select: selectMarketplaceListing(userId),
    });

    // A price cut is the one edit people who saved the listing want to hear about.
    if (existing && price < existing.price && res.status === 'ACTIVE') {
      const savers = await prisma.marketplaceSavedListing.findMany({
        where: { listingId },
        select: { userId: true },
      });

      await notifyMarketplaceMany({
        type: 'MARKETPLACE_PRICE_DROP',
        listingId,
        actorId: userId,
        recipientIds: savers.map((saver) => saver.userId),
      });
    }

    return NextResponse.json<GetMarketplaceListing>(await toGetMarketplaceListing(res));
  } catch (error) {
    if (error instanceof z.ZodError) {
      console.error('[serverWriteMarketplaceListing] Validation error:', error.issues);
      return NextResponse.json(null, {
        status: 422,
        statusText: error.issues[0].message,
      });
    }

    const message = error instanceof Error ? error.message : String(error);
    console.error('[serverWriteMarketplaceListing] Unknown error:', message, error);
    return NextResponse.json({ error: 'Error saving listing.', detail: message }, { status: 500 });
  }
}
