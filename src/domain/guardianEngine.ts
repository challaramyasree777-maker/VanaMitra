import {
  CompanyRecord,
  CompanyTrustTier,
  CropKnowledgeEntry,
  DisputeEvidencePack,
  GuardianDecisionLog,
  ModerationAssessment,
  PartnershipDeal,
  VerificationCheckItem,
  VerificationStatus,
} from './types';
import {
  assessBusinessEmail,
  checkPanEntityTypeMatch,
  detectAbuseAndScamPatterns,
  maskContactPII,
  normalizeIndianPhoneE164,
  parseCIN,
  validateGSTINDetails,
  validatePAN,
} from './validators';

export const REGISTRY_DISCLAIMER_TEXT =
  'Automated format, checksum, and document consistency checks do NOT confirm legal existence or active status on GSTN or MCA registers.';

export interface CompanyDocumentExtraction {
  readable: boolean;
  extractedName?: string;
  extractedGstin?: string;
  extractedPan?: string;
  extractedCin?: string;
  extractedAddress?: string;
  validDocument?: boolean;
  mismatches?: string[];
  modelId?: string;
}

export interface CompanyCheckInput {
  companyId?: string;
  ownerUserId: string;
  legalName: string;
  entityType: string;
  gstin?: string;
  cinOrLlpin?: string;
  pan?: string;
  businessEmail?: string;
  signatoryPhone?: string;
  signatoryPhoneOtpVerified?: boolean;
  registeredAddress?: string;
  documents?: Array<{ label: string; fileName: string; uploadedAt: string }>;
}

export interface CompanyVerificationOutcome {
  trustTier: CompanyTrustTier;
  verificationStatus: VerificationStatus;
  checks: VerificationCheckItem[];
  duplicateBlocked: boolean;
  domainEmailVerifiedBadge: boolean;
  registryDisclaimer: string;
  decisionLog: GuardianDecisionLog;
}

