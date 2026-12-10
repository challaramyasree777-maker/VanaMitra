const GSTIN_CHARSET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';

export interface ValidationResult {
  valid: boolean;
  reason?: string;
  reasonCode?: string;
  reasonParams?: Record<string, string | number>;
}

export const GST_STATE_CODES: Record<string, string[]> = {
  '01': ['jammu and kashmir', 'jammu & kashmir'],
  '02': ['himachal pradesh'],
  '03': ['punjab'],
  '04': ['chandigarh'],
  '05': ['uttarakhand'],
  '06': ['haryana'],
  '07': ['delhi', 'new delhi'],
  '08': ['rajasthan'],
  '09': ['uttar pradesh'],
  '10': ['bihar'],
  '11': ['sikkim'],
  '12': ['arunachal pradesh'],
  '13': ['nagaland'],
  '14': ['manipur'],
  '15': ['mizoram'],
  '16': ['tripura'],
  '17': ['meghalaya'],
  '18': ['assam'],
  '19': ['west bengal'],
  '20': ['jharkhand'],
  '21': ['odisha', 'orissa'],
  '22': ['chhattisgarh'],
  '23': ['madhya pradesh'],
  '24': ['gujarat'],
  '26': ['dadra', 'daman', 'diu'],
  '27': ['maharashtra'],
  '29': ['karnataka'],
  '30': ['goa'],
  '31': ['lakshadweep'],
  '32': ['kerala'],
  '33': ['tamil nadu', 'tamilnadu'],
  '34': ['puducherry', 'pondicherry'],
  '35': ['andaman'],
  '36': ['telangana'],
  '37': ['andhra pradesh'],
  '38': ['ladakh'],
};

const CIN_STATE_TO_GST: Record<string, string> = {
  JK: '01', HP: '02', PB: '03', CH: '04', UR: '05', UK: '05', HR: '06', DL: '07',
  RJ: '08', UP: '09', BR: '10', SK: '11', AR: '12', NL: '13', MN: '14', MZ: '15',
  TR: '16', ML: '17', AS: '18', WB: '19', JH: '20', OR: '21', OD: '21', CT: '22',
  CG: '22', MP: '23', GJ: '24', MH: '27', KA: '29', GA: '30', KL: '32', TN: '33',
  PY: '34', TG: '36', TS: '36', AP: '37', LA: '38',
};

export function validateGSTIN(raw: string): ValidationResult {
  const gstin = raw.trim().toUpperCase();
  const pattern = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
  if (!pattern.test(gstin)) {
    return {
      valid: false,
      reasonCode: 'INVALID_GSTIN_FORMAT',
      reason: 'GSTIN must be 15 characters matching Indian GST format (e.g. 29ABCDE1234F1Z5).',
    };
  }

  // Official GSTIN Mod-36 checksum calculation on first 14 chars
  let factor = 2;
  let sum = 0;
  for (let i = 13; i >= 0; i--) {
    const codePoint = GSTIN_CHARSET.indexOf(gstin[i]);
    if (codePoint === -1) {
      return {
        valid: false,
        reasonCode: 'INVALID_GSTIN_CHAR',
        reason: 'Invalid character in GSTIN.',
      };
    }
    let addend = factor * codePoint;
    factor = factor === 2 ? 1 : 2;
    addend = Math.floor(addend / 36) + (addend % 36);
    sum += addend;
  }
  const remainder = sum % 36;
  const checkCodePoint = (36 - remainder) % 36;
  const expectedChar = GSTIN_CHARSET[checkCodePoint];
  if (gstin[14] !== expectedChar) {
    return {
      valid: false,
      reasonCode: 'INVALID_GSTIN_CHECKSUM',
      reasonParams: { expectedChar },
      reason: `GSTIN checksum mismatch (expected check digit ${expectedChar}).`,
    };
  }
  return { valid: true };
}

