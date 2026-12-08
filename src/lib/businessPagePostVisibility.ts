export const BUSINESS_PAGE_VISIBILITY_OPTIONS = [
  { value: 'PUBLIC' as const, label: 'Public', description: 'Anyone can see this post on your page' },
  { value: 'PRIVATE' as const, label: 'Private', description: 'Only you can see this post' },
];

export type BusinessPagePostVisibility = (typeof BUSINESS_PAGE_VISIBILITY_OPTIONS)[number]['value'];

export function isValidBusinessPagePostVisibility(value: unknown): value is BusinessPagePostVisibility {
  return value === 'PUBLIC' || value === 'PRIVATE';
}

/** Posts visible to a viewer: public for everyone; private only for the page owner. */
export function businessPagePostsWhereForViewer(userId: string | null, pageOwnerId: string) {
  if (userId === pageOwnerId) {
    return {};
  }
  return { visibility: 'PUBLIC' as const };
}