export function runDeterministicCompanyChecks(
  input: CompanyCheckInput,
  existingCompanies: CompanyRecord[],
  docExtraction?: CompanyDocumentExtraction | null
): CompanyVerificationOutcome {
  const checks: VerificationCheckItem[] = [];
  const now = new Date().toISOString();

  const gstinClean = (input.gstin || '').trim().toUpperCase();
  const panClean = (input.pan || '').trim().toUpperCase();
  const cinClean = (input.cinOrLlpin || '').trim().toUpperCase();
  const phoneCheck = input.signatoryPhone
    ? normalizeIndianPhoneE164(input.signatoryPhone)
    : { valid: false, e164: undefined };

  // 1. GSTIN format, Mod-36 checksum, embedded PAN match, registered state match
  if (!gstinClean) {
    checks.push({
      id: 'chk_gstin',
      category: 'deterministic',
      status: 'fail',
      ruleId: 'COMP_GSTIN_REQUIRED',
      reasonCode: 'GSTIN_MISSING',
      reasonText: 'GSTIN was not provided.',
      fixHintCode: 'FIX_ENTER_GSTIN',
      fixHintText: 'Enter your 15-character GSTIN (for example 29AABCS1429B1ZQ).',
    });
  } else {
    const gstDetails = validateGSTINDetails(gstinClean, panClean || undefined, input.registeredAddress);
    if (gstDetails.valid) {
      checks.push({
        id: 'chk_gstin',
        category: 'deterministic',
        status: 'pass',
        ruleId: 'COMP_GSTIN_CHECKSUM_STATE',
        reasonCode: 'GSTIN_FORMAT_CHECKSUM_OK',
        reasonText: 'GSTIN format, Mod-36 checksum, embedded PAN, and address state code match.',
      });
    } else {
      for (const gstErr of gstDetails.errors) {
        const mappedId =
          gstErr.reasonCode === 'GSTIN_PAN_MISMATCH'
            ? 'chk_gstin_pan_match'
            : gstErr.reasonCode === 'GSTIN_STATE_ADDRESS_MISMATCH'
              ? 'chk_gstin_state_match'
              : 'chk_gstin';
        checks.push({
          id: mappedId,
          category: 'deterministic',
          status: 'fail',
          ruleId: 'COMP_GSTIN_CHECKSUM_STATE',
          reasonCode: gstErr.reasonCode || 'INVALID_GSTIN_FORMAT',
          reasonText: gstErr.reason || 'GSTIN check failed.',
          fixHintCode: 'FIX_GSTIN',
          fixHintText: 'Check the 15-character GSTIN, matching PAN characters 3–12, and state prefix.',
        });
      }
    }
  }

  // 2. PAN format + 4th-char entity soft check
  if (!panClean) {
    checks.push({
      id: 'chk_pan',
      category: 'deterministic',
      status: 'fail',
      ruleId: 'COMP_PAN_REQUIRED',
      reasonCode: 'PAN_MISSING',
      reasonText: 'Company PAN is required.',
      fixHintCode: 'FIX_ENTER_PAN',
      fixHintText: 'Enter the 10-character entity PAN (for example AABCS1429B).',
    });
  } else {
    const panValid = validatePAN(panClean);
    if (!panValid.valid) {
      checks.push({
        id: 'chk_pan',
        category: 'deterministic',
        status: 'fail',
        ruleId: 'COMP_PAN_FORMAT',
        reasonCode: panValid.reasonCode || 'INVALID_PAN_FORMAT',
        reasonText: panValid.reason || 'PAN format is invalid.',
        fixHintCode: 'FIX_PAN',
        fixHintText: 'PAN must follow AAAAA9999A format.',
      });
    } else {
      const soft = checkPanEntityTypeMatch(panClean, input.entityType);
      checks.push({
        id: 'chk_pan',
        category: 'deterministic',
        status: soft.matches ? 'pass' : 'warn',
        ruleId: 'COMP_PAN_ENTITY_SOFT',
        reasonCode: soft.matches ? 'PAN_FORMAT_OK' : soft.warningCode || 'PAN_ENTITY_TYPE_MISMATCH_SOFT',
        reasonText: soft.matches
          ? 'PAN format verified and entity character aligns.'
          : soft.warningText || 'PAN entity character differs from selected entity type (warning only).',
        fixHintText: soft.matches ? undefined : 'Confirm your PAN or entity type matches your certificate.',
      });
    }
  }

  // 3. CIN / LLPIN parsing & plausibility (when provided or Private/Public/LLP)
  if (cinClean) {
    const parsedCin = parseCIN(cinClean);
    checks.push({
      id: 'chk_cin',
      category: 'deterministic',
      status: parsedCin.valid && parsedCin.plausible ? 'pass' : 'fail',
      ruleId: 'COMP_CIN_PARSE',
      reasonCode: parsedCin.valid ? 'CIN_PARSED_OK' : parsedCin.reasonCode || 'INVALID_CIN_FORMAT',
      reasonText: parsedCin.valid
        ? `CIN/LLPIN parsed (${parsedCin.ownershipType}${parsedCin.year ? ` · est. ${parsedCin.year}` : ''}${parsedCin.stateCode ? ` · ${parsedCin.stateCode}` : ''}).`
        : parsedCin.reason || 'CIN/LLPIN could not be parsed.',
      fixHintText: parsedCin.valid ? undefined : 'Enter a valid 21-character CIN or LLPIN.',
    });
  } else {
    checks.push({
      id: 'chk_cin',
      category: 'deterministic',
      status: 'warn',
      ruleId: 'COMP_CIN_OPTIONAL',
      reasonCode: 'CIN_NOT_PROVIDED',
      reasonText: 'CIN/LLPIN not supplied (optional for sole proprietorships/FPOs without MCA CIN).',
    });
  }

  // 4. Duplicate GSTIN / CIN / PAN / phone across companies
  const otherCompanies = existingCompanies.filter(
    (c) => c.id !== input.companyId && c.ownerUserId !== input.ownerUserId
  );
  const dupReasons: string[] = [];
  for (const other of otherCompanies) {
    if (gstinClean && other.gstin?.trim().toUpperCase() === gstinClean) {
      dupReasons.push('GSTIN');
    }
    if (cinClean && other.cinOrLlpin?.trim().toUpperCase() === cinClean) {
      dupReasons.push('CIN/LLPIN');
    }
    if (panClean && other.pan?.trim().toUpperCase() === panClean) {
      dupReasons.push('PAN');
    }
    if (phoneCheck.valid && phoneCheck.e164 && other.signatoryPhone === phoneCheck.e164) {
      dupReasons.push('Signatory phone');
    }
  }
  const uniqueDups = Array.from(new Set(dupReasons));
  const duplicateBlocked = uniqueDups.length > 0;
  checks.push({
    id: 'chk_duplicate',
    category: 'duplicate',
    status: duplicateBlocked ? 'fail' : 'pass',
    ruleId: 'COMP_DUPLICATE_IDENTIFIER',
    reasonCode: duplicateBlocked ? 'DUPLICATE_COMPANY_IDENTIFIER' : 'NO_DUPLICATE_IDENTIFIERS',
    reasonText: duplicateBlocked
      ? `Duplicate ${uniqueDups.join(', ')} already registered by another company account.`
      : 'No duplicate GSTIN, CIN, PAN, or signatory phone across existing companies.',
    fixHintText: duplicateBlocked
      ? 'Use your own company identifiers or contact support via Ask for review if an existing record is yours.'
      : undefined,
  });

  // 5. Signatory OTP check
  const otpVerified = Boolean(input.signatoryPhoneOtpVerified);
  checks.push({
    id: 'chk_otp',
    category: 'otp',
    status: otpVerified ? 'pass' : 'warn',
    ruleId: 'COMP_SIGNATORY_OTP',
    reasonCode: otpVerified ? 'SIGNATORY_OTP_VERIFIED' : 'SIGNATORY_OTP_PENDING',
    reasonText: otpVerified
      ? 'Signatory mobile number verified via OTP.'
      : 'Signatory phone OTP verification pending.',
    fixHintText: otpVerified ? undefined : 'Verify your mobile number via OTP during sign-in.',
  });

  // 6. Business email assessment (Gmail never penalized; corporate domain grants extra badge only)
  const emailEval = assessBusinessEmail(input.businessEmail);
  checks.push({
    id: 'chk_email',
    category: 'email',
    status: !emailEval.validFormat ? 'fail' : 'pass',
    ruleId: 'COMP_EMAIL_DOMAIN',
    reasonCode: !emailEval.validFormat
      ? 'INVALID_BUSINESS_EMAIL'
      : emailEval.isCustomDomain
        ? 'CUSTOM_DOMAIN_BADGE_ELIGIBLE'
        : 'WEBMAIL_ACCEPTED',
    reasonText: !emailEval.validFormat
      ? 'Business email address format is invalid.'
      : emailEval.isCustomDomain
        ? `Corporate domain (${emailEval.domain}) eligible for extra domain badge.`
        : 'Webmail / Gmail accepted without penalty.',
    fixHintText: !emailEval.validFormat ? 'Enter a valid email address.' : undefined,
  });

  // 7. Gemini Document extraction check (or certificate attachment check)
  const hasDocs = Boolean(input.documents && input.documents.length > 0);
  if (docExtraction) {
    if (!docExtraction.readable) {
      checks.push({
        id: 'chk_doc',
        category: 'gemini_document',
        status: 'fail',
        ruleId: 'COMP_GEMINI_DOC_UNREADABLE',
        reasonCode: 'DOC_UNREADABLE',
        reasonText: 'We could not read your GST or registration certificate clearly.',
        fixHintCode: 'FIX_REUPLOAD_CLEAR_DOC',
        fixHintText: 'We could not read your GST certificate. Please upload a clearer photo or PDF.',
      });
    } else if (docExtraction.mismatches && docExtraction.mismatches.length > 0) {
      checks.push({
        id: 'chk_doc',
        category: 'gemini_document',
        status: 'fail',
        ruleId: 'COMP_GEMINI_DOC_MISMATCH',
        reasonCode: 'DOC_FORM_MISMATCH',
        reasonText: `Certificate details do not match your form: ${docExtraction.mismatches.join('; ')}`,
        fixHintCode: 'FIX_MATCH_DOC_FORM',
        fixHintText: 'Make sure legal name, GSTIN, and address on the form match the uploaded certificate.',
      });
    } else {
      checks.push({
        id: 'chk_doc',
        category: 'gemini_document',
        status: 'pass',
        ruleId: 'COMP_GEMINI_DOC_MATCH',
        reasonCode: 'DOC_EXTRACTION_CONSISTENT',
        reasonText: 'Uploaded certificate fields are readable and consistent with the submitted form.',
      });
    }
  } else if (!hasDocs) {
    checks.push({
      id: 'chk_doc',
      category: 'gemini_document',
      status: 'warn',
      ruleId: 'COMP_DOC_MISSING',
      reasonCode: 'NO_CERTIFICATE_UPLOADED',
      reasonText: 'No GST or incorporation certificate file uploaded yet.',
      fixHintText: 'Upload a clear GST or incorporation certificate photo/PDF to earn the Documents Checked badge.',
    });
  }

  const hasFail = checks.some((c) => c.status === 'fail');
  const trustTier: CompanyTrustTier = hasFail || duplicateBlocked ? 'registered' : 'system_checked';
  const verificationStatus: VerificationStatus =
    duplicateBlocked
      ? 'rejected'
      : hasFail
        ? 'requires_info'
        : 'system_checked';

  const decisionLog: GuardianDecisionLog = {
    id: `gdec_${Date.now()}`,
    targetType: 'company',
    targetId: input.companyId || `comp_${input.ownerUserId}`,
    actorId: 'guardian_verifier',
    decision: trustTier === 'system_checked' ? 'system_checked' : 'restricted_registered',
    ruleId: duplicateBlocked
      ? 'COMP_DUPLICATE_IDENTIFIER'
      : hasFail
        ? 'COMP_CHECK_FAILED'
        : 'COMP_SYSTEM_CHECK_PASSED',
    reason:
      trustTier === 'system_checked'
        ? 'Deterministic and document consistency checks passed; promoted to system_checked (not independently verified).'
        : 'One or more verification checks failed or blocked duplicate identifiers; restricted to registered tier.',
    reasonCode:
      trustTier === 'system_checked'
        ? 'SYSTEM_CHECKED_OK'
        : duplicateBlocked
          ? 'DUPLICATE_IDENTIFIER_BLOCKED'
          : 'VERIFICATION_CHECKS_FAILED',
    inputSummary: `legalName=${input.legalName}, gstin=${gstinClean || 'none'}, pan=${panClean || 'none'}`,
    modelId: docExtraction?.modelId || 'deterministic_rules_v1',
    reversible: true,
    timestamp: now,
  };

  return {
    trustTier,
    verificationStatus,
    checks,
    duplicateBlocked,
    domainEmailVerifiedBadge: emailEval.validFormat && emailEval.isCustomDomain,
    registryDisclaimer: REGISTRY_DISCLAIMER_TEXT,
    decisionLog,
  };
}

