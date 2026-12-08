import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { getUserId } from '@/lib/auth/getUserId';
import { rejectIfSanctioned } from '@/lib/moderation/enforcement.service';
import { bunnyUploadBuffer } from '@/lib/bunny';
import { v4 as uuid } from 'uuid';
import {
  businessPageCreateFieldsSchema,
  formatZodError,
  namesMatch,
  omitBusinessPageVerificationDocs,
} from '@/lib/validations/businessPage';
import {
  isDocumentFile,
  uploadBusinessPageDocument,
} from '@/lib/businessPage/uploadBusinessPageDocument';

export const dynamic = 'force-dynamic';

/** Simple mock AI moderation: flags content containing prohibited keywords */
function mockAiModerate(text: string): { flagged: boolean; reason?: string } {
  const prohibited = ['alcohol', 'gambling', 'casino', 'porn', 'haram', 'pork', 'riba', 'interest-based'];
  const lower = text.toLowerCase();
  for (const word of prohibited) {
    if (lower.includes(word)) {
      return { flagged: true, reason: `Content contains prohibited term: "${word}"` };
    }
  }
  return { flagged: false };
}

// GET /api/business-pages — list pages owned by the current user
export async function GET(request: NextRequest) {
  try {
    const userId = await getUserId(request);
    if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const pages = await prisma.businessPage.findMany({
      where: { ownerId: userId },
      orderBy: { createdAt: 'desc' },
      include: {
        _count: { select: { posts: true, follows: true } },
      },
    });

    // Verification docs are admin-only — never return them on owner/public APIs.
    return NextResponse.json({
      pages: pages.map((page) => omitBusinessPageVerificationDocs(page)),
    });
  } catch (error) {
    console.error('[GET /api/business-pages]', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// POST /api/business-pages — create a new business page (pending approval)
export async function POST(request: NextRequest) {
  try {
    const userId = await getUserId(request);
    if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const blocked = await rejectIfSanctioned(userId);
    if (blocked) return blocked;

    const formData = await request.formData();
    const parsed = businessPageCreateFieldsSchema.safeParse({
      name: formData.get('name'),
      category: formData.get('category'),
      about: formData.get('about'),
      bio: formData.get('bio'),
      address: formData.get('address'),
      location: formData.get('location'),
      phone: formData.get('phone'),
      website: formData.get('website'),
      openHours: formData.get('openHours'),
      actionButton: formData.get('actionButton'),
      actionDestination: formData.get('actionDestination'),
      nationalIdFullName: formData.get('nationalIdFullName'),
    });

    if (!parsed.success) {
      return NextResponse.json({ error: formatZodError(parsed.error) }, { status: 400 });
    }

    const fields = parsed.data;
    const owner = await prisma.user.findUnique({
      where: { id: userId },
      select: { name: true },
    });

    const logoFile = formData.get('logo') as File | null;
    const coverFile = formData.get('cover') as File | null;
    const businessLicenseFile = formData.get('businessLicense');
    const shareRegisterFile = formData.get('shareRegister');
    const nationalIdFile = formData.get('nationalId');
    const nationalIdProvided = isDocumentFile(nationalIdFile) && nationalIdFile.size > 0;

    if (!owner?.name?.trim()) {
      return NextResponse.json(
        {
          error:
            'Your account profile name is required before submitting an ID. Update your profile name first.',
        },
        { status: 400 },
      );
    }

    if (!fields.nationalIdFullName || !namesMatch(fields.nationalIdFullName, owner.name)) {
      return NextResponse.json(
        {
          error: `Name on ID / passport must match your account name ("${owner.name}").`,
        },
        { status: 400 },
      );
    }

    if (!nationalIdProvided) {
      return NextResponse.json(
        { error: 'National ID / passport document is required' },
        { status: 400 },
      );
    }

    // Moderation Najaf check on business page text fields
    const textToCheck = [fields.name, fields.about, fields.bio].filter(Boolean).join(' ');
    const { moderateContent, getModerationErrorMessage } = await import('@/lib/contentModeration');
    const moderation = await moderateContent(textToCheck);
    if (!moderation.allowed) {
      return NextResponse.json(
        { error: getModerationErrorMessage(moderation) },
        { status: 422 },
      );
    }

    let nationalIdUrl: string | null = null;

    if (isDocumentFile(nationalIdFile) && nationalIdFile.size > 0) {
      const nationalIdUpload = await uploadBusinessPageDocument(
        nationalIdFile,
        'nationalId',
        nationalIdFile.name,
      );
      if ('error' in nationalIdUpload) {
        return NextResponse.json(
          { error: `National ID / passport: ${nationalIdUpload.error}` },
          { status: nationalIdUpload.status },
        );
      }
      nationalIdUrl = nationalIdUpload.url;
    }

    let businessLicenseUrl: string | null = null;
    let shareRegisterUrl: string | null = null;

    if (isDocumentFile(businessLicenseFile) && businessLicenseFile.size > 0) {
      const licenseUpload = await uploadBusinessPageDocument(
        businessLicenseFile,
        'businessLicense',
        businessLicenseFile.name,
      );
      if ('error' in licenseUpload) {
        return NextResponse.json(
          { error: `Business license: ${licenseUpload.error}` },
          { status: licenseUpload.status },
        );
      }
      businessLicenseUrl = licenseUpload.url;
    }

    if (isDocumentFile(shareRegisterFile) && shareRegisterFile.size > 0) {
      const shareUpload = await uploadBusinessPageDocument(
        shareRegisterFile,
        'shareRegister',
        shareRegisterFile.name,
      );
      if ('error' in shareUpload) {
        return NextResponse.json(
          { error: `Share register: ${shareUpload.error}` },
          { status: shareUpload.status },
        );
      }
      shareRegisterUrl = shareUpload.url;
    }

    // Logo/cover remain soft-fail so CDN issues do not block page creation.
    let logoUrl: string | null = null;
    let coverUrl: string | null = null;

    if (logoFile && logoFile.size > 0) {
      try {
        const bytes = await logoFile.arrayBuffer();
        const buffer = Buffer.from(bytes);
        const ext = logoFile.name.split('.').pop() ?? 'jpg';
        const fileName = `business-pages/logo-${Date.now()}-${uuid()}.${ext}`;
        logoUrl = await bunnyUploadBuffer(buffer, fileName);
      } catch (uploadErr) {
        console.warn('[POST /api/business-pages] Logo upload failed (page will be saved without logo):', uploadErr);
      }
    }

    if (coverFile && coverFile.size > 0) {
      try {
        const bytes = await coverFile.arrayBuffer();
        const buffer = Buffer.from(bytes);
        const ext = coverFile.name.split('.').pop() ?? 'jpg';
        const fileName = `business-pages/cover-${Date.now()}-${uuid()}.${ext}`;
        coverUrl = await bunnyUploadBuffer(buffer, fileName);
      } catch (uploadErr) {
        console.warn('[POST /api/business-pages] Cover upload failed (page will be saved without cover):', uploadErr);
      }
    }

    const page = await prisma.businessPage.create({
      data: {
        ownerId: userId,
        name: fields.name,
        category: fields.category,
        about: fields.about ?? null,
        bio: fields.bio ?? null,
        address: fields.address ?? null,
        location: fields.location ?? null,
        phone: fields.phone ?? null,
        website: fields.website ?? null,
        openHours: fields.openHours ?? null,
        actionButton: fields.actionButton || 'Send Message',
        actionDestination: fields.actionDestination ?? null,
        businessLicenseUrl,
        shareRegisterUrl,
        nationalIdUrl,
        nationalIdFullName: fields.nationalIdFullName ?? null,
        logo: logoUrl,
        coverPhoto: coverUrl,
        status: 'PENDING',
        ourValues: [],
      },
    });

    const imageUploadWarning =
      (logoFile && logoFile.size > 0 && !logoUrl) || (coverFile && coverFile.size > 0 && !coverUrl);

    return NextResponse.json(
      {
        page: omitBusinessPageVerificationDocs(page),
        imageUploadWarning: imageUploadWarning || false,
      },
      { status: 201 },
    );
  } catch (error) {
    console.error('[POST /api/business-pages]', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
