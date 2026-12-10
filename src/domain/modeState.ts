import {
  AppMode,
  CompanyRecord,
  CompanyTrustTier,
  LandParcel,
  LanguageCode,
  StartIntent,
  UserAccount,
} from './types';

export const ALLOWED_MODES: readonly AppMode[] = ['farmer', 'landowner', 'company'];

export function isValidAppMode(value: unknown): value is AppMode {
  return typeof value === 'string' && (ALLOWED_MODES as readonly string[]).includes(value);
}

export function startIntentToInitialMode(intent: StartIntent): AppMode {
  if (intent === 'own_land_not_farming') return 'landowner';
  if (intent === 'company') return 'company';
  return 'farmer';
}

export function detectBrowserLanguage(navigatorLang?: string): LanguageCode {
  if (!navigatorLang) return 'en';
  const base = navigatorLang.toLowerCase().split(/[-_]/)[0];
  const supported: LanguageCode[] = ['kn', 'hi', 'te', 'en', 'ta', 'mr', 'bn', 'ml'];
  return (supported as string[]).includes(base) ? (base as LanguageCode) : 'en';
}

export function getEffectiveFarmerUid(user: UserAccount | null): string | null {
  if (!user) return null;
  if (user.helpingFarmer?.uid) return user.helpingFarmer.uid;
  return user.uid;
}

export function getFarmerOperatedParcels(
  parcels: LandParcel[],
  user: UserAccount | null
): LandParcel[] {
  const effectiveUid = getEffectiveFarmerUid(user);
  if (!effectiveUid) return [];
  return parcels.filter((p) => p.operatorUid === effectiveUid);
}

export function getLandownerOwnedParcels(
  parcels: LandParcel[],
  user: UserAccount | null
): LandParcel[] {
  if (!user) return [];
  return parcels.filter((p) => p.ownerUid === user.uid || p.ownerId === user.uid);
}

export function hasOperatedParcels(parcels: LandParcel[], user: UserAccount | null): boolean {
  return getFarmerOperatedParcels(parcels, user).length > 0;
}

export function isCompanyVerifiedForUser(
  user: UserAccount | null,
  companies: CompanyRecord[]
): { verified: boolean; trustTier: CompanyTrustTier; company: CompanyRecord | null } {
  if (!user) return { verified: false, trustTier: 'registered', company: null };
  const owned = companies.find((c) => c.ownerUserId === user.uid) || null;
  if (!owned) return { verified: false, trustTier: 'registered', company: null };
  const tier: CompanyTrustTier =
    owned.trustTier || (owned.verificationStatus === 'system_checked' ? 'system_checked' : 'registered');
  const verified = tier === 'system_checked';
  return { verified, trustTier: tier, company: owned };
}

export interface OnboardingChecklistStep {
  id: string;
  title: string;
  description: string;
  route: string;
}

export function getFirstRunChecklist(
  intent: StartIntent,
  farmerHasParcel: boolean,
  t?: (key: string) => string
): OnboardingChecklistStep[] {
  const tr = (key: string, fallback: string) => {
    if (!t) return fallback;
    const res = t(key);
    return res === key ? fallback : res;
  };

  if (intent === 'farm_own_land') {
    return [
      {
        id: 'add_plot',
        title: farmerHasParcel
          ? tr('checklist.farmOwn.addPlotReview', 'Review your active farm plot')
          : tr('checklist.farmOwn.addPlotNew', 'Add your first farm plot'),
        description: tr('checklist.farmOwn.addPlotDesc', 'Save crop, soil type, and irrigation details privately.'),
        route: '/farmer/farm',
      },
      {
        id: 'check_soil',
        title: tr('checklist.farmOwn.checkSoil', 'Run a soil & crop check'),
        description: tr('checklist.farmOwn.checkSoilDesc', 'Inspect soil photo or Soil Health Card values.'),
        route: '/farmer/farm?tool=soil',
      },
      {
        id: 'compare_market',
        title: tr('checklist.farmOwn.compareMarket', 'Compare mandi & buyer prices'),
        description: tr('checklist.farmOwn.compareMarketDesc', 'Check today’s APMC rate vs company procurement.'),
        route: '/farmer/tools/mandi',
      },
    ];
  }
  if (intent === 'want_land') {
    return [
      {
        id: 'seeker_profile',
        title: tr('checklist.wantLand.seekerProfile', 'Set your farming experience & equipment'),
        description: tr('checklist.wantLand.seekerProfileDesc', 'Help landowners trust your cultivation profile.'),
        route: '/farmer/land-offers',
      },
      {
        id: 'browse_land',
        title: tr('checklist.wantLand.browseLand', 'Send an Interest Card on available land'),
        description: tr('checklist.wantLand.browseLandDesc', 'Apply individually or as a small farmer group.'),
        route: '/farmer/land-offers',
      },
      {
        id: 'post_wanted',
        title: tr('checklist.wantLand.postWanted', 'Publish a "Land Wanted" request'),
        description: tr('checklist.wantLand.postWantedDesc', 'Let landowners in your district find you.'),
        route: '/farmer/land-offers',
      },
    ];
  }
  if (intent === 'own_land_not_farming') {
    return [
      {
        id: 'review_parcel',
        title: tr('checklist.ownLand.reviewParcel', 'Set parcel visibility (Private by default)'),
        description: tr('checklist.ownLand.reviewParcelDesc', 'Choose Confidential or Public only when ready.'),
        route: '/landowner/land',
      },
      {
        id: 'run_audit',
        title: tr('checklist.ownLand.runAudit', 'Put my land on offer & view benchmark'),
        description: tr('checklist.ownLand.runAuditDesc', 'Preview exact vs approximate ~3 km views and typical lease rates.'),
        route: '/landowner/offer-wizard',
      },
      {
        id: 'check_offers',
        title: tr('checklist.ownLand.checkOffers', 'Review offers & agreement helper'),
        description: tr('checklist.ownLand.checkOffersDesc', 'Compare offers side-by-side safely.'),
        route: '/landowner/offers',
      },
    ];
  }
  return [
    {
      id: 'company_profile',
      title: tr('checklist.company.submitKyb', 'Complete company profile & optional document checks'),
      description: tr('checklist.company.submitKybDesc', 'Browse land immediately; GSTIN & certificate upgrade your badge.'),
      route: '/company/profile',
    },
    {
      id: 'discover_land',
      title: tr('checklist.company.discoverLand', 'Explore owner-permitted parcels'),
      description: tr('checklist.company.discoverLandDesc', 'View ~3 km approximate plots and send offers.'),
      route: '/company/find-land',
    },
    {
      id: 'company_orders',
      title: tr('checklist.company.awaitReview', 'Publish produce procurement rates'),
      description: tr('checklist.company.awaitReviewDesc', 'Connect directly with farmers in your target districts.'),
      route: '/company/orders',
    },
  ];
}