export function applyCompanyReportDowngrade(
  company: CompanyRecord,
  independentReporterCount: number,
  thresholdN = 3
): { updatedCompany: CompanyRecord; downgraded: boolean; decisionLog: GuardianDecisionLog } {
  const now = new Date().toISOString();
  const shouldDowngrade =
    independentReporterCount >= thresholdN && company.trustTier !== 'registered';

  const updatedCompany: CompanyRecord = shouldDowngrade
    ? {
        ...company,
        trustTier: 'registered',
        verificationStatus: 'under_review',
        reportCount: independentReporterCount,
        verificationNotes: `Downgraded to registered tier after ${independentReporterCount} independent reports.`,
        updatedAt: now,
      }
    : {
        ...company,
        reportCount: independentReporterCount,
        updatedAt: now,
      };

  const decisionLog: GuardianDecisionLog = {
    id: `gdec_rep_${Date.now()}`,
    targetType: 'company',
    targetId: company.id,
    actorId: 'guardian_trust',
    decision: shouldDowngrade ? 'downgraded' : 'needs_review',
    ruleId: 'COMP_REPORT_THRESHOLD',
    reason: shouldDowngrade
      ? `Company downgraded from ${company.trustTier} to registered after ${independentReporterCount} independent user reports.`
      : `Report logged (${independentReporterCount}/${thresholdN} threshold).`,
    reasonCode: shouldDowngrade ? 'COMPANY_DOWNGRADED_BY_REPORTS' : 'COMPANY_REPORT_RECORDED',
    inputSummary: `company=${company.id}, reporters=${independentReporterCount}`,
    modelId: 'deterministic_rules_v1',
    reversible: true,
    timestamp: now,
  };

  return { updatedCompany, downgraded: shouldDowngrade, decisionLog };
}

