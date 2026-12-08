export const locales = [
  'en',
  'ur',
  'ar',
  'es',
  'fr',
  'hi',
  'zh',
  'id',
  'pt',
  'af',
  'fa',
  'bn',
  'tr',
  'ru',
] as const;

export type Locale = (typeof locales)[number];

export const defaultLocale: Locale = 'en';

export const LOCALE_COOKIE = 'NEXT_LOCALE';

/** Locales that use right-to-left layout (Arabic script systems). */
export const rtlLocales = ['ar', 'ur', 'fa'] as const;

export type LocaleMeta = {
  label: string;
  /** Native endonym, e.g. العربية */
  nativeLabel: string;
  direction: 'ltr' | 'rtl';
  /** Writing system note from localization strategy */
  script: string;
};

/**
 * Matches the social media localization strategy (Core Priority Languages):
 * - Arabic — MENA / North Africa / Global Liturgical, RTL, Arabic script
 * - Urdu — Pakistan / India / GCC expats, RTL, Nastaliq / Perso-Arabic
 * - Chinese (Simplified) — China (Hui & Uyghur Muslim populations), LTR, Simplified Chinese script
 * - Indonesian / Malay — Indonesia / Malaysia / Brunei / Singapore, LTR, Latin script (Rumi)
 * - Portuguese — Brazil / Mozambique / Angola / Portugal, LTR, Latin script (European Portuguese)
 * - Afrikaans — South Africa / Namibia (Cape Malay Muslim community), LTR, Latin script
 * - Turkish — Turkey / Northern Cyprus / Balkans / Diaspora, LTR, Latin script
 * - Russian — Central Asia / Russian Federation / Caucasus, LTR, Cyrillic script
 */
export const localeMeta: Record<Locale, LocaleMeta> = {
  en: { label: 'English', nativeLabel: 'English', direction: 'ltr', script: 'Latin' },
  ur: { label: 'Urdu', nativeLabel: 'اردو', direction: 'rtl', script: 'Nastaliq / Perso-Arabic' },
  ar: { label: 'Arabic', nativeLabel: 'العربية', direction: 'rtl', script: 'Arabic' },
  es: { label: 'Spanish', nativeLabel: 'Español', direction: 'ltr', script: 'Latin' },
  fr: { label: 'French', nativeLabel: 'Français', direction: 'ltr', script: 'Latin' },
  hi: { label: 'Hindi', nativeLabel: 'हिन्दी', direction: 'ltr', script: 'Devanagari' },
  zh: { label: 'Chinese (Simplified)', nativeLabel: '简体中文', direction: 'ltr', script: 'Simplified Chinese' },
  id: { label: 'Indonesian', nativeLabel: 'Bahasa Indonesia', direction: 'ltr', script: 'Latin' },
  pt: { label: 'Portuguese', nativeLabel: 'Português', direction: 'ltr', script: 'Latin' },
  af: { label: 'Afrikaans', nativeLabel: 'Afrikaans', direction: 'ltr', script: 'Latin' },
  fa: { label: 'Persian', nativeLabel: 'فارسی', direction: 'rtl', script: 'Perso-Arabic' },
  bn: { label: 'Bengali', nativeLabel: 'বাংলা', direction: 'ltr', script: 'Bengali' },
  tr: { label: 'Turkish', nativeLabel: 'Türkçe', direction: 'ltr', script: 'Latin' },
  ru: { label: 'Russian', nativeLabel: 'Русский', direction: 'ltr', script: 'Cyrillic' },
};

export function isLocale(value: string | undefined | null): value is Locale {
  return !!value && (locales as readonly string[]).includes(value);
}

export function isRtlLocale(locale: string | undefined | null): boolean {
  return !!locale && (rtlLocales as readonly string[]).includes(locale);
}

export function getLocaleDirection(locale: string | undefined | null): 'ltr' | 'rtl' {
  if (isLocale(locale)) return localeMeta[locale].direction;
  return 'ltr';
}
