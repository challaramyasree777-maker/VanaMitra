import en from './locales/en.json';
import kn from './locales/kn.json';
import hi from './locales/hi.json';
import te from './locales/te.json';
import ta from './locales/ta.json';
import mr from './locales/mr.json';
import bn from './locales/bn.json';
import ml from './locales/ml.json';
import localeMeta from './locales/_meta.json';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { LanguageCode } from '../domain/types';

export interface SupportedLanguageEntry {
  code: LanguageCode;
  nativeName: string;
  englishName: string;
  speechLocale: string;
  phase: 1 | 3;
  enabled: boolean;
  reviewStatus: 'source' | 'machine' | 'native' | 'pending';
}

export const SUPPORTED_LANGUAGES: SupportedLanguageEntry[] = [
  { code: 'kn', nativeName: 'ಕನ್ನಡ', englishName: 'Kannada', speechLocale: 'kn-IN', phase: 1, enabled: localeMeta.kn.enabled, reviewStatus: localeMeta.kn.reviewStatus as 'machine' },
  { code: 'hi', nativeName: 'हिन्दी', englishName: 'Hindi', speechLocale: 'hi-IN', phase: 1, enabled: localeMeta.hi.enabled, reviewStatus: localeMeta.hi.reviewStatus as 'machine' },
  { code: 'te', nativeName: 'తెలుగు', englishName: 'Telugu', speechLocale: 'te-IN', phase: 1, enabled: localeMeta.te.enabled, reviewStatus: localeMeta.te.reviewStatus as 'machine' },
  { code: 'en', nativeName: 'English', englishName: 'English', speechLocale: 'en-IN', phase: 1, enabled: localeMeta.en.enabled, reviewStatus: localeMeta.en.reviewStatus as 'source' },
  { code: 'ta', nativeName: 'தமிழ்', englishName: 'Tamil', speechLocale: 'ta-IN', phase: 3, enabled: localeMeta.ta.enabled, reviewStatus: localeMeta.ta.reviewStatus as 'pending' },
  { code: 'mr', nativeName: 'मराठी', englishName: 'Marathi', speechLocale: 'mr-IN', phase: 3, enabled: localeMeta.mr.enabled, reviewStatus: localeMeta.mr.reviewStatus as 'pending' },
  { code: 'bn', nativeName: 'বাংলা', englishName: 'Bengali', speechLocale: 'bn-IN', phase: 3, enabled: localeMeta.bn.enabled, reviewStatus: localeMeta.bn.reviewStatus as 'pending' },
  { code: 'ml', nativeName: 'മലയാളം', englishName: 'Malayalam', speechLocale: 'ml-IN', phase: 3, enabled: localeMeta.ml.enabled, reviewStatus: localeMeta.ml.reviewStatus as 'pending' },
];

export const ENABLED_LANGUAGES: SupportedLanguageEntry[] = SUPPORTED_LANGUAGES.filter((l) => l.enabled);

export const DIALECT_OPTIONS: Record<LanguageCode, Array<{ id: string; key: string }>> = {
  kn: [
    { id: 'Old Mysore Kannada', key: 'dialects.kn.oldMysore' },
    { id: 'North Karnataka Kannada', key: 'dialects.kn.northKarnataka' },
    { id: 'Coastal / Malnad Kannada', key: 'dialects.kn.coastalMalnad' },
  ],
  hi: [
    { id: 'Standard Hindi', key: 'dialects.hi.standard' },
    { id: 'Deccani / Marathwada Hindi', key: 'dialects.hi.deccani' },
    { id: 'Bundelkhandi / Central', key: 'dialects.hi.bundelkhandi' },
  ],
  te: [
    { id: 'Telangana Telugu', key: 'dialects.te.telangana' },
    { id: 'Rayalaseema Telugu', key: 'dialects.te.rayalaseema' },
    { id: 'Coastal Andhra Telugu', key: 'dialects.te.coastalAndhra' },
  ],
  en: [{ id: 'Simple Indian English', key: 'dialects.en.simple' }],
  ta: [{ id: 'Kongu Tamil', key: 'dialects.ta.kongu' }],
  mr: [{ id: 'Western Maharashtra Marathi', key: 'dialects.mr.western' }],
  bn: [{ id: 'Standard Bengali', key: 'dialects.bn.standard' }],
  ml: [{ id: 'Central Travancore Malayalam', key: 'dialects.ml.central' }],
};

export function isEnabledLanguage(code: string): code is LanguageCode {
  return ENABLED_LANGUAGES.some((l) => l.code === code);
}

const isDevOrTest =
  (typeof import.meta !== 'undefined' && Boolean((import.meta as unknown as { env?: { DEV?: boolean; MODE?: string } }).env?.DEV)) ||
  (typeof process !== 'undefined' && (process.env.NODE_ENV === 'test' || process.env.NODE_ENV === 'development'));

const missingKeysLogged = new Set<string>();

i18n.use(initReactI18next).init({
  resources: {
    en: { translation: en },
    kn: { translation: kn },
    hi: { translation: hi },
    te: { translation: te },
    ta: { translation: ta },
    mr: { translation: mr },
    bn: { translation: bn },
    ml: { translation: ml },
  },
  lng: 'en',
  fallbackLng: isDevOrTest ? false : 'en',
  returnNull: false,
  returnEmptyString: false,
  saveMissing: isDevOrTest,
  missingKeyHandler: (_lngs, _ns, key) => {
    if (isDevOrTest && !missingKeysLogged.has(key)) {
      missingKeysLogged.add(key);
      console.error(`[i18n missing key] ${key}`);
    }
  },
  parseMissingKeyHandler: (key) => {
    if (isDevOrTest) {
      return `⟦MISSING:${key}⟧`;
    }
    return key;
  },
  interpolation: { escapeValue: false },
});

export function syncDocumentLanguageMetadata(lang: LanguageCode) {
  if (typeof document !== 'undefined') {
    document.documentElement.lang = lang;
    const translatedTitle = i18n.t('app.documentTitle', { lng: lang });
    if (translatedTitle && !translatedTitle.startsWith('⟦MISSING:')) {
      document.title = translatedTitle;
    }
  }
}

export default i18n;