export interface CompanyPermissionProfile {
  trustTier: CompanyTrustTier;
  canPreviewReadOnly: boolean;
  canBrowseApproxListings: boolean;
  canSendInterestAndQuestions: boolean;
  canSubmitBids: boolean;
  maxActiveBids: number;
  remainingBids: number;
  bidRateLimitNote: string;
  bidDisclaimerBadge: string;
  canRevealIdentityOrContact: boolean;
  canEnterAgreementStage: boolean;
}

export function evaluateCompanyPermissions(
  company: CompanyRecord | null,
  activeBidCount = 0,
  ownerRiskAccepted = false
): CompanyPermissionProfile {
  const hasBasicProfile = Boolean(
    company && company.legalName.trim().length > 0 && (company.signatoryPhone?.trim() || company.businessEmail?.trim())
  );
  const tier: CompanyTrustTier = company?.trustTier || 'registered';

  if (tier === 'system_checked') {
    return {
      trustTier: 'system_checked',
      canPreviewReadOnly: true,
      canBrowseApproxListings: true,
      canSendInterestAndQuestions: true,
      canSubmitBids: true,
      maxActiveBids: 50,
      remainingBids: Math.max(0, 50 - activeBidCount),
      bidRateLimitNote: 'Documents checked by system · not independently verified.',
      bidDisclaimerBadge: 'Documents checked by system · not independently verified',
      canRevealIdentityOrContact: ownerRiskAccepted,
      canEnterAgreementStage: ownerRiskAccepted,
    };
  }

  // Frictionless onboarding: registered companies can browse approximate (~3km) listings and send offers
  // immediately once name + contact are entered, with an explicit unverified warning to landowners.
  return {
    trustTier: 'registered',
    canPreviewReadOnly: true,
    canBrowseApproxListings: hasBasicProfile,
    canSendInterestAndQuestions: hasBasicProfile,
    canSubmitBids: hasBasicProfile,
    maxActiveBids: 25,
    remainingBids: Math.max(0, 25 - activeBidCount),
    bidRateLimitNote: hasBasicProfile
      ? 'Unverified · Documents not checked (exact owner location and contact stay hidden until deal acceptance).'
      : 'Add company name and contact details to start sending offers.',
    bidDisclaimerBadge: 'Unverified · Documents not checked',
    canRevealIdentityOrContact: false,
    canEnterAgreementStage: ownerRiskAccepted,
  };
}

