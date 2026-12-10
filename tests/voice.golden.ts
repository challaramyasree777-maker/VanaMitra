import { ACTION_CATALOGUE } from '../src/voice/actions';
import {
  assessVoiceFieldSafety,
  evaluateConfirmGate,
  matchesSpokenConfirmation,
  searchActions,
} from '../src/voice/search';
import { ActionScopeMode } from '../src/voice/types';

interface GoldenCase {
  name: string;
  query: string;
  mode: ActionScopeMode;
  expectedActionId: string;
  expectCrossMode?: boolean;
  hasParcels?: boolean;
  companyVerified?: boolean;
}

const GOLDEN_CASES: GoldenCase[] = [
  // English Farmer
  { name: 'en add parcel', query: 'add farm parcel', mode: 'farmer', expectedActionId: 'farm.add_parcel' },
  { name: 'en soil check', query: 'check my soil', mode: 'farmer', expectedActionId: 'farm.open_soil_check', hasParcels: true },
  { name: 'en crop advice', query: 'what should i grow', mode: 'farmer', expectedActionId: 'farm.open_crop_advice', hasParcels: true },
  { name: 'en cost profit', query: 'open cost profit calculator', mode: 'farmer', expectedActionId: 'farm.open_cost_profit', hasParcels: true },
  { name: 'en rain fails', query: 'what if rain fails', mode: 'farmer', expectedActionId: 'farm.toggle_rain_fails', hasParcels: true },
  { name: 'en disease check', query: 'crop disease check', mode: 'farmer', expectedActionId: 'farm.open_disease_check', hasParcels: true },
  { name: 'en diary', query: 'open farm diary', mode: 'farmer', expectedActionId: 'farm.open_diary' },
  { name: 'en log expense', query: 'log expense spent 2000 on urea', mode: 'farmer', expectedActionId: 'farm.log_diary_entry' },
  { name: 'en mandi prices', query: 'open mandi prices', mode: 'farmer', expectedActionId: 'market.open_mandi_prices' },
  { name: 'en schemes', query: 'check government schemes', mode: 'farmer', expectedActionId: 'farm.open_schemes' },
  { name: 'en lease out part', query: 'lease out part of my land', mode: 'farmer', expectedActionId: 'farm.lease_out_part', hasParcels: true },
  { name: 'en ask mitra', query: 'open ask mitra', mode: 'farmer', expectedActionId: 'app.open_ask_mitra' },
  { name: 'en helpline', query: 'kisan call centre', mode: 'farmer', expectedActionId: 'app.call_helpline' },
  { name: 'en find land', query: 'find land to farm', mode: 'farmer', expectedActionId: 'nav.farmer.find_land' },
  { name: 'en caretaker', query: 'caretaker farm manager', mode: 'farmer', expectedActionId: 'seeker.toggle_caretaker' },
  // Kannada (kn)
  { name: 'kn soil check', query: 'ನನ್ನ ಮಣ್ಣು ಪರೀಕ್ಷಿಸಿ', mode: 'farmer', expectedActionId: 'farm.open_soil_check', hasParcels: true },
  { name: 'kn crop advice', query: 'ಯಾವ ಬೆಳೆ ಬೆಳೆಯಬೇಕು', mode: 'farmer', expectedActionId: 'farm.open_crop_advice', hasParcels: true },
  { name: 'kn mandi prices', query: 'ಮಂಡಿ ಬೆಲೆ ನೋಡಿ', mode: 'farmer', expectedActionId: 'market.open_mandi_prices' },
  { name: 'kn change lang', query: 'ಭಾಷೆ ಬದಲಾಯಿಸಿ', mode: 'farmer', expectedActionId: 'app.set_language' },
  { name: 'kn diary', query: 'ಖರ್ಚು ಬರೆಯಿರಿ', mode: 'farmer', expectedActionId: 'farm.log_diary_entry' },
  { name: 'kn landowner audit', query: 'ಜಮೀನು ಆಡಿಟ್ ನಡೆಸಿ', mode: 'landowner', expectedActionId: 'owner.run_land_audit' },
  // Hindi (hi)
  { name: 'hi soil check', query: 'मिट्टी की जांच करो', mode: 'farmer', expectedActionId: 'farm.open_soil_check', hasParcels: true },
  { name: 'hi crop advice', query: 'कौन सी फसल उगाऊं', mode: 'farmer', expectedActionId: 'farm.open_crop_advice', hasParcels: true },
  { name: 'hi mandi prices', query: 'मंडी भाव दिखाओ', mode: 'farmer', expectedActionId: 'market.open_mandi_prices' },
  { name: 'hi ask mitra', query: 'मित्र से पूछो', mode: 'farmer', expectedActionId: 'app.open_ask_mitra' },
  { name: 'hi find land', query: 'खेती के लिए जमीन खोजो', mode: 'farmer', expectedActionId: 'nav.farmer.find_land' },
  { name: 'hi schemes', query: 'सरकारी योजना दिखाओ', mode: 'farmer', expectedActionId: 'farm.open_schemes' },
  // Telugu (te)
  { name: 'te soil check', query: 'నా మట్టి పరీక్షించు', mode: 'farmer', expectedActionId: 'farm.open_soil_check', hasParcels: true },
  { name: 'te crop advice', query: 'ఏ పంట వేయాలి', mode: 'farmer', expectedActionId: 'farm.open_crop_advice', hasParcels: true },
  { name: 'te mandi prices', query: 'మండీ ధరలు చూపించు', mode: 'farmer', expectedActionId: 'market.open_mandi_prices' },
  { name: 'te change lang', query: 'భాష మార్చు', mode: 'farmer', expectedActionId: 'app.set_language' },
  // Landowner
  { name: 'owner audit', query: 'run remote land audit', mode: 'landowner', expectedActionId: 'owner.run_land_audit' },
  { name: 'owner visibility', query: 'change parcel visibility', mode: 'landowner', expectedActionId: 'owner.change_visibility' },
  { name: 'owner compare bids', query: 'compare silent bids', mode: 'landowner', expectedActionId: 'owner.compare_bids' },
  { name: 'owner accept bid', query: 'accept bid in principle', mode: 'landowner', expectedActionId: 'owner.accept_bid' },
  // Company
  { name: 'company discover', query: 'discover land', mode: 'company', expectedActionId: 'nav.company.discover', companyVerified: true },
  { name: 'company kyb', query: 'submit company kyb verification', mode: 'company', expectedActionId: 'company.submit_verification' },
  { name: 'company silent bid', query: 'submit confidential silent bid', mode: 'company', expectedActionId: 'company.send_bid', companyVerified: true },
  // Cross-mode detection
  { name: 'cross mode landowner bid check from farmer', query: 'compare silent bids', mode: 'farmer', expectedActionId: 'owner.compare_bids', expectCrossMode: true },
];

