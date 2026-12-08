/**
 * Currency formatting shared by marketplace + ads surfaces.
 */

/** Prefer short symbols for the currencies we show most often. */
const CURRENCY_SYMBOLS: Record<string, string> = {
  PKR: 'Rs',
  USD: '$',
  EUR: '€',
  GBP: '£',
  INR: '₹',
  AED: 'AED',
  SAR: 'SAR',
  JPY: '¥',
  CNY: '¥',
  KRW: '₩',
  TRY: '₺',
  RUB: '₽',
  BRL: 'R$',
  MXN: 'MX$',
  CAD: 'CA$',
  AUD: 'A$',
  NZD: 'NZ$',
  CHF: 'CHF',
  SEK: 'kr',
  NOK: 'kr',
  DKK: 'kr',
  PLN: 'zł',
  THB: '฿',
  IDR: 'Rp',
  MYR: 'RM',
  SGD: 'S$',
  HKD: 'HK$',
  TWD: 'NT$',
  PHP: '₱',
  VND: '₫',
  EGP: 'E£',
  NGN: '₦',
  ZAR: 'R',
  QAR: 'QR',
  KWD: 'KD',
  BHD: 'BD',
  OMR: 'OMR',
  JOD: 'JD',
  LBP: 'L£',
  MAD: 'MAD',
  BDT: '৳',
  LKR: 'Rs',
  NPR: 'Rs',
  AFN: '؋',
};

/**
 * Active ISO 4217 currencies (code + English name).
 * Used by Ads Manager so advertisers can bill in any standard currency.
 */
