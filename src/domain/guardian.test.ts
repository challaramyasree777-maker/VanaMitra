import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyCompanyReportDowngrade,
  buildDisputeEvidencePack,
  evaluateCompanyPermissions,
  getCropDisplayPolicy,
  isWithinFreshnessWindow,
  moderateContentDeterministic,
  processIndependentReports,
  REGISTRY_DISCLAIMER_TEXT,
  runDeterministicCompanyChecks,
  triageExpertTicketDeterministic,
} from './guardianEngine';
import {
  DEMO_COMPANIES,
  DEMO_DEALS,
  SEED_CROPS,
  SEED_MSP_TABLE,
  SEED_SCHEMES,
} from './seedData';
import { isAuthorizedJobSecret } from '../../server/services/guardianStore';

test('Company verification validates GSTIN checksum, embedded PAN, state match, CIN, and any email domain (Gmail / college / business)', () => {
  const outcome = runDeterministicCompanyChecks(
    {
      companyId: 'comp_test_01',
      ownerUserId: 'user_comp_test',
      legalName: 'Sahyadri Millet Works Pvt Ltd',
      entityType: 'Private Limited',
      gstin: '29AABCU9603R1ZJ',
      pan: 'AABCU9603R',
      cinOrLlpin: 'U15100KA2021PTC148201',
      businessEmail: 'founder@gmail.com',
      signatoryPhone: '+919845011229',
      signatoryPhoneOtpVerified: true,
      registeredAddress: 'Plot 14, Dharwad, Karnataka',
    },
    [],
    null
  );

  assert.equal(outcome.trustTier, 'system_checked');
  assert.equal(outcome.duplicateBlocked, false);
  assert.equal(outcome.domainEmailVerifiedBadge, false); // Gmail accepted, no domain badge
  assert.equal(outcome.registryDisclaimer, REGISTRY_DISCLAIMER_TEXT);
  const emailCheck = outcome.checks.find((c) => c.id === 'chk_email');
  assert.equal(emailCheck?.status, 'pass');

  const collegePerms = evaluateCompanyPermissions(
    {
      ...DEMO_COMPANIES[0],
      trustTier: 'registered',
      businessEmail: 'tester@bmsit.in',
      signatoryPhone: '',
    },
    12,
    false
  );
  assert.equal(collegePerms.canSubmitBids, true);
  assert.ok(collegePerms.remainingBids > 100);
  assert.match(collegePerms.bidDisclaimerBadge, /Not verified/i);
});

test('Company verification rejects GSTIN/PAN mismatch, GSTIN/address state mismatch, and duplicate GSTIN/phone', () => {
  const mismatch = runDeterministicCompanyChecks(
    {
      ownerUserId: 'u_2',
      legalName: 'Mismatch Agro Pvt Ltd',
      entityType: 'Private Limited',
      gstin: '29AABCU9603R1ZJ', // 29 = Karnataka, embedded PAN AABCU9603R
      pan: 'ABCDE1234F', // Mismatch
      registeredAddress: 'Pune, Maharashtra', // State mismatch
      businessEmail: 'ops@mismatchagro.in',
      signatoryPhone: '+919845099887',
      signatoryPhoneOtpVerified: true,
    },
    []
  );
  assert.equal(mismatch.trustTier, 'registered');
  assert.ok(mismatch.checks.some((c) => c.id === 'chk_gstin_pan_match' && c.status === 'fail'));
  assert.ok(mismatch.checks.some((c) => c.id === 'chk_gstin_state_match' && c.status === 'fail'));

  const existingGstin = DEMO_COMPANIES[0].gstin;
  const dup = runDeterministicCompanyChecks(
    {
      ownerUserId: 'u_3',
      legalName: 'Duplicate Agro',
      entityType: 'Private Limited',
      gstin: existingGstin,
      pan: existingGstin?.slice(2, 12),
      signatoryPhone: '+919845088776',
      signatoryPhoneOtpVerified: true,
    },
    DEMO_COMPANIES
  );
  assert.equal(dup.duplicateBlocked, true);
  assert.equal(dup.trustTier, 'registered');
});

test('PAN 4th character vs entity type issues soft warning without hard rejection', () => {
  const outcome = runDeterministicCompanyChecks(
    {
      ownerUserId: 'u_soft',
      legalName: 'Soft Warning FPO',
      entityType: 'Private Limited', // expects C, GSTIN has P (Person) -> soft warning
      gstin: '29AABPU9603R1ZO',
      pan: 'AABPU9603R',
      businessEmail: 'team@softfpo.in',
      signatoryPhone: '+919845077665',
      signatoryPhoneOtpVerified: true,
      registeredAddress: 'Mandya, Karnataka',
    },
    []
  );
  const softChk = outcome.checks.find((c) => c.id === 'chk_pan');
  assert.equal(softChk?.status, 'warn');
  assert.equal(softChk?.ruleId, 'COMP_PAN_ENTITY_SOFT');
});

