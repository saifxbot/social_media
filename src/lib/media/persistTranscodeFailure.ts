/**
 * Persist a human-readable last error on VideoTranscode rows for admin Media Operations.
 * Creates placeholder FAILED rows when none exist yet (channel upload queues work before
 * the worker writes READY rows).
 */

const MAX_REASON_LEN = 2000;

export function truncateFailureReason(err: unknown, max = MAX_REASON_LEN): string {
  const msg = err instanceof Error ? err.message : String(err ?? 'Unknown error');
  const trimmed = msg.trim() || 'Unknown error';
  return trimmed.length > max ? `${trimmed.slice(0, max - 1)}…` : trimmed;
}

type TranscodeDb = {
  videoTranscode: {
    updateMany: (args: {
      where: { videoId: number; status?: { in: ('PENDING' | 'PROCESSING')[] } };
      data: { status: 'FAILED'; failureReason: string };
    }) => Promise<{ count: number }>;
    createMany: (args: {
      data: Array<{
        videoId: number;
        quality: 'P720' | 'P480';
        filePath: string;
        status: 'FAILED';
        failureReason: string;
      }>;
      skipDuplicates?: boolean;
    }) => Promise<unknown>;
  };
};

export async function markVideoTranscodesFailed(
  db: TranscodeDb,
  videoId: number,
  reason: string,
): Promise<void> {
  const failureReason = truncateFailureReason(reason);
  const updated = await db.videoTranscode.updateMany({
    where: {
      videoId,
      status: { in: ['PENDING', 'PROCESSING'] },
    },
    data: { status: 'FAILED', failureReason },
  });

  if (updated.count > 0) return;

  // No in-flight rows yet (common when the queue job fails before READY createMany).
  await db.videoTranscode.createMany({
    data: [
      {
        videoId,
        quality: 'P720',
        filePath: `pending/${videoId}_720p.mp4`,
        status: 'FAILED',
        failureReason,
      },
      {
        videoId,
        quality: 'P480',
        filePath: `pending/${videoId}_480p.mp4`,
        status: 'FAILED',
        failureReason,
      },
    ],
    skipDuplicates: true,
  });
}