export const ALL_CURRENCY_OPTIONS = [
  { value: 'AED', label: 'AED — UAE Dirham' },
  { value: 'AFN', label: 'AFN — Afghan Afghani' },
  { value: 'ALL', label: 'ALL — Albanian Lek' },
  { value: 'AMD', label: 'AMD — Armenian Dram' },
  { value: 'ANG', label: 'ANG — Netherlands Antillean Guilder' },
  { value: 'AOA', label: 'AOA — Angolan Kwanza' },
  { value: 'ARS', label: 'ARS — Argentine Peso' },
  { value: 'AUD', label: 'AUD — Australian Dollar' },
  { value: 'AWG', label: 'AWG — Aruban Florin' },
  { value: 'AZN', label: 'AZN — Azerbaijani Manat' },
  { value: 'BAM', label: 'BAM — Bosnia-Herzegovina Convertible Mark' },
  { value: 'BBD', label: 'BBD — Barbadian Dollar' },
  { value: 'BDT', label: 'BDT — Bangladeshi Taka' },
  { value: 'BGN', label: 'BGN — Bulgarian Lev' },
  { value: 'BHD', label: 'BHD — Bahraini Dinar' },
  { value: 'BIF', label: 'BIF — Burundian Franc' },
  { value: 'BMD', label: 'BMD — Bermudan Dollar' },
  { value: 'BND', label: 'BND — Brunei Dollar' },
  { value: 'BOB', label: 'BOB — Bolivian Boliviano' },
  { value: 'BRL', label: 'BRL — Brazilian Real' },
  { value: 'BSD', label: 'BSD — Bahamian Dollar' },
  { value: 'BTN', label: 'BTN — Bhutanese Ngultrum' },
  { value: 'BWP', label: 'BWP — Botswanan Pula' },
  { value: 'BYN', label: 'BYN — Belarusian Ruble' },
  { value: 'BZD', label: 'BZD — Belize Dollar' },
  { value: 'CAD', label: 'CAD — Canadian Dollar' },
  { value: 'CDF', label: 'CDF — Congolese Franc' },
  { value: 'CHF', label: 'CHF — Swiss Franc' },
  { value: 'CLP', label: 'CLP — Chilean Peso' },
  { value: 'CNY', label: 'CNY — Chinese Yuan' },
  { value: 'COP', label: 'COP — Colombian Peso' },
  { value: 'CRC', label: 'CRC — Costa Rican Colón' },
  { value: 'CUP', label: 'CUP — Cuban Peso' },
  { value: 'CVE', label: 'CVE — Cape Verdean Escudo' },
  { value: 'CZK', label: 'CZK — Czech Koruna' },
  { value: 'DJF', label: 'DJF — Djiboutian Franc' },
  { value: 'DKK', label: 'DKK — Danish Krone' },
  { value: 'DOP', label: 'DOP — Dominican Peso' },
  { value: 'DZD', label: 'DZD — Algerian Dinar' },
  { value: 'EGP', label: 'EGP — Egyptian Pound' },
  { value: 'ERN', label: 'ERN — Eritrean Nakfa' },
  { value: 'ETB', label: 'ETB — Ethiopian Birr' },
  { value: 'EUR', label: 'EUR — Euro' },
  { value: 'FJD', label: 'FJD — Fijian Dollar' },
  { value: 'FKP', label: 'FKP — Falkland Islands Pound' },
  { value: 'GBP', label: 'GBP — British Pound' },
  { value: 'GEL', label: 'GEL — Georgian Lari' },
  { value: 'GHS', label: 'GHS — Ghanaian Cedi' },
  { value: 'GIP', label: 'GIP — Gibraltar Pound' },
  { value: 'GMD', label: 'GMD — Gambian Dalasi' },
  { value: 'GNF', label: 'GNF — Guinean Franc' },
  { value: 'GTQ', label: 'GTQ — Guatemalan Quetzal' },
  { value: 'GYD', label: 'GYD — Guyanaese Dollar' },
  { value: 'HKD', label: 'HKD — Hong Kong Dollar' },
  { value: 'HNL', label: 'HNL — Honduran Lempira' },
  { value: 'HTG', label: 'HTG — Haitian Gourde' },
  { value: 'HUF', label: 'HUF — Hungarian Forint' },
  { value: 'IDR', label: 'IDR — Indonesian Rupiah' },
  { value: 'ILS', label: 'ILS — Israeli New Shekel' },
  { value: 'INR', label: 'INR — Indian Rupee' },
  { value: 'IQD', label: 'IQD — Iraqi Dinar' },
  { value: 'IRR', label: 'IRR — Iranian Rial' },
  { value: 'ISK', label: 'ISK — Icelandic Króna' },
  { value: 'JMD', label: 'JMD — Jamaican Dollar' },
  { value: 'JOD', label: 'JOD — Jordanian Dinar' },
  { value: 'JPY', label: 'JPY — Japanese Yen' },
  { value: 'KES', label: 'KES — Kenyan Shilling' },
  { value: 'KGS', label: 'KGS — Kyrgystani Som' },
  { value: 'KHR', label: 'KHR — Cambodian Riel' },
  { value: 'KMF', label: 'KMF — Comorian Franc' },
  { value: 'KPW', label: 'KPW — North Korean Won' },
  { value: 'KRW', label: 'KRW — South Korean Won' },
  { value: 'KWD', label: 'KWD — Kuwaiti Dinar' },
  { value: 'KYD', label: 'KYD — Cayman Islands Dollar' },
  { value: 'KZT', label: 'KZT — Kazakhstani Tenge' },
  { value: 'LAK', label: 'LAK — Laotian Kip' },
  { value: 'LBP', label: 'LBP — Lebanese Pound' },
  { value: 'LKR', label: 'LKR — Sri Lankan Rupee' },
  { value: 'LRD', label: 'LRD — Liberian Dollar' },
  { value: 'LSL', label: 'LSL — Lesotho Loti' },
  { value: 'LYD', label: 'LYD — Libyan Dinar' },
  { value: 'MAD', label: 'MAD — Moroccan Dirham' },
  { value: 'MDL', label: 'MDL — Moldovan Leu' },
  { value: 'MGA', label: 'MGA — Malagasy Ariary' },
  { value: 'MKD', label: 'MKD — Macedonian Denar' },
  { value: 'MMK', label: 'MMK — Myanmar Kyat' },
  { value: 'MNT', label: 'MNT — Mongolian Tugrik' },
  { value: 'MOP', label: 'MOP — Macanese Pataca' },
  { value: 'MRU', label: 'MRU — Mauritanian Ouguiya' },
  { value: 'MUR', label: 'MUR — Mauritian Rupee' },
  { value: 'MVR', label: 'MVR — Maldivian Rufiyaa' },
  { value: 'MWK', label: 'MWK — Malawian Kwacha' },
  { value: 'MXN', label: 'MXN — Mexican Peso' },
  { value: 'MYR', label: 'MYR — Malaysian Ringgit' },
  { value: 'MZN', label: 'MZN — Mozambican Metical' },
  { value: 'NAD', label: 'NAD — Namibian Dollar' },
  { value: 'NGN', label: 'NGN — Nigerian Naira' },
  { value: 'NIO', label: 'NIO — Nicaraguan Córdoba' },
  { value: 'NOK', label: 'NOK — Norwegian Krone' },
  { value: 'NPR', label: 'NPR — Nepalese Rupee' },
  { value: 'NZD', label: 'NZD — New Zealand Dollar' },
  { value: 'OMR', label: 'OMR — Omani Rial' },
  { value: 'PAB', label: 'PAB — Panamanian Balboa' },
  { value: 'PEN', label: 'PEN — Peruvian Sol' },
  { value: 'PGK', label: 'PGK — Papua New Guinean Kina' },
  { value: 'PHP', label: 'PHP — Philippine Peso' },
  { value: 'PKR', label: 'PKR — Pakistani Rupee' },
  { value: 'PLN', label: 'PLN — Polish Zloty' },
  { value: 'PYG', label: 'PYG — Paraguayan Guarani' },
  { value: 'QAR', label: 'QAR — Qatari Riyal' },
  { value: 'RON', label: 'RON — Romanian Leu' },
  { value: 'RSD', label: 'RSD — Serbian Dinar' },
  { value: 'RUB', label: 'RUB — Russian Ruble' },
  { value: 'RWF', label: 'RWF — Rwandan Franc' },
  { value: 'SAR', label: 'SAR — Saudi Riyal' },
  { value: 'SBD', label: 'SBD — Solomon Islands Dollar' },
  { value: 'SCR', label: 'SCR — Seychellois Rupee' },
  { value: 'SDG', label: 'SDG — Sudanese Pound' },
  { value: 'SEK', label: 'SEK — Swedish Krona' },
  { value: 'SGD', label: 'SGD — Singapore Dollar' },
  { value: 'SHP', label: 'SHP — Saint Helena Pound' },
  { value: 'SLE', label: 'SLE — Sierra Leonean Leone' },
  { value: 'SOS', label: 'SOS — Somali Shilling' },
  { value: 'SRD', label: 'SRD — Surinamese Dollar' },
  { value: 'SSP', label: 'SSP — South Sudanese Pound' },
  { value: 'STN', label: 'STN — São Tomé & Príncipe Dobra' },
  { value: 'SYP', label: 'SYP — Syrian Pound' },
  { value: 'SZL', label: 'SZL — Swazi Lilangeni' },
  { value: 'THB', label: 'THB — Thai Baht' },
  { value: 'TJS', label: 'TJS — Tajikistani Somoni' },
  { value: 'TMT', label: 'TMT — Turkmenistani Manat' },
  { value: 'TND', label: 'TND — Tunisian Dinar' },
  { value: 'TOP', label: 'TOP — Tongan Paʻanga' },
  { value: 'TRY', label: 'TRY — Turkish Lira' },
  { value: 'TTD', label: 'TTD — Trinidad & Tobago Dollar' },
  { value: 'TWD', label: 'TWD — New Taiwan Dollar' },
  { value: 'TZS', label: 'TZS — Tanzanian Shilling' },
  { value: 'UAH', label: 'UAH — Ukrainian Hryvnia' },
  { value: 'UGX', label: 'UGX — Ugandan Shilling' },
  { value: 'USD', label: 'USD — US Dollar' },
  { value: 'UYU', label: 'UYU — Uruguayan Peso' },
  { value: 'UZS', label: 'UZS — Uzbekistani Som' },
  { value: 'VES', label: 'VES — Venezuelan Bolívar' },
  { value: 'VND', label: 'VND — Vietnamese Dong' },
  { value: 'VUV', label: 'VUV — Vanuatu Vatu' },
  { value: 'WST', label: 'WST — Samoan Tala' },
  { value: 'XAF', label: 'XAF — Central African CFA Franc' },
  { value: 'XCD', label: 'XCD — East Caribbean Dollar' },
  { value: 'XOF', label: 'XOF — West African CFA Franc' },
  { value: 'XPF', label: 'XPF — CFP Franc' },
  { value: 'YER', label: 'YER — Yemeni Rial' },
  { value: 'ZAR', label: 'ZAR — South African Rand' },
  { value: 'ZMW', label: 'ZMW — Zambian Kwacha' },
  { value: 'ZWG', label: 'ZWG — Zimbabwean Gold' },
] as const;

