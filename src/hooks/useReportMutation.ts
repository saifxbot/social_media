import { useMutation } from '@tanstack/react-query';
import type { ReportReason, ReportTargetType } from '@/types/definitions';

export interface ReportInput {
  targetType: ReportTargetType;
  targetId: string | number;
  reason: ReportReason;
  description?: string;
}

/** Thrown by useReportMutation; `status` lets the UI pick a message (409 = already reported). */
export class ReportError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

/** Reports any content or user to the admin moderation queue via POST /api/reports. */
export function useReportMutation() {
  return useMutation({
    mutationFn: async (input: ReportInput) => {
      const res = await fetch('/api/reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        throw new ReportError(data?.error ?? 'Failed to submit report', res.status);
      }
      return res.json();
    },
  });
}