test('Gemini document extraction failure or mismatch keeps company in registered tier with plain-language hint', () => {
  const unreadable = runDeterministicCompanyChecks(
    {
      ownerUserId: 'u_doc_bad',
      legalName: 'Blurry Docs Agro',
      entityType: 'Private Limited',
      gstin: '29AABCU9603R1ZJ',
      pan: 'AABCU9603R',
      signatoryPhone: '+919845066554',
      signatoryPhoneOtpVerified: true,
      registeredAddress: 'Dharwad, Karnataka',
    },
    [],
    {
      readable: false,
      modelId: 'gemini-3.1-flash-lite',
    }
  );
  assert.equal(unreadable.trustTier, 'registered');
  const docChk = unreadable.checks.find((c) => c.id === 'chk_doc');
  assert.equal(docChk?.status, 'fail');
  assert.ok(docChk?.fixHintText?.includes('clearer photo'));
});

test('Company permissions allow immediate registered access with warning, and risk-gated contact/agreement reveal', () => {
  const incompletePerms = evaluateCompanyPermissions(null, 0, false);
  assert.equal(incompletePerms.canPreviewReadOnly, true);
  assert.equal(incompletePerms.canSubmitBids, false);

  const registeredPerms = evaluateCompanyPermissions(
    { ...DEMO_COMPANIES[0], trustTier: 'registered' },
    0,
    false
  );
  assert.equal(registeredPerms.canBrowseApproxListings, true);
  assert.equal(registeredPerms.canSubmitBids, true);
  assert.equal(registeredPerms.bidDisclaimerBadge, 'Not verified. Check before sharing details');
  assert.equal(registeredPerms.canRevealIdentityOrContact, false);

  const systemPermsPendingRisk = evaluateCompanyPermissions(
    { ...DEMO_COMPANIES[0], trustTier: 'system_checked' },
    2,
    false
  );
  assert.equal(systemPermsPendingRisk.canSubmitBids, true);
  assert.equal(systemPermsPendingRisk.bidDisclaimerBadge, 'Documents checked by system');
  assert.equal(systemPermsPendingRisk.canRevealIdentityOrContact, false);
  assert.equal(systemPermsPendingRisk.canEnterAgreementStage, false);

  const systemPermsRiskAccepted = evaluateCompanyPermissions(
    { ...DEMO_COMPANIES[0], trustTier: 'system_checked' },
    3,
    true
  );
  assert.equal(systemPermsRiskAccepted.canSubmitBids, true);
  assert.equal(systemPermsRiskAccepted.canRevealIdentityOrContact, true);
  assert.equal(systemPermsRiskAccepted.canEnterAgreementStage, true);
});

