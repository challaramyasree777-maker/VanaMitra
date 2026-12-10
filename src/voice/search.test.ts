import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assessVoiceFieldSafety,
  evaluateConfirmGate,
  evaluateStaticAvailability,
  getLikelyHelpTasks,
  matchesSpokenConfirmation,
  searchActions,
} from './search';
import { getActionById } from './actions';
import {
  formatCurrencyInr,
  formatLocalizedNumber,
  pickLocalizedText,
  validateTargetScript,
} from '../i18n/formatters';

test('searchActions matches English and Kannada utterances accurately', () => {
  const soilMatches = searchActions({
    query: 'check my soil',
    mode: 'farmer',
    hasParcels: true,
    online: true,
  });
  assert.ok(soilMatches.length > 0);
  assert.equal(soilMatches[0].action.id, 'farm.open_soil_check');
  assert.equal(soilMatches[0].availability.available, true);

  const knMatches = searchActions({
    query: 'ಮಣ್ಣು ಪರೀಕ್ಷೆ',
    mode: 'farmer',
    hasParcels: true,
    online: true,
  });
  assert.ok(knMatches.length > 0);
  assert.equal(knMatches[0].action.id, 'farm.open_soil_check');
});

test('evaluateStaticAvailability enforces parcel, frictionless company, online, and voice_blocked rules', () => {
  const soil = getActionById('farm.open_soil_check')!;
  const noParcel = evaluateStaticAvailability(soil, { mode: 'farmer', hasParcels: false });
  assert.equal(noParcel.available, false);
  assert.equal(noParcel.fixActionId, 'farm.add_parcel');

  const bid = getActionById('company.send_bid')!;
  const unverified = evaluateStaticAvailability(bid, {
    mode: 'company',
    companyVerified: false,
    online: true,
  });
  assert.equal(unverified.available, true);

  const offline = evaluateStaticAvailability(bid, {
    mode: 'company',
    companyVerified: true,
    online: false,
  });
  assert.equal(offline.available, false);

  const otpAction = getActionById('me.enter_otp')!;
  assert.equal(evaluateStaticAvailability(otpAction, { mode: 'farmer' }).available, false);
});

test('evaluateConfirmGate prevents self-confirmation and honors Yes/No across languages', () => {
  const bid = getActionById('company.send_bid')!;
  const needsConf = evaluateConfirmGate({
    action: bid,
    userTapConfirmed: false,
    userTranscript: 'submit bid now',
    userTranscriptLang: 'en',
  });
  assert.equal(needsConf.status, 'needs_confirmation');

  const tapConfirmed = evaluateConfirmGate({
    action: bid,
    userTapConfirmed: true,
  });
  assert.equal(tapConfirmed.status, 'executed');

  assert.equal(matchesSpokenConfirmation('ಹೌದು', 'kn'), 'yes');
  assert.equal(matchesSpokenConfirmation('बिल्कुल नहीं', 'hi'), 'no');

  const pay = getActionById('company.confirm_payment')!;
  const blocked = evaluateConfirmGate({ action: pay, userTapConfirmed: true });
  assert.equal(blocked.status, 'voice_blocked');
});

test('assessVoiceFieldSafety blocks OTP/PIN fields and requires readback for GSTIN/mobile', () => {
  assert.equal(assessVoiceFieldSafety('otp_code', 'text').allowed, false);
  assert.equal(assessVoiceFieldSafety('app_pin', 'sensitive').allowed, false);

  const gstin = assessVoiceFieldSafety('company_gstin', 'document_number');
  assert.equal(gstin.allowed, true);
  assert.equal(gstin.requiresReadBack, true);

  const cropNote = assessVoiceFieldSafety('diary_note', 'text');
  assert.equal(cropNote.allowed, true);
  assert.equal(cropNote.requiresReadBack, false);
});

test('getLikelyHelpTasks returns up to 4 mode-aware tasks', () => {
  const tasks = getLikelyHelpTasks('farmer', '/farmer/home', false, false);
  assert.ok(tasks.length >= 3 && tasks.length <= 4);
  assert.equal(tasks[0].id, 'nav.farmer.find_land');
});

test('i18n formatters handle INR, localized numbers, localized maps, and script checks', () => {
  assert.match(formatCurrencyInr(125000, 'en'), /1,25,000/);
  assert.equal(formatLocalizedNumber(42, 'kn'), '42');
  const picked = pickLocalizedText(
    { en: 'Soil check', kn: 'ಮಣ್ಣಿನ ಪರೀಕ್ಷೆ', aiTranslated: { kn: true } },
    'kn',
    'Soil check'
  );
  assert.equal(picked.text, 'ಮಣ್ಣಿನ ಪರೀಕ್ಷೆ');
  assert.equal(picked.isAiTranslatedFallback, true);

  assert.equal(validateTargetScript('ಮಣ್ಣಿನ ಪರೀಕ್ಷೆ NPK', 'kn').valid, true);
  assert.equal(validateTargetScript('Soil check only', 'kn').valid, false);
});

import { parseRoute } from '../domain/routing';

test('parseRoute strips query strings so tool deep-links resolve to target sections', () => {
  const farmSoil = parseRoute('/farmer/farm?tool=soil');
  assert.equal(farmSoil.mode, 'farmer');
  assert.equal(farmSoil.section, 'farm');
  assert.equal(farmSoil.path, '/farmer/farm');

  const ownerAudit = parseRoute('/landowner/land?tool=audit');
  assert.equal(ownerAudit.mode, 'landowner');
  assert.equal(ownerAudit.section, 'land');
  assert.equal(ownerAudit.path, '/landowner/land');
});
