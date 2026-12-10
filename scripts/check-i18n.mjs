import fs from 'node:fs';
import path from 'node:path';

const LOCALES_DIR = path.resolve('src/i18n/locales');
const LANGS = ['en', 'kn', 'hi', 'te', 'ta', 'mr', 'bn', 'ml'];

function flattenKeys(obj, prefix = '') {
  const out = {};
  for (const [k, v] of Object.entries(obj || {})) {
    const next = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      Object.assign(out, flattenKeys(v, next));
    } else {
      out[next] = String(v ?? '');
    }
  }
  return out;
}

const FORBIDDEN_CLAIMS = [
  /verified by admin/i,
  /verified by expert/i,
  /confirmed on gstn/i,
  /confirmed on mca/i,
  /admin kyb approval/i,
  /approved by admin/i,
  /^verified admin$/i,
];

const REQUIRED_GUARDIAN_KEYS = [
  'guardian.tierRegistered',
  'guardian.tierSystemChecked',
  'guardian.tierIndependentlyVerified',
  'guardian.registryDisclaimer',
  'guardian.limitedAccessNotice',
  'guardian.cropAutoChecked',
  'guardian.cropNeedsReview',
  'guardian.riskWarningTitle',
  'guardian.disputeFrozenTitle',
  'guardian.systemConsoleTitle',
  'guardian.whyDecidedTitle',
  'guardian.askForReview',
];

let failed = false;
const maps = {};

for (const lang of LANGS) {
  const filePath = path.join(LOCALES_DIR, `${lang}.json`);
  if (!fs.existsSync(filePath)) {
    console.error(`Missing locale file: ${filePath}`);
    failed = true;
    continue;
  }
  const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  maps[lang] = flattenKeys(parsed);
}

const enKeys = Object.keys(maps.en || {}).sort();

for (const lang of LANGS) {
  const map = maps[lang];
  if (!map) continue;
  const keys = Object.keys(map).sort();

  const missing = enKeys.filter((k) => !(k in map));
  const extra = keys.filter((k) => !(k in maps.en));
  if (missing.length > 0) {
    console.error(`[${lang}] Missing ${missing.length} keys vs en.json:`, missing.slice(0, 10));
    failed = true;
  }
  if (extra.length > 0) {
    console.error(`[${lang}] Extra ${extra.length} keys vs en.json:`, extra.slice(0, 10));
    failed = true;
  }

  for (const reqKey of REQUIRED_GUARDIAN_KEYS) {
    if (!map[reqKey] || !map[reqKey].trim()) {
      console.error(`[${lang}] Missing/empty required Guardian key: ${reqKey}`);
      failed = true;
    }
  }

  for (const [k, val] of Object.entries(map)) {
    for (const pat of FORBIDDEN_CLAIMS) {
      if (pat.test(val.trim())) {
        console.error(`[${lang}] Forbidden false verification claim at "${k}": "${val}"`);
        failed = true;
      }
    }
  }
}

if (failed) {
  process.exit(1);
}
console.log(`i18n parity check passed across ${LANGS.length} locales (${enKeys.length} keys each).`);
