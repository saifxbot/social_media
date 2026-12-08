import { NextRequest } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { requireAuth, createErrorResponse, createSuccessResponse } from '@/lib/middleware';
import { fileNameToUrl } from '@/lib/storage/fileNameToUrl';

export const dynamic = 'force-dynamic';

const VALID_STATUSES = ['PENDING', 'APPROVED', 'REJECTED', 'BLOCKED'] as const;
type AdminPageStatus = (typeof VALID_STATUSES)[number];

function serializeAdminPage(page: {
  id: string;
  name: string;
  category: string;
  about: string | null;
  bio: string | null;
  logo: string | null;
  coverPhoto: string | null;
  address: string | null;
  location: string | null;
  phone: string | null;
  website: string | null;
  openHours: string | null;
  halalCertified: boolean;
  halalCertificateNo: string | null;
  ourValues: string[];
  status: string;
  rejectionReason: string | null;
  followersCount: number;
  viewsCount: number;
  createdAt: Date;
  updatedAt: Date;
  owner: {
    id: string;
    name: string | null;
    email: string | null;
    username: string | null;
    profilePhoto: string | null;
  };
}) {
  return {
    ...page,
    logo: fileNameToUrl(page.logo),
    coverPhoto: fileNameToUrl(page.coverPhoto),
    createdAt: page.createdAt.toISOString(),
    updatedAt: page.updatedAt.toISOString(),
    owner: {
      ...page.owner,
      profilePhoto: fileNameToUrl(page.owner.profilePhoto),
    },
  };
}

// GET /api/admin/business-pages?status=PENDING|APPROVED|BLOCKED|REJECTED
export async function GET(request: NextRequest) {
  const authResult = await requireAuth(request, 'content.view');

  if (!authResult.success) {
    return createErrorResponse(
      authResult.error!.code,
      authResult.error!.message,
      authResult.error!.code === 'PERMISSION_DENIED' ? 403 : 401,
      authResult.context?.requestId,
    );
  }

  try {
    const statusParam = request.nextUrl.searchParams.get('status')?.toUpperCase();
    const statusFilter =
      statusParam && VALID_STATUSES.includes(statusParam as AdminPageStatus)
        ? (statusParam as AdminPageStatus)
        : undefined;

    const include = {
      owner: {
        select: { id: true, name: true, email: true, username: true, profilePhoto: true },
      },
    } as const;

    const [pages, pending, approved, blocked, rejected] = await Promise.all([
      prisma.businessPage.findMany({
        where: statusFilter ? { status: statusFilter } : undefined,
        orderBy: { updatedAt: 'desc' },
        include,
      }),
      prisma.businessPage.count({ where: { status: 'PENDING' } }),
      prisma.businessPage.count({ where: { status: 'APPROVED' } }),
      prisma.businessPage.count({ where: { status: 'BLOCKED' } }),
      prisma.businessPage.count({ where: { status: 'REJECTED' } }),
    ]);

    return createSuccessResponse({
      pages: pages.map(serializeAdminPage),
      counts: { pending, approved, blocked, rejected },
    });
  } catch (error) {
    console.error('[GET /api/admin/business-pages]', error);
    return createErrorResponse('INTERNAL_ERROR', 'Failed to fetch pages', 500, authResult.context?.requestId);
  }
}