export function moderateContentDeterministic(
  targetType: ModerationAssessment['targetType'],
  text: string,
  priorStrikes = 0,
  geminiClassifier?: { riskScore: number; categories: string[]; reason?: string; modelId?: string } | null
): { assessment: ModerationAssessment; decisionLog: GuardianDecisionLog } {
  const now = new Date().toISOString();
  const pii = maskContactPII(text);
  const ruleMatch = detectAbuseAndScamPatterns(pii.maskedText);

  const combinedRisk = Math.max(
    ruleMatch.riskScore,
    geminiClassifier?.riskScore ?? 0
  );
  const categories = Array.from(
    new Set([
      ...ruleMatch.categories,
      ...(geminiClassifier?.categories || []),
      ...(pii.maskedCount > 0 ? ['pii_contact_masked'] : []),
    ])
  );

  const autoHide = combinedRisk >= 0.7;
  const nextStrikeCount = autoHide ? priorStrikes + 1 : priorStrikes;
  const rateLimited = nextStrikeCount >= 2;
  const temporarilyRestricted = nextStrikeCount >= 3;

  const moderationStatus: ModerationAssessment['moderationStatus'] = autoHide
    ? 'auto_hidden'
    : 'visible';

  const reasonCode = autoHide
    ? categories.includes('scam_advance_fee') || categories.includes('off_platform_payment')
      ? 'MOD_SCAM_PATTERN_HIDDEN'
      : categories.includes('abuse_harassment')
        ? 'MOD_ABUSE_HIDDEN'
        : 'MOD_RISK_THRESHOLD_HIDDEN'
    : pii.maskedCount > 0
      ? 'MOD_PII_MASKED'
      : 'MOD_CLEAN_ALLOWED';

  const reasonText = autoHide
    ? geminiClassifier?.reason ||
      'Automatically hidden due to potential scam, off-platform payment request, abuse, or spam pattern.'
    : pii.maskedCount > 0
      ? 'Phone numbers or emails were automatically masked from public text for your safety.'
      : 'Content passed automated moderation checks.';

  const ruleId =
    ruleMatch.matchedRules[0] ||
    (pii.maskedCount > 0 ? 'RULE_PII_MASK' : 'RULE_SAFETY_THRESHOLD');

  const modelId = geminiClassifier?.modelId || 'deterministic_rules_v1';

  const assessment: ModerationAssessment = {
    targetType,
    moderationStatus,
    riskScore: combinedRisk,
    categories,
    piiMaskedCount: pii.maskedCount,
    maskedText: pii.maskedText,
    reasonCode,
    reasonText,
    ruleId,
    modelId,
    strikeCount: nextStrikeCount,
    rateLimited,
    temporarilyRestricted,
  };

  const decisionLog: GuardianDecisionLog = {
    id: `gdec_mod_${Date.now()}`,
    targetType:
      targetType === 'produce_listing'
        ? 'produce_listing'
        : targetType === 'land_interest'
          ? 'land_interest'
          : targetType === 'parcel'
            ? 'parcel'
            : 'message',
    targetId: `${targetType}_${Date.now()}`,
    actorId: 'guardian_moderator',
    decision: autoHide
      ? 'auto_hidden'
      : pii.maskedCount > 0
        ? 'masked_pii'
        : 'allowed',
    ruleId,
    reason: reasonText,
    reasonCode,
    inputSummary: pii.maskedText.slice(0, 120),
    modelId,
    reversible: true,
    timestamp: now,
  };

  return { assessment, decisionLog };
}

