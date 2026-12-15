import { AppMode, LanguageCode } from '../domain/types';
import { ACTION_CATALOGUE, NO_WORDS_BY_LANG, YES_WORDS_BY_LANG } from './actions';
import { ActionExecutionResult, ActionScopeMode, VoiceActionAvailability, VoiceActionSpec } from './types';
import { IS_DEMO_ENABLED } from '../shared/config/demoGuard';

export interface SearchActionsInput {
  query: string;
  mode: ActionScopeMode;
  ownedModes?: AppMode[];
  hasParcels?: boolean;
  companyVerified?: boolean;
  isAdmin?: boolean;
  online?: boolean;
  limit?: number;
}

export interface SearchActionMatch {
  action: VoiceActionSpec;
  score: number;
  matchedAlias?: string;
  availability: VoiceActionAvailability;
  belongsToOtherMode: boolean;
  suggestedMode?: AppMode;
}

const STOP_WORDS = new Set([
  'the',
  'a',
  'an',
  'to',
  'for',
  'my',
  'me',
  'i',
  'want',
  'please',
  'can',
  'you',
  'open',
  'show',
  'do',
  'in',
  'on',
  'of',
  'and',
  'how',
  'is',
  'what',
]);

function normalizeText(text: string): string {
  return (text || '')
    .toLowerCase()
    .replace(/[.,!?।|"'`~()\[\]{}:;]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenize(text: string): string[] {
  const norm = normalizeText(text);
  if (!norm) return [];
  return norm.split(' ').filter((w) => w.length >= 2 && !STOP_WORDS.has(w));
}

export function evaluateStaticAvailability(
  action: VoiceActionSpec,
  ctx: {
    mode: ActionScopeMode;
    ownedModes?: AppMode[];
    hasParcels?: boolean;
    companyVerified?: boolean;
    isAdmin?: boolean;
    online?: boolean;
  }
): VoiceActionAvailability {
  if (action.risk === 'voice_blocked') {
    return {
      available: false,
      reason: 'For your safety, this action cannot be completed by voice — please tap it directly on screen.',
      reasonKey: 'voice.voiceBlockedReason',
    };
  }
  if (action.requiresAdmin && !ctx.isAdmin) {
    return {
      available: false,
      reason: 'System Owner permission is required for the System Console.',
      reasonKey: 'guardian.systemOwnerRequiredTitle',
    };
  }
  if (action.requiresOnline && ctx.online === false) {
    return {
      available: false,
      reason: 'You are offline right now. Please reconnect to submit bids, orders, or payments.',
      reasonKey: 'voice.offlineBlockedReason',
    };
  }
  if (action.requiresParcel && !ctx.hasParcels) {
    return {
      available: false,
      reason: 'You need a farm parcel first before running this tool.',
      reasonKey: 'voice.needsParcelReason',
      fixActionId: 'farm.add_parcel',
      fixLabelKey: 'actions.addParcel',
    };
  }
  if (action.requiresVerifiedCompany && !ctx.companyVerified) {
    return {
      available: false,
      reason: 'Complete automated company verification checks first in Team & Verification.',
      reasonKey: 'companyRestrictedTitle',
      fixActionId: 'nav.company.verification',
      fixLabelKey: 'navTeamVerification',
    };
  }
  return { available: true };
}

export function searchActions(input: SearchActionsInput): SearchActionMatch[] {
  const qNorm = normalizeText(input.query);
  const qTokens = tokenize(input.query);
  const limit = input.limit ?? 5;

  const scored: SearchActionMatch[] = [];

  for (const action of ACTION_CATALOGUE) {
    let bestScore = 0;
    let matchedAlias: string | undefined;

    if (qNorm === action.id.toLowerCase()) {
      bestScore = 1.0;
      matchedAlias = action.id;
    }

    const allAliases: string[] = [
      action.defaultLabel,
      action.description,
      ...Object.values(action.aliases).flatMap((arr) => arr || []),
    ];

    for (const alias of allAliases) {
      const aNorm = normalizeText(alias);
      if (!aNorm || !qNorm) continue;

      if (qNorm === aNorm) {
        if (0.98 > bestScore) {
          bestScore = 0.98;
          matchedAlias = alias;
        }
        continue;
      }

      if (qNorm.includes(aNorm) && aNorm.length >= 4) {
        const s = Math.min(0.94, 0.72 + Math.min(aNorm.length, 24) / 100);
        if (s > bestScore) {
          bestScore = s;
          matchedAlias = alias;
        }
        continue;
      }

      if (aNorm.includes(qNorm) && qNorm.length >= 4) {
        const s = Math.min(0.88, 0.65 + qNorm.length / Math.max(aNorm.length, qNorm.length) * 0.2);
        if (s > bestScore) {
          bestScore = s;
          matchedAlias = alias;
        }
        continue;
      }

      const aTokens = tokenize(alias);
      if (qTokens.length > 0 && aTokens.length > 0) {
        let hits = 0;
        for (const qt of qTokens) {
          if (aTokens.some((at) => at === qt || (qt.length >= 4 && at.startsWith(qt)) || (at.length >= 4 && qt.startsWith(at)))) {
            hits += 1;
          }
        }
        if (hits > 0) {
          const unionCount = new Set([...qTokens, ...aTokens]).size;
          const jaccard = hits / Math.max(1, unionCount);
          const recall = hits / Math.max(1, qTokens.length);
          const s = Math.min(0.84, 0.35 + jaccard * 0.3 + recall * 0.25);
          if (s > bestScore) {
            bestScore = s;
            matchedAlias = alias;
          }
        }
      }
    }

    if (bestScore < 0.32) continue;

    const inCurrentMode = action.modes.includes(input.mode);
    const belongsToOtherMode = !inCurrentMode && action.modes.some((m) => m === 'farmer' || m === 'landowner' || m === 'company');
    const suggestedMode = belongsToOtherMode
      ? (action.modes.find((m): m is AppMode => m === 'farmer' || m === 'landowner' || m === 'company'))
      : undefined;

    // Slight boost for actions in the current mode and specific tool actions over generic nav tabs
    const specificityBoost = action.id.startsWith('nav.') ? 0 : 0.02;
    const finalScore = Number(Math.min(1, bestScore + (inCurrentMode ? 0.04 : 0) + specificityBoost).toFixed(3));
    const availability = evaluateStaticAvailability(action, input);

    scored.push({
      action,
      score: finalScore,
      matchedAlias,
      availability,
      belongsToOtherMode,
      suggestedMode,
    });
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit);
}

export function getLikelyHelpTasks(
  mode: ActionScopeMode,
  route: string,
  hasParcels: boolean,
  companyVerified: boolean
): VoiceActionSpec[] {
  let ids: string[];
  if (mode === 'onboarding') {
    ids = IS_DEMO_ENABLED
      ? ['onboarding.try_demo', 'onboarding.continue', 'app.set_language', 'app.call_helpline']
      : ['onboarding.continue', 'app.set_language', 'app.call_helpline', 'app.explain_screen'];
  } else if (mode === 'landowner') {
    ids = route.includes('/offers')
      ? ['owner.compare_bids', 'owner.accept_bid', 'nav.owner.messages', 'owner.run_land_audit']
      : ['owner.create_land_listing', 'owner.run_land_audit', 'owner.compare_bids', 'nav.owner.messages'];
  } else if (mode === 'company') {
    ids = !companyVerified
      ? ['nav.company.verification', 'company.submit_verification', 'nav.company.discover', 'app.call_helpline']
      : ['nav.company.discover', 'nav.company.procurement', 'nav.company.deals', 'nav.company.messages'];
  } else if (!hasParcels) {
    ids = ['nav.farmer.find_land', 'farm.add_parcel', 'market.open_mandi_prices', 'app.open_ask_mitra'];
  } else if (route.includes('/market')) {
    ids = ['market.open_mandi_prices', 'market.create_produce_listing', 'farm.open_cost_profit', 'app.open_ask_mitra'];
  } else if (route.includes('/farm')) {
    ids = ['farm.open_soil_check', 'farm.open_crop_advice', 'farm.open_diary', 'farm.open_disease_check'];
  } else {
    ids = ['farm.open_soil_check', 'farm.open_crop_advice', 'market.open_mandi_prices', 'farm.open_diary'];
  }

  return ids
    .map((id) => ACTION_CATALOGUE.find((a) => a.id === id))
    .filter((a): a is VoiceActionSpec => Boolean(a))
    .slice(0, 4);
}

export function matchesSpokenConfirmation(
  transcript: string,
  language: LanguageCode
): 'yes' | 'no' | 'unknown' {
  const norm = normalizeText(transcript);
  if (!norm) return 'unknown';

  const yesWords = new Set([
    ...(YES_WORDS_BY_LANG[language] || []),
    ...YES_WORDS_BY_LANG.en,
  ]);
  const noWords = new Set([
    ...(NO_WORDS_BY_LANG[language] || []),
    ...NO_WORDS_BY_LANG.en,
  ]);

  const tokens = norm.split(' ');
  const hasNo =
    noWords.has(norm) ||
    tokens.some((t) => noWords.has(t));
  if (hasNo) return 'no';

  const hasYes =
    yesWords.has(norm) ||
    tokens.some((t) => yesWords.has(t));
  if (hasYes) return 'yes';

  return 'unknown';
}

export interface ClientConfirmCheckInput {
  action: VoiceActionSpec;
  userTapConfirmed?: boolean;
  userTranscript?: string;
  userTranscriptLang?: LanguageCode;
  readBackText?: string;
}

/**
 * Strictly client-enforced confirmation gate.
 * Models can NEVER pass a flag to self-confirm; only a real UI tap (`userTapConfirmed: true`)
 * or an explicit yes/no word match inside the user's own speech transcript unlocks `confirm` actions.
 * `voice_blocked` actions are ALWAYS rejected via voice.
 */
export function evaluateConfirmGate(input: ClientConfirmCheckInput): ActionExecutionResult {
  const { action, userTapConfirmed, userTranscript, userTranscriptLang = 'en', readBackText } = input;

  if (action.risk === 'voice_blocked') {
    return {
      ok: false,
      status: 'voice_blocked',
      message: 'For security, this action cannot be completed by voice. Please tap the control directly on screen.',
      route: action.route,
    };
  }

  if (action.risk === 'confirm') {
    if (userTapConfirmed === true) {
      return {
        ok: true,
        status: 'executed',
        message: 'Confirmed by user tap.',
        route: action.route,
      };
    }
    if (userTranscript) {
      const verdict = matchesSpokenConfirmation(userTranscript, userTranscriptLang);
      if (verdict === 'yes') {
        return {
          ok: true,
          status: 'executed',
          message: 'Confirmed by user speech.',
          route: action.route,
        };
      }
      if (verdict === 'no') {
        return {
          ok: false,
          status: 'cancelled',
          message: 'Cancelled at your request.',
        };
      }
    }
    return {
      ok: false,
      status: 'needs_confirmation',
      message: 'Please confirm Yes or No before I perform this action.',
      readBackText,
      route: action.route,
    };
  }

  return {
    ok: true,
    status: 'executed',
    message: 'Safe action permitted.',
    route: action.route,
  };
}

const FORBIDDEN_VOICE_FIELD_PATTERNS = /otp|pin|password|passcode|secret|token|cvv/i;
const DOC_NUMBER_FIELD_PATTERNS = /gstin|cin|llpin|pan|udyam|aadhaar|survey|account|ifsc|mobile|phone/i;

export function assessVoiceFieldSafety(
  fieldId: string,
  declaredKind: 'text' | 'number' | 'select' | 'document_number' | 'sensitive'
): {
  allowed: boolean;
  requiresReadBack: boolean;
  reason?: string;
} {
  if (declaredKind === 'sensitive' || FORBIDDEN_VOICE_FIELD_PATTERNS.test(fieldId)) {
    return {
      allowed: false,
      requiresReadBack: false,
      reason: 'OTP, PIN, and password fields cannot be filled by voice for your safety. Please type it directly.',
    };
  }
  const requiresReadBack = declaredKind === 'document_number' || DOC_NUMBER_FIELD_PATTERNS.test(fieldId);
  return {
    allowed: true,
    requiresReadBack,
  };
}