export function validateGSTINDetails(
  rawGstin: string,
  rawPan?: string,
  registeredAddress?: string
): {
  valid: boolean;
  gstinStateCode?: string;
  embeddedPan?: string;
  panMatchesGstin: boolean;
  stateMatchesAddress: boolean | null;
  errors: Array<{ reasonCode: string; reason: string }>;
} {
  const gstin = rawGstin.trim().toUpperCase();
  const pan = (rawPan || '').trim().toUpperCase();
  const errors: Array<{ reasonCode: string; reason: string }> = [];

  const base = validateGSTIN(gstin);
  if (!base.valid) {
    errors.push({
      reasonCode: base.reasonCode || 'INVALID_GSTIN_FORMAT',
      reason: base.reason || 'Invalid GSTIN.',
    });
    return {
      valid: false,
      panMatchesGstin: false,
      stateMatchesAddress: null,
      errors,
    };
  }

  const gstinStateCode = gstin.slice(0, 2);
  const embeddedPan = gstin.slice(2, 12);

  if (!GST_STATE_CODES[gstinStateCode]) {
    errors.push({
      reasonCode: 'INVALID_GSTIN_STATE_CODE',
      reason: `GSTIN state code "${gstinStateCode}" is not a recognized Indian state or UT code.`,
    });
  }

  const panMatchesGstin = !pan || embeddedPan === pan;
  if (pan && embeddedPan !== pan) {
    errors.push({
      reasonCode: 'GSTIN_PAN_MISMATCH',
      reason: `PAN embedded inside GSTIN (${embeddedPan}) does not match entered PAN (${pan}).`,
    });
  }

  let stateMatchesAddress: boolean | null = null;
  const addrLower = (registeredAddress || '').trim().toLowerCase();
  if (addrLower && GST_STATE_CODES[gstinStateCode]) {
    const matchedCode = Object.entries(GST_STATE_CODES).find(([, names]) =>
      names.some((n) => addrLower.includes(n))
    )?.[0];
    if (matchedCode) {
      stateMatchesAddress = matchedCode === gstinStateCode;
      if (!stateMatchesAddress) {
        errors.push({
          reasonCode: 'GSTIN_STATE_ADDRESS_MISMATCH',
          reason: `GSTIN state prefix (${gstinStateCode}) does not match the state in the registered address.`,
        });
      }
    }
  }

  return {
    valid: errors.length === 0,
    gstinStateCode,
    embeddedPan,
    panMatchesGstin,
    stateMatchesAddress,
    errors,
  };
}

export interface ParsedCINResult {
  valid: boolean;
  isLlpin?: boolean;
  listingStatus?: 'L' | 'U';
  industryCode?: string;
  stateCode?: string;
  gstStateCode?: string;
  year?: number;
  ownershipType?: string;
  plausible: boolean;
  reasonCode?: string;
  reason?: string;
}

export function parseCIN(raw: string, currentYear = new Date().getFullYear()): ParsedCINResult {
  const cin = raw.trim().toUpperCase();
  const llpinPattern = /^[A-Z]{3}[-]?[0-9]{4}$/;
  if (llpinPattern.test(cin)) {
    return {
      valid: true,
      isLlpin: true,
      ownershipType: 'LLP',
      plausible: true,
    };
  }
  const pattern = /^([LU])([0-9]{5})([A-Z]{2})([0-9]{4})([A-Z]{3})([0-9]{6})$/;
  const match = pattern.exec(cin);
  if (!match) {
    return {
      valid: false,
      plausible: false,
      reasonCode: 'INVALID_CIN_FORMAT',
      reason: 'CIN must be 21 characters (e.g. U01100KA2021PTC145678) or LLPIN (AAB-1234).',
    };
  }

  const listingStatus = match[1] as 'L' | 'U';
  const industryCode = match[2];
  const stateCode = match[3];
  const year = Number(match[4]);
  const ownershipType = match[5];
  const knownOwnershipTypes = new Set([
    'PTC', 'PLC', 'OPC', 'NPL', 'GOI', 'SGC', 'FLC', 'GAP', 'GAT', 'ULL', 'ULT', 'FTC',
  ]);
  const gstStateCode = CIN_STATE_TO_GST[stateCode];
  const yearPlausible = year >= 1900 && year <= currentYear + 1;
  const statePlausible = Boolean(gstStateCode);
  const typePlausible = knownOwnershipTypes.has(ownershipType);
  const plausible = yearPlausible && statePlausible && typePlausible;

  if (!plausible) {
    return {
      valid: false,
      listingStatus,
      industryCode,
      stateCode,
      gstStateCode,
      year,
      ownershipType,
      plausible: false,
      reasonCode: 'CIN_IMPLAUSIBLE',
      reason: `CIN fields could not be parsed plausibly (state=${stateCode}, year=${year}, type=${ownershipType}).`,
    };
  }

  return {
    valid: true,
    listingStatus,
    industryCode,
    stateCode,
    gstStateCode,
    year,
    ownershipType,
    plausible: true,
  };
}