/** Curated short list for marketplace listings (most common on Amanah). */
export const MARKETPLACE_CURRENCY_OPTIONS = [
  { value: 'PKR', label: 'PKR — Rs' },
  { value: 'USD', label: 'USD — $' },
  { value: 'AED', label: 'AED' },
  { value: 'SAR', label: 'SAR' },
  { value: 'GBP', label: 'GBP — £' },
  { value: 'EUR', label: 'EUR — €' },
  { value: 'INR', label: 'INR — ₹' },
] as const;

export const DEFAULT_MARKETPLACE_CURRENCY = 'PKR';

/** Shared cap for listing price, offers, counters, and cash received. */
export const MAX_MARKETPLACE_PRICE = 1_000_000_000;

/**
 * Decimal string for money inputs. `String(1e22)` is `"1e+22"`, which HTML
 * `type="number"` fields then render as raw scientific notation.
 */
export function toPlainAmountString(value: number): string {
  if (!Number.isFinite(value)) return '';
  return value.toLocaleString('en-US', {
    useGrouping: false,
    maximumFractionDigits: 20,
  });
}

/** Prefill a cash field without scientific notation, clamped to the shared max. */
export function toCappedAmountString(value: number): string {
  if (!Number.isFinite(value)) return '';
  return toPlainAmountString(Math.min(Math.max(0, value), MAX_MARKETPLACE_PRICE));
}

