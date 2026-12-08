import { DEFAULT_MARKETPLACE_CURRENCY, isSupportedCurrency } from '@/lib/formatPrice';

/** ISO country / common name → currency. */
const COUNTRY_TO_CURRENCY: Record<string, string> = {
  PK: 'PKR',
  PAKISTAN: 'PKR',
  US: 'USD',
  USA: 'USD',
  'UNITED STATES': 'USD',
  'UNITED STATES OF AMERICA': 'USD',
  AE: 'AED',
  UAE: 'AED',
  'UNITED ARAB EMIRATES': 'AED',
  SA: 'SAR',
  'SAUDI ARABIA': 'SAR',
  GB: 'GBP',
  UK: 'GBP',
  'UNITED KINGDOM': 'GBP',
  IN: 'INR',
  INDIA: 'INR',
  BD: 'BDT',
  BANGLADESH: 'BDT',
  CA: 'CAD',
  CANADA: 'CAD',
  AU: 'AUD',
  AUSTRALIA: 'AUD',
  NZ: 'NZD',
  'NEW ZEALAND': 'NZD',
  JP: 'JPY',
  JAPAN: 'JPY',
  CN: 'CNY',
  CHINA: 'CNY',
  KR: 'KRW',
  'SOUTH KOREA': 'KRW',
  SG: 'SGD',
  SINGAPORE: 'SGD',
  MY: 'MYR',
  MALAYSIA: 'MYR',
  ID: 'IDR',
  INDONESIA: 'IDR',
  TH: 'THB',
  THAILAND: 'THB',
  PH: 'PHP',
  PHILIPPINES: 'PHP',
  VN: 'VND',
  VIETNAM: 'VND',
  TR: 'TRY',
  TURKEY: 'TRY',
  EG: 'EGP',
  EGYPT: 'EGP',
  NG: 'NGN',
  NIGERIA: 'NGN',
  ZA: 'ZAR',
  'SOUTH AFRICA': 'ZAR',
  QA: 'QAR',
  QATAR: 'QAR',
  KW: 'KWD',
  KUWAIT: 'KWD',
  BH: 'BHD',
  BAHRAIN: 'BHD',
  OM: 'OMR',
  OMAN: 'OMR',
  JO: 'JOD',
  JORDAN: 'JOD',
  LB: 'LBP',
  LEBANON: 'LBP',
  MA: 'MAD',
  MOROCCO: 'MAD',
  BR: 'BRL',
  BRAZIL: 'BRL',
  MX: 'MXN',
  MEXICO: 'MXN',
  CH: 'CHF',
  SWITZERLAND: 'CHF',
  SE: 'SEK',
  SWEDEN: 'SEK',
  NO: 'NOK',
  NORWAY: 'NOK',
  DK: 'DKK',
  DENMARK: 'DKK',
  PL: 'PLN',
  POLAND: 'PLN',
  // Eurozone
  DE: 'EUR',
  FR: 'EUR',
  IT: 'EUR',
  ES: 'EUR',
  NL: 'EUR',
  BE: 'EUR',
  AT: 'EUR',
  IE: 'EUR',
  PT: 'EUR',
  FI: 'EUR',
  GR: 'EUR',
  GERMANY: 'EUR',
  FRANCE: 'EUR',
  ITALY: 'EUR',
  SPAIN: 'EUR',
  NETHERLANDS: 'EUR',
};

/**
 * IANA time zones → currency for locations we support.
 * Covers the common cases without asking for geolocation permission.
 */
