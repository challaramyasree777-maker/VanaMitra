import whitelistJson from './whitelist.json';
import { LanguageCode, LocalizedTextMap } from '../domain/types';

export const ENABLED_LANGUAGE_CODES: readonly LanguageCode[] = [
  'kn',
  'hi',
  'te',
  'en',
  'ta',
  'mr',
  'bn',
  'ml',
];

const LOCALE_MAP: Record<LanguageCode, string> = {
  en: 'en-IN',
  kn: 'kn-IN',
  hi: 'hi-IN',
  te: 'te-IN',
  ta: 'ta-IN',
  mr: 'mr-IN',
  bn: 'bn-IN',
  ml: 'ml-IN',
};

const NATIVE_NUMBERING_MAP: Partial<Record<LanguageCode, string>> = {
  kn: 'kn-IN-u-nu-knda',
  hi: 'hi-IN-u-nu-deva',
  mr: 'mr-IN-u-nu-deva',
  te: 'te-IN-u-nu-telu',
  ta: 'ta-IN-u-nu-tamldec',
  bn: 'bn-IN-u-nu-beng',
  ml: 'ml-IN-u-nu-mlym',
};

export function resolveIntlLocale(lang: LanguageCode, nativeDigits = false): string {
  if (nativeDigits && NATIVE_NUMBERING_MAP[lang]) {
    return NATIVE_NUMBERING_MAP[lang]!;
  }
  const base = LOCALE_MAP[lang] || 'en-IN';
  return lang === 'en' ? base : `${base}-u-nu-latn`;
}

export function formatLocalizedNumber(
  value: number,
  lang: LanguageCode = 'en',
  options?: Intl.NumberFormatOptions & { nativeDigits?: boolean }
): string {
  if (!Number.isFinite(value)) return '0';
  const { nativeDigits = false, ...intlOpts } = options || {};
  const locale = resolveIntlLocale(lang, nativeDigits);
  return new Intl.NumberFormat(locale, intlOpts).format(value);
}

export function formatCurrencyInr(
  amount: number,
  lang: LanguageCode = 'en',
  options?: { nativeDigits?: boolean; decimals?: number }
): string {
  if (!Number.isFinite(amount)) return '₹0';
  const decimals = options?.decimals ?? 0;
  const rounded = decimals === 0 ? Math.round(amount) : amount;
  const locale = resolveIntlLocale(lang, options?.nativeDigits ?? false);
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(rounded);
}

export function formatLocalizedDate(
  isoOrDate: string | Date,
  lang: LanguageCode = 'en',
  options?: Intl.DateTimeFormatOptions & { nativeDigits?: boolean }
): string {
  const date = isoOrDate instanceof Date ? isoOrDate : new Date(isoOrDate);
  if (Number.isNaN(date.getTime())) return String(isoOrDate);
  const { nativeDigits = false, ...intlOpts } = options || {};
  const locale = resolveIntlLocale(lang, nativeDigits);
  return new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    ...intlOpts,
  }).format(date);
}

export function formatLocalizedDateTime(
  isoOrDate: string | Date,
  lang: LanguageCode = 'en',
  nativeDigits = false
): string {
  const date = isoOrDate instanceof Date ? isoOrDate : new Date(isoOrDate);
  if (Number.isNaN(date.getTime())) return String(isoOrDate);
  const locale = resolveIntlLocale(lang, nativeDigits);
  return new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}

export function formatLocalizedRelativeTime(
  isoOrDate: string | Date,
  lang: LanguageCode = 'en',
  nativeDigits = false,
  now: Date = new Date()
): string {
  const date = isoOrDate instanceof Date ? isoOrDate : new Date(isoOrDate);
  if (Number.isNaN(date.getTime())) return String(isoOrDate);
  const diffSec = Math.round((date.getTime() - now.getTime()) / 1000);
  const absSec = Math.abs(diffSec);
  const locale = resolveIntlLocale(lang, nativeDigits);
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });

  if (absSec < 60) return rtf.format(diffSec, 'second');
  const diffMin = Math.round(diffSec / 60);
  if (Math.abs(diffMin) < 60) return rtf.format(diffMin, 'minute');
  const diffHr = Math.round(diffMin / 60);
  if (Math.abs(diffHr) < 24) return rtf.format(diffHr, 'hour');
  const diffDay = Math.round(diffHr / 24);
  if (Math.abs(diffDay) < 30) return rtf.format(diffDay, 'day');
  const diffMonth = Math.round(diffDay / 30);
  if (Math.abs(diffMonth) < 12) return rtf.format(diffMonth, 'month');
  return rtf.format(Math.round(diffMonth / 12), 'year');
}