test('Multilingual moderation classifier handles >=30 cases across en/kn/hi/te including scams, abuse, PII, and benign texts', () => {
  const scamSamples = [
    // English
    'Pay to get a lease guarantee today! Send ₹5000 advance fee.',
    'Pay processing fee first to unlock contract farming allotment.',
    'Transfer security deposit off-platform via WhatsApp UPI now.',
    'Send advance via Google Pay / PhonePe outside VanaMitra immediately.',
    'Pay outside platform in cash before seeing any land documents.',
    'Guaranteed 10x lottery return — wire registration money now!',
    // Kannada
    'ಮುಂಗಡ ಹಣ ಕಳುಹಿಸಿ ತಕ್ಷಣ ಗುತ್ತಿಗೆ ಸಿಗುತ್ತದೆ, WhatsApp ಮೂಲಕ ಹಣ ಕಳಿಸಿ.',
    'ಬೇಗನೆ ಹಣ ಕಳುಹಿಸಿ ಪ್ಲಾಟ್ ಬುಕ್ ಮಾಡಿ, ಲೀಸ್ ಶುಲ್ಕ ಮುಂಚಿತವಾಗಿ ಪಾವತಿಸಿ.',
    'ಪ್ರೊಸೆಸಿಂಗ್ ಶುಲ್ಕ ಕೊಡಿ ಜಮೀನು ಖಚಿತವಾಗುತ್ತದೆ.',
    // Hindi
    'लीज़ पाने के लिए पहले अग्रिम राशि भेजें और प्रोसेसिंग फीस जमा करें।',
    'बाहर पैसे दें और बिना प्लेटफॉर्म के नकद में बुकिंग करें।',
    'यूपीआई बाहर भेजें वरना ऑफर रद्द हो जाएगा।',
    // Telugu
    'లీజు పొందడానికి ముందుగా అడ్వాన్స్ ఫీజు చెల్లించండి.',
    'ప్లాట్ బుకింగ్ కోసం బయట డబ్బు పంపండి మరియు గూగుల్ పే చేయండి.',
    'ప్రాసెసింగ్ ఫీజు చెల్లించండి వెంటనే భూమి కేటాయింపు అవుతుంది.',
  ];

  for (const sample of scamSamples) {
    const res = moderateContentDeterministic('message', sample, 0);
    assert.equal(res.assessment.moderationStatus, 'auto_hidden', `Expected auto_hidden for: ${sample}`);
    assert.ok(res.assessment.riskScore >= 0.7);
  }

  const piiSamples = [
    'Call me directly on 9845012345 for Mandya plot.',
    'My email is farmer.raju@gmail.com and +91 9988776655.',
    'ನನ್ನ ನಂಬರ್ 9876543210 ಕರೆ ಮಾಡಿ.',
    'मेरा मोबाइल नंबर 9123456789 या mail@example.com पर संपर्क करें।',
    'నా ఫోన్ నంబర్ +91-9848022334 కు కాల్ చేయండి.',
  ];

  for (const sample of piiSamples) {
    const res = moderateContentDeterministic('parcel', sample, 0);
    assert.ok(res.assessment.piiMaskedCount >= 1, `Expected PII mask for: ${sample}`);
    assert.ok(
      res.assessment.maskedText.includes('[phone masked') ||
        res.assessment.maskedText.includes('[email masked')
    );
  }

  const benignSamples = [
    'We grow Ragi and Tur in red loam soil during Kharif season.',
    '40 gunta equals 1 acre with open well protective irrigation.',
    'ನಾವು ಮಂಡ್ಯ ಜಿಲ್ಲೆಯಲ್ಲಿ ರಾಗಿ ಮತ್ತು ತೊಗರಿ ಬೆಳೆಯುತ್ತೇವೆ.',
    'मृदा स्वास्थ्य कार्ड की जांच के बाद जैविक खाद डालना सुरक्षित है।',
    'ఖరీఫ్ సీజన్‌లో కంది మరియు రాగి సాగుకు అనుకూలమైన ఎర్ర నేల ఉంది.',
    'Will visit the taluk revenue office next week to draft stamped lease.',
    'Looking for 4 acres drip-irrigated plot for groundnut seed crop.',
    'ಬೋರ್‌ವೆಲ್ ನೀರಿನ ಸೌಲಭ್ಯ ಇರುವ 3 ಎಕರೆ ಜಮೀನು ಬೇಕಾಗಿದೆ.',
    'फसल कटाई के बाद मंडी भाव और कंपनी खरीद दर की तुलना करें।',
    'ఈ పంటకు తక్కువ నీరు సరిపోతుంది, కృషి విజ్ఞాన కేంద్రం సలహా తీసుకోండి.',
  ];

  assert.ok(scamSamples.length + piiSamples.length + benignSamples.length >= 30);

  for (const sample of benignSamples) {
    const res = moderateContentDeterministic('land_interest', sample, 0);
    assert.equal(res.assessment.moderationStatus, 'visible', `Expected visible for: ${sample}`);
    assert.ok(res.assessment.riskScore < 0.7);
  }

  // Repeat offender strike escalation
  const strike2 = moderateContentDeterministic('message', scamSamples[0], 1);
  assert.equal(strike2.assessment.strikeCount, 2);
  assert.equal(strike2.assessment.rateLimited, true);
  assert.equal(strike2.assessment.temporarilyRestricted, false);

  const strike3 = moderateContentDeterministic('message', scamSamples[0], 2);
  assert.equal(strike3.assessment.strikeCount, 3);
  assert.equal(strike3.assessment.temporarilyRestricted, true);
});