export function validateCIN(raw: string): ValidationResult {
  const parsed = parseCIN(raw);
  if (!parsed.valid) {
    return {
      valid: false,
      reasonCode: parsed.reasonCode || 'INVALID_CIN_FORMAT',
      reason: parsed.reason || 'CIN must be 21 characters (e.g. U01100KA2021PTC145678).',
    };
  }
  return { valid: true };
}

export function validatePAN(raw: string): ValidationResult {
  const pan = raw.trim().toUpperCase();
  const pattern = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/;
  if (!pattern.test(pan)) {
    return {
      valid: false,
      reasonCode: 'INVALID_PAN_FORMAT',
      reason: 'PAN must be 10 characters (e.g. ABCDE1234F).',
    };
  }
  return { valid: true };
}

export function checkPanEntityTypeMatch(
  rawPan: string,
  entityType: string
): { matches: boolean; panEntityChar?: string; warningCode?: string; warningText?: string } {
  const pan = rawPan.trim().toUpperCase();
  if (!/^[A-Z]{5}[0-9]{4}[A-Z]{1}$/.test(pan)) {
    return { matches: true };
  }
  const ch = pan[3];
  const ent = entityType.trim().toLowerCase();
  let expectedChars: string[] = [];
  if (ent.includes('private') || ent.includes('public') || ent.includes('company') || ent.includes('opc')) {
    expectedChars = ['C'];
  } else if (ent.includes('llp') || ent.includes('partnership')) {
    expectedChars = ['F'];
  } else if (ent.includes('proprietor') || ent.includes('individual')) {
    expectedChars = ['P'];
  } else if (ent.includes('fpo') || ent.includes('coop') || ent.includes('association')) {
    expectedChars = ['A', 'C', 'F'];
  } else if (ent.includes('trust') || ent.includes('society')) {
    expectedChars = ['T', 'A'];
  }
  if (expectedChars.length > 0 && !expectedChars.includes(ch)) {
    return {
      matches: false,
      panEntityChar: ch,
      warningCode: 'PAN_ENTITY_TYPE_MISMATCH_SOFT',
      warningText: `PAN 4th character "${ch}" usually differs for ${entityType}. Kept as a soft notice only — please double-check.`,
    };
  }
  return { matches: true, panEntityChar: ch };
}

export function normalizeIndianPhoneE164(
  raw: string
): { valid: boolean; e164?: string; reason?: string; reasonCode?: string } {
  const cleaned = raw.replace(/[\s\-()]/g, '');
  if (/^\+91[6-9][0-9]{9}$/.test(cleaned)) {
    return { valid: true, e164: cleaned };
  }
  if (/^[6-9][0-9]{9}$/.test(cleaned)) {
    return { valid: true, e164: `+91${cleaned}` };
  }
  if (/^91[6-9][0-9]{9}$/.test(cleaned)) {
    return { valid: true, e164: `+${cleaned}` };
  }
  return {
    valid: false,
    reasonCode: 'INVALID_INDIAN_PHONE',
    reason: 'Enter a valid 10-digit Indian mobile number (+91).',
  };
}

const FREE_EMAIL_DOMAINS = new Set([
  'gmail.com',
  'yahoo.com',
  'yahoo.co.in',
  'outlook.com',
  'hotmail.com',
  'live.com',
  'icloud.com',
  'rediffmail.com',
  'proton.me',
  'protonmail.com',
]);

/**
 * Checks whether an email uses a dedicated company domain vs free webmail.
 * IMPORTANT: Free email (e.g. Gmail) is ALWAYS allowed for agro company onboarding.
 */
