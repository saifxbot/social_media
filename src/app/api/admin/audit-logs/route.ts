import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { requireAdminPermission } from '@/lib/admin/middleware-auth';
import { createAuditEntry } from '@/lib/admin/audit';

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const format = searchParams.get('format') || 'json';

  const requiredPermission = format === 'csv' ? 'audit.export' : 'audit.view';
  const { auth, errorResponse } = await requireAdminPermission(req, requiredPermission);
  if (errorResponse) return errorResponse;

  try {
    const adminId = searchParams.get('adminId');
    const targetType = searchParams.get('targetType');
    const targetId = searchParams.get('targetId');
    const action = searchParams.get('action');
    const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10));
    const limit = Math.min(500, Math.max(1, parseInt(searchParams.get('limit') || '20', 10)));
    const skip = (page - 1) * limit;

    const whereClause: any = {};
    if (adminId) whereClause.adminId = adminId;
    if (targetType) whereClause.targetType = targetType;
    if (targetId) whereClause.targetId = targetId;
    if (action) whereClause.action = { contains: action, mode: 'insensitive' };

    const [logs, totalCount] = await Promise.all([
      prisma.auditLog.findMany({
        where: whereClause,
        orderBy: { createdAt: 'desc' },
        skip: format === 'csv' ? 0 : skip,
        take: format === 'csv' ? 500 : limit,
      }),
      prisma.auditLog.count({ where: whereClause }),
    ]);

    // Format as CSV if requested
    if (format === 'csv') {
      const ipAddress = req.headers.get('x-forwarded-for') || req.ip || null;
      const userAgent = req.headers.get('user-agent') || null;

      // Log export event (SRCH-003)
      await createAuditEntry({
        adminId: auth!.admin.id,
        action: 'EXPORT_AUDIT_LOGS_CSV',
        targetType: 'AUDIT_LOG',
        targetId: 'EXPORT',
        reason: 'Exported audit log entries to CSV file',
        note: `Exported ${logs.length} records`,
        ipAddress,
        userAgent,
      });

      const header = 'id,adminId,action,targetType,targetId,reason,outcome,createdAt\n';
      const rows = logs
        .map(
          (l) =>
            `"${l.id}","${l.adminId}","${l.action}","${l.targetType}","${l.targetId}","${(l.reason || '').replace(/"/g, '""')}","${l.outcome}","${l.createdAt.toISOString()}"`
        )
        .join('\n');

      return new NextResponse(header + rows, {
        headers: {
          'Content-Type': 'text/csv',
          'Content-Disposition': `attachment; filename="audit_logs_${Date.now()}.csv"`,
        },
      });
    }

    return NextResponse.json({
      logs,
      pagination: {
        page,
        limit,
        totalCount,
        totalPages: Math.ceil(totalCount / limit),
      },
    });
  } catch (error: any) {
    return NextResponse.json({ error: 'Failed to fetch audit logs', details: error.message }, { status: 500 });
  }
}