export function processIndependentReports(
  targetType: 'parcel' | 'produce_listing' | 'land_interest' | 'message',
  targetId: string,
  reporterIds: string[],
  thresholdN = 3
): {
  uniqueReportCount: number;
  suspendedListing: boolean;
  accountSuspended: boolean;
  decisionLog: GuardianDecisionLog;
} {
  const unique = Array.from(new Set(reporterIds.filter(Boolean)));
  const suspendedListing = unique.length >= thresholdN;
  const now = new Date().toISOString();

  return {
    uniqueReportCount: unique.length,
    suspendedListing,
    accountSuspended: false, // N reports temporarily suspend the listing, NOT the account
    decisionLog: {
      id: `gdec_rpt_${Date.now()}`,
      targetType,
      targetId,
      actorId: 'guardian_reports',
      decision: suspendedListing ? 'suspended' : 'needs_review',
      ruleId: 'MOD_N_INDEPENDENT_REPORTS',
      reason: suspendedListing
        ? `Listing temporarily suspended after ${unique.length} independent reports (account stays active).`
        : `Report recorded (${unique.length}/${thresholdN} before automatic temporary suspension).`,
      reasonCode: suspendedListing ? 'LISTING_SUSPENDED_BY_REPORTS' : 'REPORT_RECORDED',
      inputSummary: `reporters=${unique.length}`,
      modelId: 'deterministic_rules_v1',
      reversible: true,
      timestamp: now,
    },
  };
}