/**
 * Safely migrates any legacy stored UserAccount shape (roles[] / activeRole) into
 * the canonical one-account multi-mode shape (modes[] / activeMode / lastMode / startIntent).
 */
export function normalizeUserAccount(raw: unknown): UserAccount | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.uid !== 'string' || !obj.uid) return null;

  const legacyRoles = Array.isArray(obj.roles) ? obj.roles.map(String) : [];
  const rawModes = Array.isArray(obj.modes) ? obj.modes.filter(isValidAppMode) : [];

  const derivedModes = new Set<AppMode>(rawModes);
  let inferredAdmin = Boolean(obj.isAdmin);
  let inferredIntent: StartIntent =
    obj.startIntent === 'farm_own_land' ||
    obj.startIntent === 'want_land' ||
    obj.startIntent === 'own_land_not_farming' ||
    obj.startIntent === 'company'
      ? obj.startIntent
      : 'farm_own_land';

  for (const r of legacyRoles) {
    if (r === 'farmer_landed' || r === 'helper' || r === 'fpo_coordinator') derivedModes.add('farmer');
    if (r === 'farmer_landless') {
      derivedModes.add('farmer');
      inferredIntent = 'want_land';
    }
    if (r === 'landowner') derivedModes.add('landowner');
    if (r === 'company_member') derivedModes.add('company');
    if (r === 'admin') inferredAdmin = true;
  }

  if (derivedModes.size === 0) derivedModes.add('farmer');
  const modes = Array.from(derivedModes);

  const legacyActive = typeof obj.activeRole === 'string' ? obj.activeRole : '';
  let activeMode: AppMode = isValidAppMode(obj.activeMode) ? obj.activeMode : modes[0];
  if (!isValidAppMode(obj.activeMode)) {
    if (legacyActive === 'landowner' && modes.includes('landowner')) activeMode = 'landowner';
    else if (legacyActive === 'company_member' && modes.includes('company')) activeMode = 'company';
    else activeMode = modes[0];
  }

  const lastMode: AppMode = isValidAppMode(obj.lastMode) && modes.includes(obj.lastMode)
    ? obj.lastMode
    : activeMode;

  return {
    uid: obj.uid,
    name: typeof obj.name === 'string' && obj.name ? obj.name : 'VanaMitra User',
    phoneE164: typeof obj.phoneE164 === 'string' ? obj.phoneE164 : '+910000000000',
    preferredLanguage: (typeof obj.preferredLanguage === 'string' ? obj.preferredLanguage : 'en') as LanguageCode,
    dialectStyle: typeof obj.dialectStyle === 'string' ? obj.dialectStyle : undefined,
    state: typeof obj.state === 'string' ? obj.state : 'Karnataka',
    district: typeof obj.district === 'string' ? obj.district : 'Mandya',
    taluk: typeof obj.taluk === 'string' ? obj.taluk : 'Mandya',
    village: typeof obj.village === 'string' ? obj.village : 'Kothathi',
    modes,
    activeMode,
    lastMode,
    startIntent: inferredIntent,
    isAdmin: inferredAdmin,
    isOwner: Boolean(obj.isOwner) || inferredAdmin,
    firstRunChecklistDone: Array.isArray(obj.firstRunChecklistDone)
      ? obj.firstRunChecklistDone.map(String)
      : [],
    helpingFarmer:
      obj.helpingFarmer && typeof obj.helpingFarmer === 'object'
        ? (obj.helpingFarmer as UserAccount['helpingFarmer'])
        : null,
    consentAcceptedAt: typeof obj.consentAcceptedAt === 'string' ? obj.consentAcceptedAt : undefined,
    status:
      obj.status === 'suspended' || obj.status === 'deletion_requested'
        ? obj.status
        : 'active',
    isDemo: Boolean(obj.isDemo),
    createdAt: typeof obj.createdAt === 'string' ? obj.createdAt : new Date().toISOString(),
    updatedAt: typeof obj.updatedAt === 'string' ? obj.updatedAt : new Date().toISOString(),
  };
}