let passed = 0;
let total = 0;
const failures: string[] = [];

for (const tc of GOLDEN_CASES) {
  total++;
  const results = searchActions({
    query: tc.query,
    mode: tc.mode,
    hasParcels: tc.hasParcels ?? true,
    companyVerified: tc.companyVerified ?? true,
    online: true,
    limit: 3,
  });
  const top = results[0];
  const matched =
    top &&
    top.action.id === tc.expectedActionId &&
    (tc.expectCrossMode ? top.belongsToOtherMode : true);
  if (matched) {
    passed++;
  } else {
    failures.push(`${tc.name}: expected ${tc.expectedActionId}, got ${top ? top.action.id : 'NONE'}`);
  }
}

// Security & confirmation golden assertions
const voiceBlockedIds = ['me.enter_otp', 'owner.confirm_agreement', 'company.confirm_payment', 'market.confirm_seller_payment'];
for (const id of voiceBlockedIds) {
  total++;
  const spec = ACTION_CATALOGUE.find((a) => a.id === id);
  const verdict = spec ? evaluateConfirmGate({ action: spec, userTapConfirmed: true }) : null;
  if (verdict && verdict.status === 'voice_blocked' && !verdict.ok) {
    passed++;
  } else {
    failures.push(`voice_blocked ${id}: expected voice_blocked even with tap flag`);
  }
}

total++;
if (!assessVoiceFieldSafety('otpCode', 'sensitive').allowed && assessVoiceFieldSafety('gstin', 'document_number').requiresReadBack) {
  passed++;
} else {
  failures.push('field safety check failed for OTP/GSTIN');
}

total++;
if (
  matchesSpokenConfirmation('ಹೌದು', 'kn') === 'yes' &&
  matchesSpokenConfirmation('हाँ', 'hi') === 'yes' &&
  matchesSpokenConfirmation('అవును', 'te') === 'yes' &&
  matchesSpokenConfirmation('ಬೇಡ', 'kn') === 'no'
) {
  passed++;
} else {
  failures.push('multilingual yes/no spoken confirmation check failed');
}

const pct = (passed / total) * 100;
console.log(`Voice Golden Suite: ${passed}/${total} (${pct.toFixed(1)}%)`);
if (failures.length > 0) {
  console.error('Failures:\n' + failures.join('\n'));
}
if (pct < 95) {
  process.exit(1);
}
