export const BUSINESS_PAGE_STATUS = {
  PENDING: 'PENDING',
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED',
  BLOCKED: 'BLOCKED',
} as const;

export type BusinessPageStatus = (typeof BUSINESS_PAGE_STATUS)[keyof typeof BUSINESS_PAGE_STATUS];

export function isBusinessPagePubliclyActive(status: string) {
  return status === BUSINESS_PAGE_STATUS.APPROVED;
}

/** Posts visible in feeds/discover: regular posts or posts on approved business pages only. */
export function approvedBusinessPagePostsWhere() {
  return {
    OR: [
      { businessPageId: null },
      { BusinessPage: { status: BUSINESS_PAGE_STATUS.APPROVED } },
    ],
  } as const;
}

export function businessPagePostingError(status: string) {
  if (status === BUSINESS_PAGE_STATUS.BLOCKED) {
    return 'This page is blocked. Posting is disabled.';
  }
  if (status === BUSINESS_PAGE_STATUS.REJECTED) {
    return 'This page was rejected. Posting is disabled.';
  }
  return 'Page must be approved before posting';
}
