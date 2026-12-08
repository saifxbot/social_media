import { ReportReason } from '@/types/definitions';

/** `videos` namespace keys for each report reason enum value. */
export const REPORT_REASON_LABEL_KEYS = {
  [ReportReason.SPAM]: 'reportSpam',
  [ReportReason.HATE]: 'reportHate',
  [ReportReason.HARASSMENT]: 'reportHarassment',
  [ReportReason.SEXUAL]: 'reportInappropriate',
  [ReportReason.VIOLENCE]: 'reportViolence',
  [ReportReason.SCAM]: 'reportScam',
  [ReportReason.COPYRIGHT]: 'reportCopyright',
  [ReportReason.OTHER]: 'reportOther',
} as const satisfies Record<ReportReason, string>;