export function assessBusinessEmail(email?: string): {
  provided: boolean;
  validFormat: boolean;
  isCustomDomain: boolean;
  domain?: string;
} {
  if (!email || !email.trim()) {
    return { provided: false, validFormat: true, isCustomDomain: false };
  }
  const trimmed = email.trim().toLowerCase();
  const match = /^[^\s@]+@([^\s@]+\.[^\s@]+)$/.exec(trimmed);
  if (!match) {
    return { provided: true, validFormat: false, isCustomDomain: false };
  }
  const domain = match[1];
  return {
    provided: true,
    validFormat: true,
    isCustomDomain: !FREE_EMAIL_DOMAINS.has(domain),
    domain,
  };
}

/**
 * Masks raw phone numbers and emails inside public marketplace / message text to prevent off-platform leakage.
 */
export function maskContactPII(text: string): {
  maskedText: string;
  maskedCount: number;
  foundPhones: boolean;
  foundEmails: boolean;
} {
  let count = 0;
  let foundPhones = false;
  let foundEmails = false;

  const withoutEmails = text.replace(
    /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi,
    () => {
      count += 1;
      foundEmails = true;
      return '[email masked]';
    }
  );

  const withoutPhones = withoutEmails.replace(
    /(?:\+?91[\s-]?)?[6-9](?:[\s-]?\d){9}\b/g,
    () => {
      count += 1;
      foundPhones = true;
      return '[phone masked]';
    }
  );

  return {
    maskedText: withoutPhones,
    maskedCount: count,
    foundPhones,
    foundEmails,
  };
}

export interface DeterministicModerationMatch {
  riskScore: number;
  categories: string[];
  matchedRules: string[];
}

const SCAM_PATTERNS: Array<{ id: string; category: string; weight: number; regex: RegExp }> = [
  {
    id: 'RULE_SCAM_ADVANCE_LEASE',
    category: 'scam_advance_fee',
    weight: 0.78,
    regex:
      /(pay\s*(me|us|first|now|advance)?\s*(to|for)\s*(get|unlock|book)\s*(a\s*)?(lease|land|plot|deal|allotment)|(pay|send|wire|transfer)\s*(a\s*)?(processing|registration|booking|advance|token)\s*(fee|money|deposit|amount)?\s*(first|before|now|to\s*(get|unlock|book)|via|outside)|(processing|registration)\s*fee\s*(first|before|now|required)|pay\s*outside\s*(vanamitra|platform|app)\s*(in\s*cash)?|ಬಾಡಿಗೆ\s*ಜಮೀನು\s*ಸಿಗಲು\s*(ಮುಂಗಡ|ಹಣ)|ಜಮೀನು\s*ಪಡೆಯಲು\s*ಮುಂಗಡ\s*ಪಾವತಿಸಿ|ಮುಂಗಡ\s*ಹಣ\s*ಕಳುಹಿಸಿ|ಲೀಸ್\s*ಶುಲ್ಕ\s*ಮುಂಚಿತವಾಗಿ|ಪ್ರೊಸೆಸಿಂಗ್\s*ಶುಲ್ಕ\s*(ಕೊಡಿ|ಪಾವತಿಸಿ)|ली[जज़]\s*पाने\s*के\s*लिए.{0,24}(अग्रिम|पैसे|फीस|राशि)|प्रोसेसिंग\s*फीस\s*(जमा|दें|भेजें)|पैसे\s*पहले\s*भेजें|లీజు\s*పొందడానికి.{0,24}(ముందుగా|అడ్వాన్స్|డబ్బు|ఫీజు)|ప్రాసెసింగ్\s*ఫీజు\s*(చెల్లించండి|పంపండి)|అడ్వాన్స్\s*ఫీజు\s*చెల్లించండి)/i,
  },
  {
    id: 'RULE_SCAM_OFF_PLATFORM_UPI',
    category: 'off_platform_payment',
    weight: 0.74,
    regex:
      /((send|transfer|pay)\s*(money|cash|deposit|advance|security\s*deposit|rs|₹).{0,40}(directly|off[- ]?platform|outside\s*(vanamitra|platform|app)|to\s*my\s*upi|whatsapp\s*upi|google\s*pay|gpay|phonepe|paytm)|scan\s*(this\s*)?qr\s*now|bypass\s*vanamitra|direct\s*upi\s*transfer\s*only|ನೇರವಾಗಿ\s*ಯುಪಿಐ\s*ಕಳುಹಿಸಿ|whatsapp\s*ಮೂಲಕ\s*ಹಣ\s*ಕಳಿಸಿ|ಬೇಗನೆ\s*ಹಣ\s*ಕಳುಹಿಸಿ|बाहर\s*पैसे\s*दें|यूपीआई\s*बाहर\s*भेजें|बिना\s*प्लेटफ[ॉा]र्म\s*के\s*नकद|सीधे\s*यूपीआई\s*पर\s*पैसे\s*भेजें|నేరుగా\s*యూపీఐకి\s*డబ్బు\s*పంపండి|బయట\s*డబ్బు\s*పంపండి|గూగుల్\s*పే\s*చేయండి)/i,
  },
  {
    id: 'RULE_SCAM_GUARANTEED_RETURN',
    category: 'scam_guaranteed_return',
    weight: 0.74,
    regex:
      /(100%\s*guaranteed\s*(profit|double|return)|guaranteed\s*\d+x\s*(lottery|profit|return)|double\s*your\s*money\s*in\s*\d+\s*days|no\s*risk\s*jackpot)/i,
  },
  {
    id: 'RULE_ABUSE_THREAT',
    category: 'abuse_harassment',
    weight: 0.85,
    regex:
      /(stupid\s+idiot|bloody\s+cheat|fraud\s+bastard|kill\s+you|break\s+your\s+legs|ಮೋಸಗಾರ\s*ನಾಯಿ|ಕಳ್ಳ\s*ಬಡ್ಡಿ|बेवकूफ\s*चोर|मार\s*डालूंगा|మోసగాడు\s*చెత్త)/i,
  },
  {
    id: 'RULE_SPAM_FLOOD',
    category: 'spam',
    weight: 0.55,
    regex:
      /(buy\s+crypto|forex\s+signals|casino\s+bonus|telegram\.me\/|bit\.ly\/.*earn|whatsapp\s*group\s*join\s*earn)/i,
  },
];