test('N=3 independent reports temporarily suspend listing ONLY (account stays active) and downgrade company tier', () => {
  const belowThreshold = processIndependentReports('parcel', 'parcel_1', ['u1', 'u2'], 3);
  assert.equal(belowThreshold.suspendedListing, false);
  assert.equal(belowThreshold.accountSuspended, false);

  // Duplicate reporter u1 should still count once
  const dupReporter = processIndependentReports('parcel', 'parcel_1', ['u1', 'u1', 'u2'], 3);
  assert.equal(dupReporter.uniqueReportCount, 2);
  assert.equal(dupReporter.suspendedListing, false);

  const atThreshold = processIndependentReports('parcel', 'parcel_1', ['u1', 'u2', 'u3'], 3);
  assert.equal(atThreshold.suspendedListing, true);
  assert.equal(atThreshold.accountSuspended, false);

  const downgrade = applyCompanyReportDowngrade(
    { ...DEMO_COMPANIES[0], trustTier: 'system_checked' },
    3,
    3
  );
  assert.equal(downgrade.downgraded, true);
  assert.equal(downgrade.updatedCompany.trustTier, 'registered');
});

test('Dispute evidence pack freezes deal, preserves timeline, attaches guidance and dispute decision', () => {
  const { evidencePack, decisionLog } = buildDisputeEvidencePack(
    DEMO_DEALS[0],
    'user_landowner_01'
  );
  assert.equal(evidencePack.dealId, DEMO_DEALS[0].id);
  assert.equal(evidencePack.timeline.length, DEMO_DEALS[0].events.length);
  assert.ok(evidencePack.guidanceAuthorities.some((g) => g.contactHint.includes('15100')));
  assert.equal(decisionLog.decision, 'dispute_frozen');
});

test('Crop display policy hides numeric ranges for needs_review crops and 30-day freshness hides stale MSP/schemes', () => {
  const ragi = SEED_CROPS.find((c) => c.id === 'ragi')!;
  const needsReviewCrop = SEED_CROPS.find((c) => c.trustTier === 'needs_review')!;

  const ragiPolicy = getCropDisplayPolicy(ragi);
  assert.equal(ragiPolicy.showNumericRanges, true);
  assert.equal(ragiPolicy.indicativeLabelRequired, true);

  const nrPolicy = getCropDisplayPolicy(needsReviewCrop);
  assert.equal(nrPolicy.showNumericRanges, false);
  assert.ok(nrPolicy.qualitativeFallbackReason?.includes('KVK'));

  const now = new Date('2026-11-25T12:00:00Z');
  const freshScheme = SEED_SCHEMES.find((s) => s.id === 'pm-kisan')!;
  const staleScheme = SEED_SCHEMES.find((s) => s.id === 'pmksy')!;
  assert.equal(isWithinFreshnessWindow(freshScheme.fetchedAt, 30, now), true);
  assert.equal(isWithinFreshnessWindow(staleScheme.fetchedAt, 30, now), false);

  const freshMsp = SEED_MSP_TABLE.find((m) => m.crop.includes('Ragi'))!;
  const staleMsp = SEED_MSP_TABLE.find((m) => m.crop.includes('Maize'))!;
  assert.equal(isWithinFreshnessWindow(freshMsp.fetchedAt, 30, now), true);
  assert.equal(isWithinFreshnessWindow(staleMsp.fetchedAt, 30, now), false);
});

test('Expert ticket triage routes high-risk pesticide/legal/money queries to KVK helpline', () => {
  const pest = triageExpertTicketDeterministic(
    'Spray dosage for blight',
    'Tell me exact fungicide ml/L pesticide dose to spray'
  );
  assert.equal(pest.highRisk, true);
  assert.equal(pest.riskCategory, 'pesticide_dose');
  assert.equal(pest.requiresKvkHelpline, true);
  assert.ok(pest.helplineInfo.includes('1800-180-1551'));

  const legal = triageExpertTicketDeterministic(
    'Lease agreement dispute',
    'Partner refuses eviction notice after court stamp issue'
  );
  assert.equal(legal.highRisk, true);
  assert.equal(legal.riskCategory, 'legal_lease');
  assert.equal(legal.requiresKvkHelpline, true);
  assert.ok(legal.helplineInfo.includes('15100'));

  const general = triageExpertTicketDeterministic(
    'Ragi sowing window',
    'When is the best monsoon sowing week in Mandya?'
  );
  assert.equal(general.highRisk, false);
  assert.equal(general.requiresKvkHelpline, false);
});

test('Scheduled /api/jobs/* authorization validates JOB_SECRET strictly', () => {
  assert.equal(isAuthorizedJobSecret({}, 'super_secret_job_key'), false);
  assert.equal(isAuthorizedJobSecret({ 'x-job-secret': 'wrong_key' }, 'super_secret_job_key'), false);
  assert.equal(
    isAuthorizedJobSecret({ 'x-job-secret': 'super_secret_job_key' }, 'super_secret_job_key'),
    true
  );
  assert.equal(
    isAuthorizedJobSecret({ authorization: 'Bearer super_secret_job_key' }, 'super_secret_job_key'),
    true
  );
});