export function buildDisputeEvidencePack(
  deal: PartnershipDeal,
  actorId: string
): {
  evidencePack: DisputeEvidencePack;
  decisionLog: GuardianDecisionLog;
} {
  const now = new Date().toISOString();
  const timeline = [...(deal.events || [])].sort((a, b) => a.timestamp.localeCompare(b.timestamp));

  const lines = [
    `VanaMitra Dispute Evidence Pack`,
    `Deal ID: ${deal.id}`,
    `Parcel: ${deal.parcelName} (${deal.areaAcres} acres)`,
    `Arrangement: ${deal.arrangementType} · ₹${deal.amountPerAcreInr.toLocaleString('en-IN')}/ac/yr · ${deal.durationMonths} months`,
    `Status: FROZEN (disputed) at ${now}`,
    `Parties: Owner=${deal.ownerId}, Partner=${deal.partnerLabel}`,
    `Timeline Events (${timeline.length}):`,
    ...timeline.map(
      (ev, i) => `  ${i + 1}. [${ev.timestamp}] ${ev.fromState} -> ${ev.toState} (${ev.actorId}): ${ev.note}`
    ),
    '',
    'Guidance: VanaMitra does not adjudicate land or monetary disputes. Seek assistance from:',
    '- Local Revenue / Tehsildar Office (land records & crop lease verification)',
    '- District Legal Services Authority (DLSA / Free Legal Aid)',
  ];

  const decisionId = `gdec_disp_${Date.now()}`;

  const evidencePack: DisputeEvidencePack = {
    packId: `evp_${Date.now()}`,
    dealId: deal.id,
    generatedAt: now,
    frozenAt: now,
    summaryText: lines.join('\n'),
    timeline,
    guidanceAuthorities: [
      {
        title: 'Local Revenue / Tehsildar Office',
        description: 'Official land record (RTC / Pahani / Khata) and local revenue mediation.',
        contactHint: 'Visit Taluk Tehsildar / Nadakacheri office with your parcel survey copy.',
      },
      {
        title: 'District Legal Services Authority (DLSA)',
        description: 'Free legal aid, Lok Adalat conciliation, and written agreement review.',
        contactHint: 'NALSA / DLSA Helpline: 15100',
      },
    ],
  };

  const decisionLog: GuardianDecisionLog = {
    id: decisionId,
    targetType: 'deal',
    targetId: deal.id,
    actorId: 'guardian_disputes',
    decision: 'dispute_frozen',
    ruleId: 'DEAL_DISPUTE_FREEZE',
    reason: 'Deal frozen on dispute; identical evidence pack generated from dealEvents for both parties.',
    reasonCode: 'DISPUTE_FROZEN_EVIDENCE_PACK',
    inputSummary: `deal=${deal.id}, actor=${actorId}, events=${timeline.length}`,
    modelId: 'deterministic_rules_v1',
    reversible: true,
    timestamp: now,
  };

  return { evidencePack, decisionLog };
}