const TIMEZONE_TO_CURRENCY: Record<string, string> = {
  'Asia/Karachi': 'PKR',
  'Asia/Dubai': 'AED',
  'Asia/Muscat': 'OMR',
  'Asia/Riyadh': 'SAR',
  'Asia/Kuwait': 'KWD',
  'Asia/Bahrain': 'BHD',
  'Asia/Qatar': 'QAR',
  'Asia/Kolkata': 'INR',
  'Asia/Calcutta': 'INR',
  'Asia/Dhaka': 'BDT',
  'Asia/Tokyo': 'JPY',
  'Asia/Shanghai': 'CNY',
  'Asia/Hong_Kong': 'HKD',
  'Asia/Singapore': 'SGD',
  'Asia/Kuala_Lumpur': 'MYR',
  'Asia/Jakarta': 'IDR',
  'Asia/Bangkok': 'THB',
  'Asia/Manila': 'PHP',
  'Asia/Ho_Chi_Minh': 'VND',
  'Asia/Seoul': 'KRW',
  'Asia/Istanbul': 'TRY',
  'Asia/Amman': 'JOD',
  'Asia/Beirut': 'LBP',
  'Africa/Cairo': 'EGP',
  'Africa/Lagos': 'NGN',
  'Africa/Johannesburg': 'ZAR',
  'Africa/Casablanca': 'MAD',
  'Europe/London': 'GBP',
  'Europe/Dublin': 'EUR',
  'Europe/Paris': 'EUR',
  'Europe/Berlin': 'EUR',
  'Europe/Amsterdam': 'EUR',
  'Europe/Rome': 'EUR',
  'Europe/Madrid': 'EUR',
  'Europe/Brussels': 'EUR',
  'Europe/Vienna': 'EUR',
  'Europe/Lisbon': 'EUR',
  'Europe/Athens': 'EUR',
  'Europe/Helsinki': 'EUR',
  'Europe/Stockholm': 'SEK',
  'Europe/Oslo': 'NOK',
  'Europe/Copenhagen': 'DKK',
  'Europe/Warsaw': 'PLN',
  'Europe/Zurich': 'CHF',
  'America/New_York': 'USD',
  'America/Chicago': 'USD',
  'America/Denver': 'USD',
  'America/Los_Angeles': 'USD',
  'America/Phoenix': 'USD',
  'America/Anchorage': 'USD',
  'Pacific/Honolulu': 'USD',
  'America/Toronto': 'CAD',
  'America/Vancouver': 'CAD',
  'America/Sao_Paulo': 'BRL',
  'America/Mexico_City': 'MXN',
  'Australia/Sydney': 'AUD',
  'Australia/Melbourne': 'AUD',
  'Pacific/Auckland': 'NZD',
};

const LOCALE_REGION_TO_CURRENCY: Record<string, string> = {
  PK: 'PKR',
  US: 'USD',
  AE: 'AED',
  SA: 'SAR',
  GB: 'GBP',
  IN: 'INR',
  BD: 'BDT',
  CA: 'CAD',
  AU: 'AUD',
  NZ: 'NZD',
  JP: 'JPY',
  CN: 'CNY',
  KR: 'KRW',
  SG: 'SGD',
  MY: 'MYR',
  ID: 'IDR',
  TH: 'THB',
  PH: 'PHP',
  VN: 'VND',
  TR: 'TRY',
  EG: 'EGP',
  NG: 'NGN',
  ZA: 'ZAR',
  QA: 'QAR',
  KW: 'KWD',
  BH: 'BHD',
  OM: 'OMR',
  JO: 'JOD',
  LB: 'LBP',
  MA: 'MAD',
  BR: 'BRL',
  MX: 'MXN',
  CH: 'CHF',
  SE: 'SEK',
  NO: 'NOK',
  DK: 'DKK',
  PL: 'PLN',
  DE: 'EUR',
  FR: 'EUR',
  IT: 'EUR',
  ES: 'EUR',
  NL: 'EUR',
  BE: 'EUR',
  AT: 'EUR',
  IE: 'EUR',
  PT: 'EUR',
  FI: 'EUR',
  GR: 'EUR',
};

function pickSupported(code: string | null | undefined): string | null {
  if (!code) return null;
  const upper = code.toUpperCase();
  return isSupportedCurrency(upper) ? upper : null;
}

