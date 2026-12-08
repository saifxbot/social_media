import prisma from '@/lib/prisma/prisma';
import { ModerationReason, ModerationStatus, ReportStatus, ReportTargetType } from '@prisma/client';

/**
 * If Safety Settings enable auto-hide and this target has enough open reports,
 * soft-hide content. Best-effort; never throws to the report caller.
 */
export async function maybeAutoHideReportedTarget(targetType: ReportTargetType, targetId: string) {
  try {
    const [flag, thresholdRow] = await Promise.all([
      prisma.platformSetting.findUnique({ where: { key: 'AUTO_HIDE_ON_REPORTS' } }),
      prisma.platformSetting.findUnique({ where: { key: 'AUTO_HIDE_REPORTS_THRESHOLD' } }),
    ]);
    if (flag?.value === 'false') return;

    const threshold = Math.max(1, Number(thresholdRow?.value ?? 10) || 10);
    const openCount = await prisma.report.count({
      where: {
        targetType,
        targetId,
        status: { in: [ReportStatus.PENDING, ReportStatus.UNDER_REVIEW] },
      },
    });
    if (openCount < threshold) return;

    const id = Number(targetId);
    if (!Number.isSafeInteger(id) || id <= 0) return;

    const data = {
      moderationStatus: ModerationStatus.HIDDEN,
      moderatedAt: new Date(),
      moderationReason: ModerationReason.POLICY_VIOLATION,
    };

    if (targetType === ReportTargetType.POST) {
      await prisma.post.update({ where: { id }, data });
    } else if (targetType === ReportTargetType.VIDEO) {
      await prisma.video.update({ where: { id }, data });
    } else if (targetType === ReportTargetType.COMMENT) {
      await prisma.comment.update({ where: { id }, data });
    } else if (targetType === ReportTargetType.VIDEO_COMMENT) {
      await prisma.videoComment.update({ where: { id }, data });
    } else if (targetType === ReportTargetType.CHANNEL) {
      await prisma.channel.update({
        where: { id },
        data: { moderationStatus: ModerationStatus.HIDDEN, moderatedBy: null },
      });
    }
  } catch (err) {
    console.error('[maybeAutoHideReportedTarget]', err);
  }
}
