import { LanguageCode } from '../domain/types';

export interface UtteranceLanguageDetection {
  detectedLang: LanguageCode | null;
  confidence: 'high' | 'medium' | 'low';
  isCodeMixed: boolean;
  scriptDetected: LanguageCode | null;
}

const SCRIPT_RANGES: Array<{ lang: LanguageCode; regex: RegExp }> = [
  { lang: 'kn', regex: /[\u0C80-\u0CFF]/g },
  { lang: 'te', regex: /[\u0C00-\u0C7F]/g },
  { lang: 'ta', regex: /[\u0B80-\u0BFF]/g },
  { lang: 'bn', regex: /[\u0980-\u09FF]/g },
  { lang: 'ml', regex: /[\u0D00-\u0D7F]/g },
  // Devanagari is shared between Hindi and Marathi; disambiguated below
  { lang: 'hi', regex: /[\u0900-\u097F]/g },
];

const MARATHI_DEVANAGARI_HINTS =
  /(?:^|\s)(माझ|शेत|दाखवा|सांगा|करा|आहे|काय|किती|मदत|पाणी|पिक)|ळ/;

const ROMANIZED_HINTS: Array<{ lang: LanguageCode; regex: RegExp }> = [
  {
    lang: 'kn',
    regex:
      /\b(maadi|madi|beku|torsi|torisi|yavudu|yenu|namaskara|bele|bhoomi|raitharu|sahaya|kodu|kodi|helu|heli)\b/i,
  },
  {
    lang: 'hi',
    regex:
      /\b(batao|bataye|kholo|dikhao|dikhaiye|karo|kijiye|kya|kitna|bhav|kisan|zameen|madad|fasal|paani|namaste)\b/i,
  },
  {
    lang: 'te',
    regex:
      /\b(cheppandi|chupinchandi|teeyandi|kavali|emi|entha|dharalu|raithu|bhumi|sahayam|panta|neellu|namaskaram)\b/i,
  },
  {
    lang: 'ta',
    regex:
      /\b(sollunga|kaatunga|venum|enna|evvalavu|vilai|vivasayi|nilam|uthavi|payir|thanni|vanakkam)\b/i,
  },
  {
    lang: 'mr',
    regex:
      /\b(sanga|dakhva|kara|pahije|kay|kiti|shetkari|jamin|madat|pik|pani|namaskar)\b/i,
  },
  {
    lang: 'bn',
    regex:
      /\b(bolo|bolun|dekhao|dekhan|koro|korun|chai|koto|dam|krishak|jomi|sahajyo|fosol|jol|nomoshkar)\b/i,
  },
  {
    lang: 'ml',
    regex:
      /\b(parayu|kanikku|venam|entha|ethra|vila|karshakan|bhoomi|sahayam|krishi|vellam|namaskaram)\b/i,
  },
];

/**
 * Deterministic per-utterance language and code-mix detector.
 * Used for typed utterances, Web Speech transcripts, and pre-routing hints;
 * Gemini Live uses native audio auto-detection.
 */
export function detectUtteranceLanguage(
  text: string,
  fallbackUiLang: LanguageCode = 'en'
): UtteranceLanguageDetection {
  const cleaned = text.trim();
  if (!cleaned) {
    return { detectedLang: null, confidence: 'low', isCodeMixed: false, scriptDetected: null };
  }

  let topScript: LanguageCode | null = null;
  let topCount = 0;

  for (const entry of SCRIPT_RANGES) {
    const matches = cleaned.match(entry.regex);
    const count = matches ? matches.length : 0;
    if (count > topCount) {
      topCount = count;
      topScript = entry.lang;
    }
  }

  if (topScript === 'hi' && MARATHI_DEVANAGARI_HINTS.test(cleaned)) {
    topScript = 'mr';
  }

  const hasLatin = /[a-zA-Z]{2,}/.test(cleaned);

  if (topScript && topCount > 0) {
    return {
      detectedLang: topScript,
      confidence: topCount >= 3 ? 'high' : 'medium',
      isCodeMixed: hasLatin,
      scriptDetected: topScript,
    };
  }

  for (const hint of ROMANIZED_HINTS) {
    if (hint.regex.test(cleaned)) {
      return {
        detectedLang: hint.lang,
        confidence: 'medium',
        isCodeMixed: true,
        scriptDetected: null,
      };
    }
  }

  return {
    detectedLang: hasLatin ? 'en' : fallbackUiLang,
    confidence: hasLatin ? 'medium' : 'low',
    isCodeMixed: false,
    scriptDetected: null,
  };
}