/** Infer currency from a free-text profile address (city, country, …). */
export function currencyFromAddress(address: string | null | undefined): string | null {
  if (!address?.trim()) return null;
  const upper = address.toUpperCase();

  for (const [key, currency] of Object.entries(COUNTRY_TO_CURRENCY)) {
    if (key.length <= 3) continue; // skip ISO codes — too short for contains
    if (upper.includes(key)) return pickSupported(currency);
  }

  // Trailing ", PK" / ", US" style
  const tail = upper.match(/[,\s]([A-Z]{2})\s*$/);
  if (tail?.[1] && COUNTRY_TO_CURRENCY[tail[1]]) {
    return pickSupported(COUNTRY_TO_CURRENCY[tail[1]]);
  }

  return null;
}

export function currencyFromTimezone(timeZone?: string | null): string | null {
  const tz =
    timeZone ||
    (typeof Intl !== 'undefined'
      ? Intl.DateTimeFormat().resolvedOptions().timeZone
      : null);
  if (!tz) return null;
  if (TIMEZONE_TO_CURRENCY[tz]) return pickSupported(TIMEZONE_TO_CURRENCY[tz]);

  // Soft region fallbacks
  if (tz.startsWith('America/')) {
    if (tz.includes('Toronto') || tz.includes('Vancouver') || tz.includes('Montreal')) return 'CAD';
    if (tz.includes('Sao_Paulo') || tz.includes('Argentina') || tz.includes('Mexico')) {
      return TIMEZONE_TO_CURRENCY[tz] || (tz.includes('Mexico') ? 'MXN' : tz.includes('Sao_Paulo') ? 'BRL' : 'USD');
    }
    return 'USD';
  }
  if (tz.startsWith('Australia/')) return 'AUD';
  if (tz.startsWith('Pacific/Auckland')) return 'NZD';
  if (tz.startsWith('Europe/') && tz !== 'Europe/London') {
    if (tz.includes('Stockholm')) return 'SEK';
    if (tz.includes('Oslo')) return 'NOK';
    if (tz.includes('Copenhagen')) return 'DKK';
    if (tz.includes('Warsaw')) return 'PLN';
    if (tz.includes('Zurich')) return 'CHF';
    return 'EUR';
  }
  if (tz.startsWith('Asia/')) {
    if (tz.includes('Karachi')) return 'PKR';
    if (tz.includes('Dubai')) return 'AED';
    if (tz.includes('Muscat')) return 'OMR';
    if (tz.includes('Riyadh')) return 'SAR';
    if (tz.includes('Kuwait')) return 'KWD';
    if (tz.includes('Bahrain')) return 'BHD';
    if (tz.includes('Qatar')) return 'QAR';
    if (tz.includes('Kolkata') || tz.includes('Calcutta')) return 'INR';
    if (tz.includes('Dhaka')) return 'BDT';
    if (tz.includes('Tokyo')) return 'JPY';
    if (tz.includes('Shanghai') || tz.includes('Beijing')) return 'CNY';
    if (tz.includes('Singapore')) return 'SGD';
    if (tz.includes('Kuala_Lumpur')) return 'MYR';
    if (tz.includes('Jakarta')) return 'IDR';
    if (tz.includes('Bangkok')) return 'THB';
    if (tz.includes('Manila')) return 'PHP';
    if (tz.includes('Seoul')) return 'KRW';
    if (tz.includes('Istanbul')) return 'TRY';
  }
  return null;
}

export function currencyFromLocale(locale?: string | null): string | null {
  const loc =
    locale ||
    (typeof navigator !== 'undefined'
      ? navigator.language || (navigator.languages && navigator.languages[0])
      : null);
  if (!loc) return null;

  // en-PK → PK, ur-PK → PK
  const region = loc.split('-')[1]?.toUpperCase();
  if (region && LOCALE_REGION_TO_CURRENCY[region]) {
    return pickSupported(LOCALE_REGION_TO_CURRENCY[region]);
  }
  return null;
}

/**
 * Best-effort viewer currency for new campaigns.
 * Priority: profile address → timezone → browser locale → platform default.
 */
export function detectViewerCurrency(options?: {
  address?: string | null;
  timeZone?: string | null;
  locale?: string | null;
}): string {
  return (
    currencyFromAddress(options?.address) ||
    currencyFromTimezone(options?.timeZone) ||
    currencyFromLocale(options?.locale) ||
    DEFAULT_MARKETPLACE_CURRENCY
  );
}