export function isWithinFreshnessWindow(
  fetchedAtIso?: string,
  maxDays = 30,
  nowDate: Date = new Date()
): boolean {
  if (!fetchedAtIso) return false;
  const parsed = Date.parse(fetchedAtIso);
  if (!Number.isFinite(parsed)) return false;
  const diffMs = nowDate.getTime() - parsed;
  if (diffMs < 0) return true;
  const maxMs = maxDays * 24 * 60 * 60 * 1000;
  return diffMs < maxMs;
}

export interface CropDisplayPolicy {
  tier: 'ai_draft' | 'auto_checked' | 'needs_review';
  showNumericRanges: boolean;
  indicativeLabelRequired: boolean;
  qualitativeFallbackReason?: string;
}

export function getCropDisplayPolicy(crop: CropKnowledgeEntry): CropDisplayPolicy {
  const tier =
    crop.trustTier ||
    (crop.verificationStatus === 'auto_checked'
      ? 'auto_checked'
      : crop.verificationStatus === 'needs_review'
        ? 'needs_review'
        : 'ai_draft');

  const hasOfficialSource = Boolean(crop.sourceUrls?.some((s) => s.official));
  const showNumericRanges = tier === 'auto_checked' && hasOfficialSource;

  return {
    tier,
    showNumericRanges,
    indicativeLabelRequired: true,
    qualitativeFallbackReason: showNumericRanges
      ? undefined
      : 'Numeric cost/yield ranges hidden until matched with official ICAR/SAU/KVK sources. Follow qualitative practices and ask your local KVK.',
  };
}

export function triageExpertTicketDeterministic(
  topic: string,
  details: string
): {
  highRisk: boolean;
  riskCategory: 'pesticide_dose' | 'legal_lease' | 'money_payment' | 'general';
  requiresKvkHelpline: boolean;
  helplineInfo: string;
  ruleId: string;
} {
  const combined = `${topic} ${details}`.toLowerCase();
  if (/(pesticide|fungicide|herbicide|insecticide|spray|dose|dosage|ml\/l|gram|chemical|poison)/i.test(combined)) {
    return {
      highRisk: true,
      riskCategory: 'pesticide_dose',
      requiresKvkHelpline: true,
      helplineInfo:
        'High-risk pesticide/chemical topic: Follow exact approved CIB&RC label instructions, visit your local Krishi Vigyan Kendra (KVK), or call Kisan Call Centre 1800-180-1551.',
      ruleId: 'TICKET_HIGH_RISK_PESTICIDE',
    };
  }
  if (/(legal|dispute|court|stamp|lease|evict|ownership|registry|notice|lawyer)/i.test(combined)) {
    return {
      highRisk: true,
      riskCategory: 'legal_lease',
      requiresKvkHelpline: true,
      helplineInfo:
        'Legal/land tenure topic: Consult your Taluk Revenue Office or District Legal Services Authority (DLSA Helpline: 15100).',
      ruleId: 'TICKET_HIGH_RISK_LEGAL',
    };
  }
  if (/(payment|fraud|scam|money|upi|bank|refund|cheated|deposit)/i.test(combined)) {
    return {
      highRisk: true,
      riskCategory: 'money_payment',
      requiresKvkHelpline: true,
      helplineInfo:
        'Financial/payment safety topic: Never pay off-platform advance fees. Call Cyber/Financial Helpline 1930 or Kisan Call Centre 1800-180-1551.',
      ruleId: 'TICKET_HIGH_RISK_MONEY',
    };
  }
  return {
    highRisk: false,
    riskCategory: 'general',
    requiresKvkHelpline: false,
    helplineInfo: 'Kisan Call Centre (Toll-Free): 1800-180-1551 · Confirm with local KVK before heavy input spending.',
    ruleId: 'TICKET_STANDARD_AGRONOMY',
  };
}
