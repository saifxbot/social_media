import type { Locale as DateFnsLocale } from 'date-fns';
import {
  af,
  arSA,
  bn,
  enUS,
  es,
  faIR,
  fr,
  hi,
  id,
  pt,
  ru,
  tr,
  zhCN,
} from 'date-fns/locale';
import type { Locale } from './config';

/**
 * Map app locales → date-fns locales for relative times / formatting.
 * Urdu has no date-fns locale; Arabic (arSA) is used as the closest RTL fallback.
 */
const dateFnsLocales: Record<Locale, DateFnsLocale> = {
  en: enUS,
  ur: arSA,
  ar: arSA,
  es,
  fr,
  hi,
  zh: zhCN,
  id,
  pt,
  af,
  fa: faIR,
  bn,
  tr,
  ru,
};

export function getDateFnsLocale(locale: string | undefined | null): DateFnsLocale {
  if (locale && locale in dateFnsLocales) {
    return dateFnsLocales[locale as Locale];
  }
  return enUS;
}