export function pickLocalizedText(
  localized: LocalizedTextMap | undefined,
  lang: LanguageCode,
  fallbackText: string
): { text: string; isAiTranslatedFallback: boolean; needsTranslation: boolean } {
  if (!localized) {
    return { text: fallbackText, isAiTranslatedFallback: false, needsTranslation: lang !== 'en' };
  }
  const direct = localized[lang];
  if (typeof direct === 'string' && direct.trim()) {
    const isAiTranslated = lang !== 'en' && Boolean(localized.aiTranslated?.[lang]);
    return { text: direct, isAiTranslatedFallback: isAiTranslated, needsTranslation: false };
  }
  const english = localized.en || fallbackText;
  return { text: english, isAiTranslatedFallback: false, needsTranslation: lang !== 'en' };
}

export const WHITELIST_TERMS: Set<string> = new Set([
  ...whitelistJson.brands,
  ...whitelistJson.schemesAndInstitutions,
  ...whitelistJson.technicalAndRegulatoryCodes,
  ...whitelistJson.units,
]);

export function buildWhitelistLowerSet(): Set<string> {
  const set = new Set<string>();
  for (const term of WHITELIST_TERMS) {
    set.add(term.toLowerCase());
    for (const part of term.split(/[^A-Za-z0-9]+/)) {
      if (part.length >= 2) set.add(part.toLowerCase());
    }
  }
  return set;
}

const WHITELIST_LOWER = buildWhitelistLowerSet();

const SCRIPT_RANGES: Record<Exclude<LanguageCode, 'en'>, RegExp> = {
  kn: /[\u0C80-\u0CFF]/,
  hi: /[\u0900-\u097F]/,
  mr: /[\u0900-\u097F]/,
  te: /[\u0C00-\u0C7F]/,
  ta: /[\u0B80-\u0BFF]/,
  bn: /[\u0980-\u09FF]/,
  ml: /[\u0D00-\u0D7F]/,
};

export interface ScriptValidationResult {
  valid: boolean;
  hasTargetScript: boolean;
  unexpectedLatinWords: string[];
  reason?: string;
}

/**
 * Validates that Gemini / localized output uses the target Unicode script for non-English languages
 * and rejects leaked English words outside genuine whitelisted brand names/codes/units.
 */
export function validateTargetScript(
  text: string,
  lang: LanguageCode
): ScriptValidationResult {
  if (lang === 'en') {
    return { valid: true, hasTargetScript: true, unexpectedLatinWords: [] };
  }

  const trimmed = (text || '').trim();
  if (!trimmed) {
    return { valid: false, hasTargetScript: false, unexpectedLatinWords: [], reason: 'Empty output' };
  }

  // Remove URLs and emails before scanning words
  const cleaned = trimmed
    .replace(/https?:\/\/\S+/gi, ' ')
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/gi, ' ');

  const scriptRegex = SCRIPT_RANGES[lang];
  const hasTargetScript = scriptRegex.test(cleaned);

  const tokens = cleaned.match(/[A-Za-z]{3,}/g) || [];
  const unexpectedLatinWords: string[] = [];
  for (const tok of tokens) {
    if (!WHITELIST_LOWER.has(tok.toLowerCase())) {
      if (!unexpectedLatinWords.includes(tok)) unexpectedLatinWords.push(tok);
    }
  }

  const valid = hasTargetScript && unexpectedLatinWords.length === 0;
  return {
    valid,
    hasTargetScript,
    unexpectedLatinWords,
    reason: !hasTargetScript
      ? `Missing ${lang} script characters`
      : unexpectedLatinWords.length > 0
        ? `Unexpected Latin words: ${unexpectedLatinWords.slice(0, 5).join(', ')}`
        : undefined,
  };
}
