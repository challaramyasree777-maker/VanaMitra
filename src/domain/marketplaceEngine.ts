import {
  DealState,
  FarmerProfile,
  LandParcel,
  OrderState,
  TrafficLight,
  TrustSignal,
} from './types';
import { TranslatorFn } from './calculators';

const DEFAULT_MARKET_STRINGS: Record<string, string> = {
  'market.fit.reason.district': 'Located in your preferred district ({{district}}).',
  'market.fit.gap.district': 'Parcel is in {{district}}, {{state}} (check travel distance).',
  'market.fit.reason.crop': 'Matches your crop experience ({{crop}}).',
  'market.fit.reason.experience': '{{years}} years farming experience.',
  'market.fit.reason.labour': 'Available labour team ({{count}} workers).',
  'market.fit.reason.arrangement': 'Supports {{arrangement}} arrangement.',
  'market.fit.gap.arrangement': 'Owner prefers {{arrangements}}.',
};

function interpolate(tpl: string, params?: Record<string, string | number>): string {
  if (!params) return tpl;
  return tpl.replace(/\{\{(\w+)\}\}/g, (_, k) => String(params[k] ?? ''));
}

const defaultT: TranslatorFn = (key, params) => {
  const tpl = DEFAULT_MARKET_STRINGS[key] || key;
  return interpolate(tpl, params);
};

export interface FitScoreResult {
  score: number;
  trafficLight: TrafficLight;
  reasons: string[];
  gaps: string[];
}

export function computeLandFitScore(
  parcel: LandParcel,
  seeker: FarmerProfile,
  seekerDistrict?: string,
  t: TranslatorFn = defaultT,
  locDisplay?: {
    district?: string;
    state?: string;
    crop?: string;
  }
): FitScoreResult {
  let score = 45;
  const reasons: string[] = [];
  const gaps: string[] = [];

  const districtDisplay = locDisplay?.district || parcel.district;
  const stateDisplay = locDisplay?.state || parcel.state;
  const cropDisplay = locDisplay?.crop || parcel.currentCrop;
  const locArr = (arr: string) => {
    const k = `enum.arrangement.${arr}`;
    const v = t(k);
    return v === k ? arr.replace('_', ' ') : v;
  };

  if (seekerDistrict && parcel.district.toLowerCase() === seekerDistrict.toLowerCase()) {
    score += 20;
    reasons.push(t('market.fit.reason.district', { district: districtDisplay }));
  } else {
    gaps.push(t('market.fit.gap.district', { district: districtDisplay, state: stateDisplay }));
  }

  const cropMatch = seeker.preferredCrops.some(
    (c) => parcel.currentCrop.toLowerCase().includes(c.toLowerCase()) || c.toLowerCase().includes(parcel.currentCrop.toLowerCase())
  );
  if (cropMatch) {
    score += 15;
    reasons.push(t('market.fit.reason.crop', { crop: cropDisplay }));
  }

  if (seeker.experienceYears >= 3) {
    score += 10;
    reasons.push(t('market.fit.reason.experience', { years: seeker.experienceYears }));
  }

  if (seeker.labourTeamSize >= 2) {
    score += 5;
    reasons.push(t('market.fit.reason.labour', { count: seeker.labourTeamSize }));
  }

  if (!parcel.permittedArrangements || parcel.permittedArrangements.includes(seeker.preferredArrangement)) {
    score += 5;
    reasons.push(t('market.fit.reason.arrangement', { arrangement: locArr(seeker.preferredArrangement) }));
  } else {
    gaps.push(
      t('market.fit.gap.arrangement', {
        arrangements: parcel.permittedArrangements.map(locArr).join(', '),
      })
    );
  }

  const clamped = Math.max(10, Math.min(98, score));
  const trafficLight: TrafficLight = clamped >= 70 ? 'green' : clamped >= 50 ? 'amber' : 'red';
  return { score: clamped, trafficLight, reasons, gaps };
}

const DEAL_TRANSITIONS: Record<DealState, DealState[]> = {
  submitted: ['viewed', 'shortlisted', 'countered', 'rejected', 'expired', 'accepted_in_principle'],
  viewed: ['shortlisted', 'countered', 'rejected', 'expired', 'accepted_in_principle'],
  shortlisted: ['countered', 'rejected', 'expired', 'accepted_in_principle'],
  countered: ['shortlisted', 'rejected', 'expired', 'accepted_in_principle'],
  rejected: [],
  expired: [],
  accepted_in_principle: ['agreement_draft', 'disputed'],
  agreement_draft: ['under_review', 'disputed'],
  under_review: ['signed_offline_confirmed', 'agreement_draft', 'disputed'],
  signed_offline_confirmed: ['active', 'disputed'],
  active: ['completed', 'disputed'],
  completed: [],
  disputed: ['active', 'completed', 'rejected'],
};

export function canTransitionDealState(fromState: DealState, toState: DealState): boolean {
  return DEAL_TRANSITIONS[fromState]?.includes(toState) ?? false;
}

const ORDER_TRANSITIONS: Record<OrderState, OrderState[]> = {
  received: ['offer_accepted'],
  offer_accepted: ['quantity_confirmed'],
  quantity_confirmed: ['pickup_scheduled'],
  pickup_scheduled: ['dispatched'],
  dispatched: ['delivered'],
  delivered: ['payment_pending'],
  payment_pending: ['payment_confirmed'],
  payment_confirmed: ['completed'],
  completed: [],
};

export function canTransitionOrderState(fromState: OrderState, toState: OrderState): boolean {
  return ORDER_TRANSITIONS[fromState]?.includes(toState) ?? false;
}

export interface ConfirmedDealMetricInput {
  completedDeals: number;
  totalStartedDeals: number;
  onTimePayments: number;
  totalPayments: number;
  openDisputes: number;
  verifiedBadge: boolean;
  domainEmailVerifiedBadge: boolean;
}

export function computeTrustSignal(
  entityId: string,
  entityType: 'company' | 'farmer' | 'landowner',
  metrics: ConfirmedDealMetricInput
): TrustSignal {
  const insufficientHistory = metrics.completedDeals < 2 && metrics.totalPayments < 2;
  const completionRate =
    metrics.totalStartedDeals > 0
      ? Math.round((metrics.completedDeals / metrics.totalStartedDeals) * 100)
      : null;

  let paymentTimeliness: TrustSignal['paymentTimeliness'] = 'insufficient_history';
  if (!insufficientHistory && metrics.totalPayments > 0) {
    const ratio = metrics.onTimePayments / metrics.totalPayments;
    paymentTimeliness = ratio >= 0.85 ? 'green' : ratio >= 0.6 ? 'amber' : 'red';
  }

  return {
    entityId,
    entityType,
    verifiedBadge: metrics.verifiedBadge,
    domainEmailVerifiedBadge: metrics.domainEmailVerifiedBadge,
    completedDeals: metrics.completedDeals,
    contractCompletionRate: insufficientHistory ? null : completionRate,
    paymentTimeliness,
    disputeStatus: metrics.openDisputes > 0 ? 'open_review' : 'clear',
    insufficientHistory,
    computedAt: new Date().toISOString(),
  };
}
