export type PostDateFilter = {
  year: number | null;
  month: number | null;
  day: number | null;
};

export type PostContentTypeFilter = 'all' | 'posts' | 'photos' | 'videos';
export type PostSortFilter = 'recent' | 'oldest' | 'liked' | 'engaged';
export type PostMediaModeFilter = 'all' | 'media' | 'text';

export type BusinessPagePostFilter = PostDateFilter & {
  contentType: PostContentTypeFilter;
  sort: PostSortFilter;
  mediaMode: PostMediaModeFilter;
  keyword: string;
};

export const EMPTY_POST_DATE_FILTER: PostDateFilter = { year: null, month: null, day: null };

export const EMPTY_BUSINESS_PAGE_POST_FILTER: BusinessPagePostFilter = {
  ...EMPTY_POST_DATE_FILTER,
  contentType: 'all',
  sort: 'recent',
  mediaMode: 'all',
  keyword: '',
};

const FILTER_START_YEAR = 2000;

/** Years from 2000 through the current year, newest first. */
export function getPostYears(_posts?: { createdAt: string }[]): number[] {
  const currentYear = new Date().getFullYear();
  const years: number[] = [];
  for (let year = currentYear; year >= FILTER_START_YEAR; year -= 1) {
    years.push(year);
  }
  return years;
}

/** All 12 calendar months (1–12). */
export function getPostMonthsForYear(_posts?: { createdAt: string }[], _year?: number): number[] {
  return [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
}

/** All calendar days for the given year + month (handles leap years). */
export function getPostDaysForYearMonth(
  _posts: { createdAt: string }[] | undefined,
  year: number,
  month: number,
): number[] {
  const daysInMonth = new Date(year, month, 0).getDate();
  return Array.from({ length: daysInMonth }, (_, i) => i + 1);
}

export function filterPostsByDate<T extends { createdAt: string }>(posts: T[], filter: PostDateFilter): T[] {
  if (filter.year === null) return posts;

  return posts.filter((post) => {
    const d = new Date(post.createdAt);
    if (d.getFullYear() !== filter.year) return false;
    if (filter.month !== null && d.getMonth() + 1 !== filter.month) return false;
    if (filter.day !== null && d.getDate() !== filter.day) return false;
    return true;
  });
}

type FilterablePost = {
  createdAt: string;
  content: string | null;
  likesCount: number;
  commentsCount: number;
  visualMedia: { type: string }[];
};

function hasMediaType(post: FilterablePost, type: string): boolean {
  return post.visualMedia.some((media) => media.type === type);
}

function matchesContentType(post: FilterablePost, contentType: PostContentTypeFilter): boolean {
  if (contentType === 'all') return true;
  if (contentType === 'photos') return hasMediaType(post, 'PHOTO');
  if (contentType === 'videos') return hasMediaType(post, 'VIDEO');
  // posts = text/status updates without photo or video media
  return post.visualMedia.length === 0;
}

function matchesMediaMode(post: FilterablePost, mediaMode: PostMediaModeFilter): boolean {
  if (mediaMode === 'all') return true;
  if (mediaMode === 'media') return post.visualMedia.length > 0;
  return post.visualMedia.length === 0;
}

function matchesKeyword(post: FilterablePost, keyword: string): boolean {
  const trimmed = keyword.trim().toLowerCase();
  if (!trimmed) return true;
  const content = (post.content ?? '').toLowerCase();
  if (content.includes(trimmed)) return true;
  // Treat "#tag" and "tag" the same when matching hashtags in content
  const tag = trimmed.startsWith('#') ? trimmed.slice(1) : trimmed;
  if (!tag) return false;
  const hashtagPattern = new RegExp(`(?:^|\\s)#${escapeRegExp(tag)}\\b`, 'i');
  return hashtagPattern.test(post.content ?? '');
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function sortPosts<T extends FilterablePost>(posts: T[], sort: PostSortFilter): T[] {
  const sorted = [...posts];
  sorted.sort((a, b) => {
    switch (sort) {
      case 'oldest':
        return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      case 'liked':
        return b.likesCount - a.likesCount || new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      case 'engaged': {
        const aEngagement = a.likesCount + a.commentsCount;
        const bEngagement = b.likesCount + b.commentsCount;
        return bEngagement - aEngagement || new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      }
      case 'recent':
      default:
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    }
  });
  return sorted;
}

/** Apply date, content type, media mode, keyword, and sort to page posts. */
export function applyBusinessPagePostFilters<T extends FilterablePost>(
  posts: T[],
  filter: BusinessPagePostFilter,
): T[] {
  let result = filterPostsByDate(posts, filter);

  result = result.filter(
    (post) =>
      matchesContentType(post, filter.contentType) &&
      matchesMediaMode(post, filter.mediaMode) &&
      matchesKeyword(post, filter.keyword),
  );

  return sortPosts(result, filter.sort);
}

export function isPostDateFilterActive(filter: PostDateFilter): boolean {
  return filter.year !== null;
}

export function isBusinessPagePostFilterActive(filter: BusinessPagePostFilter): boolean {
  return (
    isPostDateFilterActive(filter) ||
    filter.contentType !== 'all' ||
    filter.sort !== 'recent' ||
    filter.mediaMode !== 'all' ||
    filter.keyword.trim().length > 0
  );
}

export function formatPostDateFilterLabel(filter: PostDateFilter): string | null {
  if (filter.year === null) return null;
  const monthName =
    filter.month !== null
      ? new Date(filter.year, filter.month - 1, 1).toLocaleDateString('en-US', { month: 'long' })
      : null;
  if (monthName && filter.day !== null) {
    return `${monthName} ${filter.day}, ${filter.year}`;
  }
  return monthName ? `${monthName} ${filter.year}` : String(filter.year);
}

const CONTENT_TYPE_LABELS: Record<Exclude<PostContentTypeFilter, 'all'>, string> = {
  posts: 'Posts',
  photos: 'Photos',
  videos: 'Videos',
};

const SORT_LABELS: Record<PostSortFilter, string> = {
  recent: 'Most recent',
  oldest: 'Oldest',
  liked: 'Most liked',
  engaged: 'Most engaged',
};

const MEDIA_MODE_LABELS: Record<Exclude<PostMediaModeFilter, 'all'>, string> = {
  media: 'Media only',
  text: 'Text only',
};

/** Human-readable summary of active filters for the feed header. */
export function formatBusinessPagePostFilterLabel(filter: BusinessPagePostFilter): string | null {
  if (!isBusinessPagePostFilterActive(filter)) return null;

  const parts: string[] = [];
  const dateLabel = formatPostDateFilterLabel(filter);
  if (dateLabel) parts.push(dateLabel);
  if (filter.contentType !== 'all') parts.push(CONTENT_TYPE_LABELS[filter.contentType]);
  if (filter.mediaMode !== 'all') parts.push(MEDIA_MODE_LABELS[filter.mediaMode]);
  if (filter.sort !== 'recent') parts.push(SORT_LABELS[filter.sort]);
  const keyword = filter.keyword.trim();
  if (keyword) parts.push(`“${keyword}”`);

  return parts.join(' · ');
}

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export function monthLabel(month: number): string {
  return MONTH_NAMES[month - 1] ?? String(month);
}