/**
 * Keep a typed cash amount as a non-negative decimal. Returns `null` when the
 * keystroke or paste should be ignored (letters, `e+22`, extra dots, …).
 */
export function sanitizeAmountInput(raw: string): string | null {
  const next = raw.replace(/,/g, '').trim();
  if (next === '' || /^\d*(?:\.\d{0,2})?$/.test(next)) return next;
  return null;
}

const ALL_CURRENCY_CODES = new Set<string>(ALL_CURRENCY_OPTIONS.map((o) => o.value));

export function isSupportedCurrency(code: string) {
  return ALL_CURRENCY_CODES.has(code.toUpperCase());
}

/** Localized `USD — US Dollar` style label; falls back to the English catalog entry. */
export function currencyOptionLabel(code: string, locale: string): string {
  const upper = code.toUpperCase();
  try {
    const name = new Intl.DisplayNames([locale], { type: 'currency' }).of(upper);
    if (name) return `${upper} — ${name}`;
  } catch {
    // invalid currency / locale
  }
  return ALL_CURRENCY_OPTIONS.find((o) => o.value === upper)?.label ?? upper;
}

export function currencySymbol(currency: string) {
  const code = currency.toUpperCase();
  if (CURRENCY_SYMBOLS[code]) return CURRENCY_SYMBOLS[code];

  try {
    const parts = new Intl.NumberFormat('en', { style: 'currency', currency: code }).formatToParts(0);
    const symbol = parts.find((p) => p.type === 'currency')?.value;
    if (symbol) return symbol;
  } catch {
    // invalid currency code
  }
  return code;
}

/** `formatPrice(0, 'PKR')` → "Free", `formatPrice(4500, 'PKR')` → "Rs 4,500". */
export function formatPrice(price: number, currency: string) {
  if (price <= 0) return 'Free';

  const amount = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(price);
  const symbol = currencySymbol(currency);

  // Single-character symbols hug the number ($4,500); currency codes get a space (AED 4,500).
  return symbol.length === 1 ? `${symbol}${amount}` : `${symbol} ${amount}`;
}

/**
 * Stable money formatter for ads wallet / budgets (SSR-safe).
 * Always uses `en-US` so server HTML matches the client (avoids hydration mismatches).
 */
export function formatAdsMoney(amount: number, currency = 'USD') {
  const code = (currency || 'USD').toUpperCase();
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: code,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${code} ${Number(amount).toFixed(2)}`;
  }
}
