/**
 * Birth dates are calendar dates (no time-of-day). Format with UTC so SSR and
 * client (and different locales) never disagree by a day.
 */
function getBirthDateParts(
  value: Date | string | null | undefined,
): { year: number; month: number; day: number } | null {
  if (value == null || value === '') return null;

  if (typeof value === 'string') {
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
    if (match) {
      return { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) };
    }
  }

  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;

  return {
    year: date.getUTCFullYear(),
    month: date.getUTCMonth() + 1,
    day: date.getUTCDate(),
  };
}

/** e.g. 11.01.1901 */
export function formatBirthDateNumeric(value: Date | string | null | undefined): string {
  const parts = getBirthDateParts(value);
  if (!parts) return '';
  const dd = String(parts.day).padStart(2, '0');
  const mm = String(parts.month).padStart(2, '0');
  return `${dd}.${mm}.${parts.year}`;
}

/** e.g. January 11, 1901 */
export function formatBirthDateLong(value: Date | string | null | undefined): string {
  const parts = getBirthDateParts(value);
  if (!parts) return '';
  const utc = new Date(Date.UTC(parts.year, parts.month - 1, parts.day));
  return utc.toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}