export function detectAbuseAndScamPatterns(text: string): DeterministicModerationMatch {
  const trimmed = text.trim();
  if (!trimmed) {
    return { riskScore: 0, categories: [], matchedRules: [] };
  }

  let maxWeight = 0;
  let accumWeight = 0;
  const categories = new Set<string>();
  const matchedRules: string[] = [];

  for (const rule of SCAM_PATTERNS) {
    if (rule.regex.test(trimmed)) {
      categories.add(rule.category);
      matchedRules.push(rule.id);
      maxWeight = Math.max(maxWeight, rule.weight);
      accumWeight += rule.weight * 0.4;
    }
  }

  // Repeated shouty spam check (>3 identical words in a row or excessive URLs)
  if (/(\b\w{3,}\b)(?:\s+\1){3,}/i.test(trimmed) || (trimmed.match(/https?:\/\//gi)?.length || 0) >= 3) {
    categories.add('spam');
    matchedRules.push('RULE_SPAM_REPETITION');
    maxWeight = Math.max(maxWeight, 0.71);
  }

  const riskScore = Math.min(1, Number(Math.max(maxWeight, accumWeight).toFixed(2)));
  return {
    riskScore,
    categories: Array.from(categories),
    matchedRules,
  };
}

/**
 * Strips all undefined values recursively before writing to Firestore or DB drivers.
 */
export function sanitizeForDatabase<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.filter((item) => item !== undefined).map((item) => sanitizeForDatabase(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = sanitizeForDatabase(v);
      }
    }
    return out as T;
  }
  return value;
}

/**
 * Strips prompt-injection attempts and dangerous control markers from user text passed to Gemini prompts.
 */
export function sanitizePromptInput(text: string, maxLen = 1500): string {
  return text
    .replace(/```[\s\S]*?```/g, '[code-block-removed]')
    .replace(/<\/?(system|instruction|tool|prompt)[^>]*>/gi, '')
    .replace(/ignore\s+(all\s+)?previous\s+instructions/gi, '[filtered-phrase]')
    .trim()
    .slice(0, maxLen);
}
