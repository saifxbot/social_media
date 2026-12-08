/* ============================================
 * FILENAME VALIDATION
 * ============================================ */
const INVALID_FILENAME_CHARS = /[<>:"/\\|?*\x00-\x1F]/g;
const MAX_FILENAME_LENGTH = 255;

export function validateFilename(filename: string): { isValid: boolean; error?: string } {
  if (!filename || filename.trim().length === 0) {
    return { isValid: false, error: 'Filename cannot be empty' };
  }

  if (filename.length > MAX_FILENAME_LENGTH) {
    return { isValid: false, error: `Filename too long (max ${MAX_FILENAME_LENGTH} characters)` };
  }

  if (INVALID_FILENAME_CHARS.test(filename)) {
    return { isValid: false, error: 'Contains invalid characters: < > : " / \\ | ? *' };
  }

  if (filename.startsWith('.')) {
    return { isValid: false, error: 'Filename cannot start with a dot' };
  }

  if (filename.endsWith('.')) {
    return { isValid: false, error: 'Filename cannot end with a dot' };
  }

  if (/^\s|\s$/.test(filename)) {
    return { isValid: false, error: 'Filename cannot start or end with spaces' };
  }

  // Windows reserved names
  const reservedNames = [
    'CON',
    'PRN',
    'AUX',
    'NUL',
    'COM1',
    'COM2',
    'COM3',
    'COM4',
    'COM5',
    'COM6',
    'COM7',
    'COM8',
    'COM9',
    'LPT1',
    'LPT2',
    'LPT3',
    'LPT4',
    'LPT5',
    'LPT6',
    'LPT7',
    'LPT8',
    'LPT9',
  ];
  const nameWithoutExt = filename.split('.')[0].toUpperCase();
  if (reservedNames.includes(nameWithoutExt)) {
    return { isValid: false, error: 'Reserved system filename' };
  }

  return { isValid: true };
}

export function sanitizeFilename(filename: string): string {
  // Remove invalid characters
  let sanitized = filename.replace(INVALID_FILENAME_CHARS, '_');

  // Remove leading/trailing dots and spaces
  sanitized = sanitized.replace(/^[.\s]+|[.\s]+$/g, '');

  // Collapse multiple underscores
  sanitized = sanitized.replace(/_+/g, '_');

  // Truncate if too long (preserve extension)
  if (sanitized.length > MAX_FILENAME_LENGTH) {
    const parts = sanitized.split('.');
    if (parts.length > 1) {
      const ext = parts.pop()!;
      const base = parts.join('.');
      const maxBase = MAX_FILENAME_LENGTH - ext.length - 1;
      sanitized = base.substring(0, maxBase) + '.' + ext;
    } else {
      sanitized = sanitized.substring(0, MAX_FILENAME_LENGTH);
    }
  }

  return sanitized;
}
