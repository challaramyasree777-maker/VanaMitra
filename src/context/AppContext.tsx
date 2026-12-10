import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, User as FirebaseUser } from 'firebase/auth';
import { collection, doc, getDoc, getDocs, limit, query, setDoc, where } from 'firebase/firestore';
import i18n, { syncDocumentLanguageMetadata } from '../i18n';
import {
  AppMode,
  ArrangementType,
  BuyerProduceOffer,
  CompanyRecord,
  CompanyTeamMember,
  CropKnowledgeEntry,
  DataSourceHealthRecord,
  DealState,
  FarmerProfile,
  FpoGroup,
  GuardianDecisionLog,
  HelpingFarmerSession,
  JobRunRecord,
  LandAuditReport,
  LandBid,
  LandParcel,
  LanguageCode,
  MandiPriceAlert,
  MandiPriceSnapshot,
  ModerationStatus,
  OrderState,
  OwnerInboxMessage,
  ParcelPrivateDetail,
  ParcelVisibility,
  PartnershipDeal,
  ProcurementRate,
  ProcurementRequest,
  ProduceListing,
  ProduceOrder,
  SatelliteObservation,
  SoilAnalysis,
  StartIntent,
  TranslatedMessage,
  TrustSignal,
  UserAccount,
} from '../domain/types';
import {
  DEMO_BIDS,
  DEMO_COMPANIES,
  DEMO_DEALS,
  DEMO_FPO_GROUPS,
  DEMO_GUARDIAN_DECISIONS,
  DEMO_JOB_RUNS,
  DEMO_MANDI_PRICES,
  DEMO_MESSAGES,
  DEMO_ORDERS,
  DEMO_PARCELS,
  DEMO_PRIVATE_PARCELS,
  DEMO_PROCUREMENT_RATES,
  DEMO_PRODUCE_LISTINGS,
  DEMO_SATELLITE_OBSERVATIONS,
  DEMO_SOIL_ANALYSES,
  DEMO_TRUST_SIGNALS,
  DEMO_USERS,
  SEED_CROPS,
  SEED_KNOWLEDGE_DOCS,
  SEED_MSP_TABLE,
  SEED_SCHEMES,
  SEED_TERMINOLOGY,
} from '../domain/seedData';
import {
  REGISTRY_DISCLAIMER_TEXT,
  applyCompanyReportDowngrade,
  buildDisputeEvidencePack,
  evaluateCompanyPermissions,
  moderateContentDeterministic,
  processIndependentReports,
  runDeterministicCompanyChecks,
  triageExpertTicketDeterministic,
} from '../domain/guardianEngine';
import {
  detectBrowserLanguage,
  getEffectiveFarmerUid,
  getFarmerOperatedParcels,
  getLandownerOwnedParcels,
  hasOperatedParcels,
  isCompanyVerifiedForUser,
  normalizeUserAccount,
  startIntentToInitialMode,
} from '../domain/modeState';
import {
  evaluateRouteGuard,
  getDefaultRouteForMode,
  ParsedRoute,
  parseRoute,
  RouteGuardResult,
} from '../domain/routing';
import { canTransitionDealState, canTransitionOrderState, computeTrustSignal } from '../domain/marketplaceEngine';
import { encodeGeohash, roundCoordinatesForPrivacy } from '../domain/calculators';
import { sanitizeForDatabase } from '../domain/validators';
import {
  auth,
  completeMagicEmailLink,
  db,
  logoutFirebase,
  resetPasswordEmail,
  sendMagicEmailLink,
  signInWithEmailPass,
  signInWithGoogleAccount,
  signUpWithEmailPass,
} from '../services/firebaseClient';
import {
  listPendingDrafts,
  loadCachedSnapshot,
  markDraftSynced,
  queueOfflineDraft,
  saveCachedSnapshot,
} from '../services/offlineStore';
import {
  clearDemoSandbox,
  readDemoSandboxKey,
  writeDemoSandboxKey,
} from '../services/demoSandboxStore';
import { apiClient } from '../services/apiClient';
import { useOnlineStatus } from '../hooks/usePWA';

export interface FarmActivityItem {
  id: string;
  parcelId: string;
  ownerId: string;
  category: 'diary' | 'expense' | 'revenue';
  title: string;
  amountInr: number;
  date: string;
  notes: string;
  synced: boolean;
  isDemo?: boolean;
}

export interface CropHealthReportItem {
  id: string;
  parcelId: string;
  cropName: string;
  createdAt: string;
  symptomsSummary: string;
  possibilities: Array<{ name: string; confidence: number; reasoning: string }>;
  safeActions: string[];
  disclaimer: string;
  escalatedToExpert: boolean;
}

export interface ExpertTicketItem {
  id: string;
  createdBy: string;
  createdByName: string;
  parcelId?: string;
  topic: string;
  details: string;
  status: 'open' | 'answered' | 'resolved' | 'needs_review';
  expertReply?: string;
  autoAnswer?: string;
  autoSources?: Array<{ title: string; url: string }>;
  autoConfidence?: 'high' | 'medium' | 'low';
  requiresKvkHelpline?: boolean;
  helplineInfo?: string;
  decisionId?: string;
  createdAt: string;
}

export interface LandInterestProposal {
  id: string;
  parcelId: string;
  parcelName: string;
  seekerId: string;
  seekerName: string;
  arrangementType: ArrangementType;
  proposedDurationMonths: number;
  isGroupApplication: boolean;
  groupSize?: number;
  note: string;
  status: 'submitted' | 'viewed' | 'shortlisted' | 'accepted_in_principle' | 'declined';
  moderationStatus?: ModerationStatus;
  moderationDecisionId?: string;
  reportCount?: number;
  createdAt: string;
}

export interface LandWantedPost {
  id: string;
  seekerId: string;
  seekerName: string;
  district: string;
  state: string;
  preferredCrops: string[];
  minAcres: number;
  maxAcres: number;
  arrangementType: ArrangementType;
  caretakerAvailable: boolean;
  note: string;
  createdAt: string;
}

export interface NotificationItem {
  id: string;
  title: string;
  body: string;
  category: 'bid' | 'deal' | 'weather' | 'verification' | 'order' | 'system';
  createdAt: string;
  read: boolean;
}

export interface AdminAuditLogItem {
  id: string;
  actorId: string;
  action: string;
  targetId: string;
  note: string;
  createdAt: string;
}

export interface VisibilityLogItem {
  id: string;
  parcelId: string;
  parcelName: string;
  fromVisibility: ParcelVisibility;
  toVisibility: ParcelVisibility;
  changedAt: string;
}

export interface SaveErrorState {
  message: string;
  retryFn?: () => Promise<void>;
}

export type DemoUserKey =
  | 'demo_farmer_landed'
  | 'demo_farmer_landless'
  | 'demo_landowner'
  | 'demo_company_user'
  | 'demo_company_pending';

export interface AuthResolutionResult {
  status: 'existing_user' | 'needs_onboarding';
  uid: string;
  email?: string;
  displayName?: string;
  phoneNumber?: string;
  isAdmin?: boolean;
  isOwner?: boolean;
}

interface AppContextValue {
  user: UserAccount | null;
  firebaseUser: FirebaseUser | null;
  isOnline: boolean;
  lastDataUpdatedAt: string;
  language: LanguageCode;
  dialect: string;
  highContrast: boolean;
  lowDataMode: boolean;
  pinLocked: boolean;
  sharedPhonePin: string | null;

  // Routing & Modes
  currentPath: string;
  parsedRoute: ParsedRoute;
  routeGuard: RouteGuardResult;
  activeMode: AppMode;
  activeScreenLabel: string;
  farmerHasParcels: boolean;
  farmerOperatedParcels: LandParcel[];
  landownerOwnedParcels: LandParcel[];
  companyVerification: { verified: boolean; company: CompanyRecord | null };
  fromFarmReturnBanner: boolean;
  dismissFromFarmBanner: () => void;

  // UI Sheets & Global Controls
  modeSheetOpen: boolean;
  setModeSheetOpen: (open: boolean) => void;
  selectedParcelId: string;
  askMitraOpen: boolean;
  askMitraPrefill: string;
  pendingSyncCount: number;
  saveError: SaveErrorState | null;
  toastMessage: string | null;

  // Domain Collections
  parcels: LandParcel[];
  privateParcels: Record<string, ParcelPrivateDetail>;
  soilAnalyses: SoilAnalysis[];
  crops: CropKnowledgeEntry[];
  schemes: typeof SEED_SCHEMES;
  mspTable: typeof SEED_MSP_TABLE;
  terminology: typeof SEED_TERMINOLOGY;
  knowledgeDocs: typeof SEED_KNOWLEDGE_DOCS;
  mandiPrices: MandiPriceSnapshot[];
  procurementRates: ProcurementRate[];
  companies: CompanyRecord[];
  bids: LandBid[];
  deals: PartnershipDeal[];
  produceListings: ProduceListing[];
  orders: ProduceOrder[];
  messages: TranslatedMessage[];
  trustSignals: Record<string, TrustSignal>;
  landAudits: Record<string, LandAuditReport>;
  satelliteObs: Record<string, SatelliteObservation>;
  fpoGroups: FpoGroup[];
  activities: FarmActivityItem[];
  healthReports: CropHealthReportItem[];
  expertTickets: ExpertTicketItem[];
  landSeekerProfile: FarmerProfile;
  landProposals: LandInterestProposal[];
  landWantedPosts: LandWantedPost[];
  notifications: NotificationItem[];
  auditLogs: AdminAuditLogItem[];
  visibilityLogs: VisibilityLogItem[];
  guardianDecisions: GuardianDecisionLog[];
  jobRuns: JobRunRecord[];
  dataSources: DataSourceHealthRecord[];
  ownerInbox: OwnerInboxMessage[];
  systemTelemetry: {
    aiModels: {
      configured: boolean;
      textModel: string | null;
      ttsModel: string | null;
      liveModel: string | null;
      transcribeModel: string | null;
      lastCheckedAt: string | null;
      error: string | null;
    } | null;
    sharedStore: { persistent: boolean; mode: string; degradedWarning: string | null } | null;
    voiceUsage: { date: string; totalMinutesToday: number; dailyCapMinutes: number } | null;
  };
  suspendedTargets: Record<string, boolean>;
  mandiAlerts: MandiPriceAlert[];
  buyerOffers: BuyerProduceOffer[];
  procurementRequests: ProcurementRequest[];
  companyTeamMembers: CompanyTeamMember[];

  // Navigation & Preferences Actions
  navigate: (path: string, replace?: boolean) => void;
  setLanguage: (lang: LanguageCode) => void;
  setDialect: (dialect: string) => void;
  setHighContrast: (v: boolean) => void;
  setLowDataMode: (v: boolean) => void;
  setSelectedParcelId: (id: string) => void;
  openAskMitra: (prefill?: string) => void;
  closeAskMitra: () => void;
  clearSaveError: () => void;
  showToast: (msg: string) => void;

  // Auth, Mode, Helper & Security Actions
  enterDemoMode: (roleKey: DemoUserKey, chosenLang?: LanguageCode) => void;
  completeOnboardingUser: (profile: {
    uid: string;
    name: string;
    phoneE164: string;
    email?: string;
    companyLegalName?: string;
    companyEntityType?: string;
    startIntent: StartIntent;
    language: LanguageCode;
    state: string;
    district: string;
    taluk: string;
    village: string;
    helpingFarmer?: HelpingFarmerSession | null;
  }) => Promise<boolean>;
  signInWithGoogle: () => Promise<AuthResolutionResult>;
  signInWithEmailPassword: (email: string, password: string) => Promise<AuthResolutionResult>;
  signUpWithEmailPassword: (email: string, password: string) => Promise<AuthResolutionResult>;
  sendEmailSignInLink: (email: string) => Promise<void>;
  completeEmailLinkSignIn: (emailOverride?: string) => Promise<AuthResolutionResult>;
  sendPasswordReset: (email: string) => Promise<void>;
  signOutUser: () => Promise<void>;
  switchMode: (mode: AppMode, redirectPath?: string) => Promise<boolean>;
  addModeViaServer: (mode: AppMode, redirectPath?: string) => Promise<{ ok: boolean; error?: string }>;
  startHelpingFarmer: (session: HelpingFarmerSession) => void;
  exitHelpingFarmer: () => void;
  markChecklistStepDone: (stepId: string) => void;
  setPinLock: (pin: string | null) => void;
  unlockPin: (pin: string) => boolean;
  lockScreenNow: () => void;

  // Parcel & Cross-Mode Lifecycle Actions
  addParcel: (input: {
    name: string;
    state: string;
    district: string;
    taluk: string;
    village: string;
    areaAcres: number;
    lat: number;
    lng: number;
    soilType: string;
    waterSource: LandParcel['waterSource'];
    irrigationType: LandParcel['irrigationType'];
    ownershipStatus: LandParcel['ownershipStatus'];
    currentCrop: string;
    roadAccess: LandParcel['roadAccess'];
    surveyNumber: string;
  }) => Promise<boolean>;
  updateParcelVisibility: (parcelId: string, visibility: ParcelVisibility) => Promise<boolean>;
  leaseOutParcelToOwnerMode: (parcelId: string, leasedAreaAcres: number) => Promise<boolean>;
  farmOwnedParcelMyself: (parcelId: string) => Promise<boolean>;
  saveSoilAnalysis: (analysis: SoilAnalysis) => Promise<boolean>;
  logFarmActivity: (item: Omit<FarmActivityItem, 'id' | 'ownerId' | 'synced'>) => Promise<boolean>;
  syncOfflineDrafts: () => Promise<void>;
  saveHealthReport: (report: CropHealthReportItem) => Promise<boolean>;
  createExpertTicket: (topic: string, details: string, parcelId?: string) => Promise<boolean>;

  // Land Seeker Actions
  updateSeekerProfile: (profile: Partial<FarmerProfile>) => void;
  submitLandProposal: (
    proposal: Omit<LandInterestProposal, 'id' | 'seekerId' | 'seekerName' | 'status' | 'createdAt'>
  ) => Promise<boolean>;
  acceptLandProposal: (proposalId: string) => Promise<boolean>;
  createLandWantedPost: (
    post: Omit<LandWantedPost, 'id' | 'seekerId' | 'seekerName' | 'createdAt'>
  ) => Promise<boolean>;

  // Landowner & Deal Actions
  saveLandAudit: (audit: LandAuditReport) => void;
  submitBid: (bid: Omit<LandBid, 'id' | 'createdAt' | 'updatedAt' | 'versions'>) => Promise<boolean>;
  updateBidStatus: (
    bidId: string,
    nextStatus: LandBid['status'],
    counterAmountInr?: number,
    note?: string
  ) => Promise<boolean>;
  acceptBidToDeal: (bidId: string) => Promise<PartnershipDeal | null>;
  transitionDeal: (
    dealId: string,
    toState: DealState,
    note: string,
    updates?: Partial<PartnershipDeal>
  ) => Promise<boolean>;
  confirmOfflineSign: (dealId: string, party: 'owner' | 'partner') => Promise<boolean>;

  // Company, Market & Order Actions
  submitCompanyVerification: (
    company: Partial<CompanyRecord> & {
      legalName: string;
      entityType: string;
      documentTextExtract?: string;
      documentBase64?: string;
      documentMimeType?: string;
    }
  ) => Promise<{ ok: boolean; errors?: string[]; trustTier?: CompanyRecord['trustTier'] }>;
  publishProcurementRate: (rate: Omit<ProcurementRate, 'id'>) => Promise<boolean>;
  createProduceListing: (
    listing: Omit<ProduceListing, 'id' | 'sellerId' | 'sellerName' | 'status' | 'createdAt'>
  ) => Promise<boolean>;
  createProduceOrder: (
    listingId: string,
    quantityQuintals: number,
    agreedPricePerQuintalInr: number
  ) => Promise<ProduceOrder | null>;
  advanceProduceOrder: (orderId: string, toState: OrderState, extra?: Partial<ProduceOrder>) => Promise<boolean>;
  sendTranslatedMessage: (conversationId: string, text: string) => Promise<boolean>;
  addMandiAlert: (commodity: string, targetPriceInr: number) => void;
  removeMandiAlert: (alertId: string) => void;
  submitBuyerOffer: (
    listingId: string,
    quantityQuintals: number,
    offerPriceInrPerQuintal: number,
    note: string
  ) => Promise<boolean>;
  respondBuyerOffer: (offerId: string, decision: 'accepted' | 'rejected') => Promise<boolean>;
  publishProcurementRequest: (
    req: Omit<ProcurementRequest, 'id' | 'status' | 'createdAt'>
  ) => Promise<boolean>;
  inviteTeamMember: (member: Omit<CompanyTeamMember, 'id' | 'status' | 'addedAt'>) => void;
  toggleDealMilestone: (dealId: string, milestoneId: string) => void;

  // Guardian Governance Actions
  acceptCompanyRiskForDeal: (bidId: string) => Promise<boolean>;
  disputeDeal: (dealId: string) => Promise<PartnershipDeal | null>;
  submitContentReport: (
    targetType: 'company' | 'parcel' | 'produce_listing' | 'land_interest' | 'message',
    targetId: string,
    reason: string
  ) => Promise<{ suspendedListing?: boolean; downgraded?: boolean; uniqueReportCount: number }>;
  emergencySuspendRestore: (
    action: 'suspend' | 'restore',
    targetType: 'user' | 'parcel' | 'produce_listing',
    targetId: string,
    reason: string,
    typedConfirmation: string
  ) => Promise<{ ok: boolean; error?: string }>;
  refreshGovernanceSummary: () => Promise<void>;

  // Satellite & FPO Actions
  refreshSatelliteNdvi: (parcelId: string) => Promise<void>;
  registerFpoGroup: (group: Omit<FpoGroup, 'id' | 'coordinatorId' | 'status'>) => Promise<boolean>;

  markAllNotificationsRead: () => void;
  exportUserDataJson: () => string;
  requestAccountDeletion: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

const LS_USER_KEY = 'vanamitra_user_v2';
const LS_LEGACY_USER_KEY = 'vanamitra_user_v1';
const LS_LANG_KEY = 'vanamitra_lang_v1';
const LS_PIN_KEY = 'vanamitra_pin_v1';
const LS_CONTRAST_KEY = 'vanamitra_contrast_v1';
const LS_LOWDATA_KEY = 'vanamitra_lowdata_v1';

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const isOnline = useOnlineStatus();

  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [user, setUser] = useState<UserAccount | null>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const autostart = params.get('autostart');
      if (autostart === '1') return DEMO_USERS.demo_farmer_landed;
      if (autostart && autostart in DEMO_USERS) {
        return DEMO_USERS[autostart as DemoUserKey];
      }
      const savedV2 = localStorage.getItem(LS_USER_KEY);
      if (savedV2) return normalizeUserAccount(JSON.parse(savedV2));
      const savedLegacy = localStorage.getItem(LS_LEGACY_USER_KEY);
      if (savedLegacy) return normalizeUserAccount(JSON.parse(savedLegacy));
      return null;
    } catch {
      return null;
    }
  });

  const [language, setLanguageState] = useState<LanguageCode>(() => {
    if (user?.preferredLanguage) return user.preferredLanguage;
    const savedLang = localStorage.getItem(LS_LANG_KEY) as LanguageCode | null;
    if (savedLang) return savedLang;
    return detectBrowserLanguage(typeof navigator !== 'undefined' ? navigator.language : 'en');
  });

  const [dialect, setDialect] = useState<string>(() => user?.dialectStyle || 'Old Mysore Kannada');
  const [highContrast, setHighContrastState] = useState<boolean>(
    () => localStorage.getItem(LS_CONTRAST_KEY) === '1'
  );
  const [lowDataMode, setLowDataModeState] = useState<boolean>(
    () => localStorage.getItem(LS_LOWDATA_KEY) === '1'
  );
  const [sharedPhonePin, setSharedPhonePin] = useState<string | null>(
    () => localStorage.getItem(LS_PIN_KEY)
  );
  const [pinLocked, setPinLocked] = useState<boolean>(false);

  const [currentPath, setCurrentPath] = useState<string>(() => {
    if (typeof window === 'undefined') return '/farmer/home';
    const p = window.location.pathname;
    if (p === '/' || p === '') {
      if (user) {
        const compCheck = isCompanyVerifiedForUser(user, DEMO_COMPANIES);
        return getDefaultRouteForMode(user.lastMode || user.activeMode, compCheck.verified);
      }
      return '/farmer/home';
    }
    return `${p}${window.location.search || ''}`;
  });

  const [modeSheetOpen, setModeSheetOpen] = useState<boolean>(false);
  const [fromFarmReturnBanner, setFromFarmReturnBanner] = useState<boolean>(false);
  const [lastDataUpdatedAt, setLastDataUpdatedAt] = useState<string>(() => new Date().toISOString());
  const [selectedParcelId, setSelectedParcelId] = useState<string>(() => {
    if (user?.activeMode === 'landowner') return 'parcel_byahatti_02';
    return 'parcel_koppa_01';
  });
  const [askMitraOpen, setAskMitraOpen] = useState<boolean>(false);
  const [askMitraPrefill, setAskMitraPrefill] = useState<string>('');
  const [pendingSyncCount, setPendingSyncCount] = useState<number>(0);
  const [saveError, setSaveError] = useState<SaveErrorState | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Domain State
  const [parcels, setParcels] = useState<LandParcel[]>(DEMO_PARCELS);
  const [privateParcels, setPrivateParcels] = useState<Record<string, ParcelPrivateDetail>>(
    DEMO_PRIVATE_PARCELS
  );
  const [soilAnalyses, setSoilAnalyses] = useState<SoilAnalysis[]>(DEMO_SOIL_ANALYSES);
  const [crops, setCrops] = useState<CropKnowledgeEntry[]>(SEED_CROPS);
  const [schemes, setSchemes] = useState(SEED_SCHEMES);
  const [mspTable, setMspTable] = useState(SEED_MSP_TABLE);
  const [terminology, setTerminology] = useState(SEED_TERMINOLOGY);
  const [knowledgeDocs] = useState(SEED_KNOWLEDGE_DOCS);
  const [mandiPrices, setMandiPrices] = useState<MandiPriceSnapshot[]>(DEMO_MANDI_PRICES);
  const [procurementRates, setProcurementRates] = useState<ProcurementRate[]>(DEMO_PROCUREMENT_RATES);
  const [companies, setCompanies] = useState<CompanyRecord[]>(DEMO_COMPANIES);
  const [bids, setBids] = useState<LandBid[]>(DEMO_BIDS);
  const [deals, setDeals] = useState<PartnershipDeal[]>(DEMO_DEALS);
  const [produceListings, setProduceListings] = useState<ProduceListing[]>(DEMO_PRODUCE_LISTINGS);
  const [orders, setOrders] = useState<ProduceOrder[]>(DEMO_ORDERS);
  const [messages, setMessages] = useState<TranslatedMessage[]>(DEMO_MESSAGES);
  const [trustSignals, setTrustSignals] = useState<Record<string, TrustSignal>>(DEMO_TRUST_SIGNALS);
  const [landAudits, setLandAudits] = useState<Record<string, LandAuditReport>>({});
  const [satelliteObs, setSatelliteObs] = useState<Record<string, SatelliteObservation>>(
    DEMO_SATELLITE_OBSERVATIONS
  );
  const [fpoGroups, setFpoGroups] = useState<FpoGroup[]>(DEMO_FPO_GROUPS);

  const [activities, setActivities] = useState<FarmActivityItem[]>([
    {
      id: 'act_demo_1',
      parcelId: 'parcel_koppa_01',
      ownerId: 'demo_farmer_landed',
      category: 'expense',
      title: 'FYM Compost & Land Prep (DEMO)',
      amountInr: 4200,
      date: '2026-11-10',
      notes: '2 tractor loads before Ragi sowing',
      synced: true,
      isDemo: true,
    },
    {
      id: 'act_demo_2',
      parcelId: 'parcel_koppa_01',
      ownerId: 'demo_farmer_landed',
      category: 'diary',
      title: 'Intercrop sowing Ragi + Tur 8:2 (DEMO)',
      amountInr: 0,
      date: '2026-11-14',
      notes: 'Sown after 28 mm rain event',
      synced: true,
      isDemo: true,
    },
    {
      id: 'act_demo_3',
      parcelId: 'parcel_koppa_01',
      ownerId: 'demo_farmer_landed',
      category: 'revenue',
      title: 'Previous Groundnut harvest lot (DEMO)',
      amountInr: 48500,
      date: '2026-10-25',
      notes: '7.5 quintals sold at ₹6,466/qtl',
      synced: true,
      isDemo: true,
    },
  ]);

  const [healthReports, setHealthReports] = useState<CropHealthReportItem[]>([]);
  const [expertTickets, setExpertTickets] = useState<ExpertTicketItem[]>([
    {
      id: 'tkt_demo_1',
      createdBy: 'demo_farmer_landed',
      createdByName: 'Basavaraj Gowda (DEMO)',
      parcelId: 'parcel_koppa_01',
      topic: 'Ragi leaf tip yellowing check',
      details: 'Slight yellowing on older leaves after 4 days of cloudy weather.',
      status: 'open',
      createdAt: '2026-11-23T09:15:00Z',
    },
  ]);

  const [landSeekerProfile, setLandSeekerProfile] = useState<FarmerProfile>({
    userId: 'demo_farmer_landed',
    experienceYears: 7,
    preferredCrops: ['Finger Millet (Ragi)', 'Groundnut', 'Tur'],
    equipment: ['Power sprayer', 'Bullock pair / Cultivator'],
    labourTeamSize: 3,
    workingCapitalRange: '₹25,000 – ₹60,000',
    preferredRadiusKm: 35,
    preferredArrangement: 'crop_share',
    availableAsCaretaker: true,
    referencesNote: 'Member of Koppa Raitha Mitra group (DEMO)',
  });

  const [landProposals, setLandProposals] = useState<LandInterestProposal[]>([
    {
      id: 'prop_demo_1',
      parcelId: 'parcel_sira_03',
      parcelName: 'Sira Dryland Grove Plot (DEMO)',
      seekerId: 'demo_farmer_landless',
      seekerName: 'Ramesh Naik (DEMO)',
      arrangementType: 'crop_share',
      proposedDurationMonths: 12,
      isGroupApplication: false,
      note: 'Can cultivate Groundnut + Horse Gram with sprinkler maintenance.',
      status: 'shortlisted',
      createdAt: '2026-11-21T10:30:00Z',
    },
  ]);

  const [landWantedPosts, setLandWantedPosts] = useState<LandWantedPost[]>([
    {
      id: 'lw_demo_1',
      seekerId: 'demo_farmer_landless',
      seekerName: 'Ramesh Naik (DEMO)',
      district: 'Tumakuru',
      state: 'Karnataka',
      preferredCrops: ['Ragi', 'Groundnut', 'Tur'],
      minAcres: 2,
      maxAcres: 6,
      arrangementType: 'crop_share',
      caretakerAvailable: true,
      note: 'Looking for borewell/open-well parcel on 70:30 crop-share or cash lease.',
      createdAt: '2026-11-20T08:00:00Z',
    },
  ]);

  const [notifications, setNotifications] = useState<NotificationItem[]>([
    {
      id: 'notif_1',
      title: 'Confidential bid received on Byahatti Block',
      body: 'System-Checked Millet & Pulses Processor (not independently verified) submitted ₹22,000/acre proposal (DEMO DATA).',
      category: 'bid',
      createdAt: '2026-11-22T10:05:00Z',
      read: false,
    },
    {
      id: 'notif_2',
      title: 'Agreement draft awaiting review',
      body: 'Sira Dryland Grove Plot bilingual draft needs stamped local execution and both-party confirmation.',
      category: 'deal',
      createdAt: '2026-11-22T14:10:00Z',
      read: false,
    },
  ]);

  const [auditLogs, setAuditLogs] = useState<AdminAuditLogItem[]>([
    {
      id: 'aud_1',
      actorId: 'guardian_verifier',
      action: 'COMPANY_VERIFIED',
      targetId: 'comp_sahyadri_millet',
      note: 'Validated GSTIN 29AABCS1429B1ZQ & incorporation file (DEMO DATA).',
      createdAt: '2026-10-15T12:00:00Z',
    },
  ]);

  const [visibilityLogs, setVisibilityLogs] = useState<VisibilityLogItem[]>([]);
  const [guardianDecisions, setGuardianDecisions] = useState<GuardianDecisionLog[]>(DEMO_GUARDIAN_DECISIONS);
  const [jobRuns, setJobRuns] = useState<JobRunRecord[]>(DEMO_JOB_RUNS);
  const [dataSources, setDataSources] = useState<DataSourceHealthRecord[]>([]);
  const [ownerInbox, setOwnerInbox] = useState<OwnerInboxMessage[]>([]);
  const [systemTelemetry, setSystemTelemetry] = useState<AppContextValue['systemTelemetry']>({
    aiModels: null,
    sharedStore: null,
    voiceUsage: null,
  });
  const [suspendedTargets, setSuspendedTargets] = useState<Record<string, boolean>>({});
  const [reportedTargetActors, setReportedTargetActors] = useState<Record<string, string[]>>({});
  const [mandiAlerts, setMandiAlerts] = useState<MandiPriceAlert[]>([
    {
      id: 'malert_demo_1',
      commodity: 'Ragi (Finger Millet)',
      targetPriceInr: 4100,
      createdAt: '2026-11-24T08:00:00Z',
    },
  ]);
  const [buyerOffers, setBuyerOffers] = useState<BuyerProduceOffer[]>([
    {
      id: 'bof_demo_1',
      listingId: DEMO_PRODUCE_LISTINGS[0]?.id || 'prod_demo_1',
      crop: DEMO_PRODUCE_LISTINGS[0]?.crop || 'Finger Millet (Ragi)',
      buyerId: 'demo_company_user',
      buyerLabel: 'Sahyadri Millet Works (DEMO DATA)',
      quantityQuintals: 8,
      offerPriceInrPerQuintal: 4320,
      note: 'Moisture under 12%, farmgate weighing at Koppa.',
      status: 'pending',
      createdAt: '2026-11-24T10:15:00Z',
    },
  ]);
  const [procurementRequests, setProcurementRequests] = useState<ProcurementRequest[]>([
    {
      id: 'preq_demo_1',
      companyId: 'comp_sahyadri_millet',
      companyName: 'Sahyadri Millet Works (DEMO DATA)',
      crop: 'Finger Millet (Ragi)',
      quantityQuintals: 120,
      targetRateInrPerQuintal: 4350,
      district: 'Mandya',
      deliveryWindow: 'Dec 2026',
      status: 'open',
      createdAt: '2026-11-23T09:00:00Z',
    },
  ]);
  const [companyTeamMembers, setCompanyTeamMembers] = useState<CompanyTeamMember[]>([
    {
      id: 'tm_demo_1',
      companyId: 'comp_sahyadri_millet',
      name: 'Arvind Deshmukh',
      role: 'Procurement Lead (Signatory)',
      contact: '+919845000104',
      status: 'active',
      addedAt: '2026-10-15T12:00:00Z',
    },
  ]);

  const appendGuardianDecision = useCallback((log: GuardianDecisionLog) => {
    setGuardianDecisions((prev) => [log, ...prev]);
  }, []);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 4500);
  }, []);

  const navigate = useCallback((path: string, replace = false) => {
    const target = path.startsWith('/') ? path : `/${path}`;
    setCurrentPath(target);
    if (typeof window !== 'undefined') {
      const currentFull = `${window.location.pathname}${window.location.search || ''}`;
      if (replace) {
        window.history.replaceState(null, '', target);
      } else if (currentFull !== target) {
        window.history.pushState(null, '', target);
      }
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, []);

  // Browser back/forward button listener
  useEffect(() => {
    const onPopState = () => {
      const full = `${window.location.pathname || '/farmer/home'}${window.location.search || ''}`;
      setCurrentPath(full);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Sync <html lang> dynamically for Indic root sizing & accessibility
  useEffect(() => {
    document.documentElement.lang = language;
    localStorage.setItem(LS_LANG_KEY, language);
    i18n.changeLanguage(language);
  }, [language]);

  useEffect(() => {
    document.documentElement.classList.toggle('high-contrast', highContrast);
    localStorage.setItem(LS_CONTRAST_KEY, highContrast ? '1' : '0');
  }, [highContrast]);

  useEffect(() => {
    localStorage.setItem(LS_LOWDATA_KEY, lowDataMode ? '1' : '0');
  }, [lowDataMode]);

  const companyVerification = useMemo(
    () => isCompanyVerifiedForUser(user, companies),
    [companies, user]
  );

  // Sync initial URL when user is loaded at `/`
  useEffect(() => {
    if (!user) return;
    if (typeof window !== 'undefined' && (window.location.pathname === '/' || window.location.pathname === '')) {
      const def = getDefaultRouteForMode(user.lastMode || user.activeMode, companyVerification.verified);
      navigate(def, true);
    }
  }, [companyVerification.verified, navigate, user]);

  // Listen to Firebase Auth state
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      setFirebaseUser(fbUser);
      if (fbUser && !user?.isDemo) {
        try {
          const snap = await getDoc(doc(db, 'users', fbUser.uid));
          if (snap.exists()) {
            const acct = normalizeUserAccount(snap.data());
            if (acct) {
              setUser(acct);
              setLanguageState(acct.preferredLanguage);
              if (acct.dialectStyle) setDialect(acct.dialectStyle);
            }
          }
          const qOwner = query(collection(db, 'landParcels'), where('ownerId', '==', fbUser.uid), limit(25));
          const qOperator = query(
            collection(db, 'landParcels'),
            where('operatorUid', '==', fbUser.uid),
            limit(25)
          );
          const [pSnap, opSnap] = await Promise.all([getDocs(qOwner), getDocs(qOperator)]);
          const loaded = [...pSnap.docs, ...opSnap.docs].map((d) => d.data() as LandParcel);
          if (loaded.length > 0) {
            setParcels((prev) => {
              const ids = new Set(loaded.map((l) => l.id));
              return [...loaded, ...prev.filter((p) => !ids.has(p.id))];
            });
            setLastDataUpdatedAt(new Date().toISOString());
          }
        } catch (err) {
          console.warn('Firestore profile lookup skipped:', err);
        }
      }
    });
    return () => unsub();
  }, [user?.isDemo]);

  // Fetch initial Mandi prices (with offline IndexedDB snapshot fallback)
  useEffect(() => {
    let active = true;
    async function loadMandi() {
      const cached = await loadCachedSnapshot<MandiPriceSnapshot[]>('mandi_prices');
      if (cached?.data && active) {
        setMandiPrices(cached.data);
        if (cached.lastUpdated) setLastDataUpdatedAt(cached.lastUpdated);
      }
      if (!navigator.onLine) return;
      try {
        const res = await apiClient.fetchMandiPrices(user?.state || 'Karnataka');
        if (active && Array.isArray(res?.records) && res.records.length > 0) {
          setMandiPrices(res.records);
          const now = new Date().toISOString();
          setLastDataUpdatedAt(now);
          await saveCachedSnapshot('mandi_prices', res.records, res.source || 'data.gov.in');
        }
      } catch {
        // Retain cached/demo snapshot silently
      }
    }
    loadMandi();
    return () => {
      active = false;
    };
  }, [user?.state]);

  useEffect(() => {
    listPendingDrafts().then((d) => setPendingSyncCount(d.length));
  }, []);

  // Fetch connector health on mount & online transitions
  useEffect(() => {
    let active = true;
    async function loadSources() {
      if (!navigator.onLine) return;
      try {
        const res = await apiClient.fetchDataSources();
        if (active && Array.isArray(res?.sources)) {
          setDataSources(res.sources);
        }
      } catch {
        // Keep last known source state
      }
    }
    loadSources();
    return () => {
      active = false;
    };
  }, [isOnline]);

  // Hydrate Demo sandbox user from isolated IndexedDB when not signed into Firebase
  useEffect(() => {
    let active = true;
    if (!firebaseUser && (!user || user.isDemo)) {
      readDemoSandboxKey<UserAccount>('demo_user').then((saved) => {
        if (active && saved && saved.isDemo && !user) {
          setUser(saved);
          setLanguageState(saved.preferredLanguage);
        }
      });
    }
    return () => {
      active = false;
    };
  }, [firebaseUser, user]);

  const persistUserLocal = useCallback((acct: UserAccount | null) => {
    setUser(acct);
    if (!acct) {
      localStorage.removeItem(LS_USER_KEY);
      localStorage.removeItem(LS_LEGACY_USER_KEY);
      void clearDemoSandbox();
      return;
    }
    if (acct.isDemo) {
      void writeDemoSandboxKey('demo_user', acct);
      return;
    }
    localStorage.setItem(LS_USER_KEY, JSON.stringify(acct));
  }, []);

  const setLanguage = useCallback(
    (lang: LanguageCode) => {
      setLanguageState(lang);
      i18n.changeLanguage(lang);
      if (user) {
        const updated: UserAccount = {
          ...user,
          preferredLanguage: lang,
          updatedAt: new Date().toISOString(),
        };
        persistUserLocal(updated);
      }
    },
    [persistUserLocal, user]
  );

  const setHighContrast = useCallback((v: boolean) => setHighContrastState(v), []);
  const setLowDataMode = useCallback((v: boolean) => setLowDataModeState(v), []);

  const openAskMitra = useCallback((prefill = '') => {
    setAskMitraPrefill(prefill);
    setAskMitraOpen(true);
  }, []);

  const closeAskMitra = useCallback(() => setAskMitraOpen(false), []);
  const clearSaveError = useCallback(() => setSaveError(null), []);
  const dismissFromFarmBanner = useCallback(() => setFromFarmReturnBanner(false), []);

  const persistDoc = useCallback(
    async (
      colName: string,
      docId: string,
      data: Record<string, unknown>,
      retryFn?: () => Promise<void>
    ): Promise<boolean> => {
      const clean = sanitizeForDatabase(data);
      if (!firebaseUser || user?.isDemo) {
        await writeDemoSandboxKey(`${colName}_${docId}`, clean);
        setLastDataUpdatedAt(new Date().toISOString());
        return true;
      }
      if (!navigator.onLine) {
        setSaveError({
          message: 'You are offline. Cloud records require internet connection.',
          retryFn,
        });
        return false;
      }
      try {
        await setDoc(doc(db, colName, docId), clean, { merge: true });
        setSaveError(null);
        setLastDataUpdatedAt(new Date().toISOString());
        return true;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        setSaveError({
          message: `Could not save to cloud (${colName}): ${msg}. Your inputs have been preserved.`,
          retryFn,
        });
        return false;
      }
    },
    [firebaseUser, user?.isDemo]
  );

  const enterDemoMode = useCallback(
    (roleKey: DemoUserKey, chosenLang?: LanguageCode) => {
      const base = DEMO_USERS[roleKey];
      const acct: UserAccount = {
        ...base,
        preferredLanguage: chosenLang || base.preferredLanguage,
        isDemo: true,
      };
      persistUserLocal(acct);
      setLanguageState(acct.preferredLanguage);
      i18n.changeLanguage(acct.preferredLanguage);
      syncDocumentLanguageMetadata(acct.preferredLanguage);
      const compVerified = isCompanyVerifiedForUser(acct, companies).verified;
      const defaultPath = getDefaultRouteForMode(acct.activeMode, compVerified);
      if (acct.activeMode === 'landowner') {
        setSelectedParcelId('parcel_byahatti_02');
      } else {
        const operated = getFarmerOperatedParcels(parcels, acct);
        setSelectedParcelId(operated[0]?.id || '');
      }
      navigate(defaultPath);
      showToast(`Entered ${acct.name} (DEMO DATA).`);
    },
    [companies, navigate, parcels, persistUserLocal, showToast]
  );

  const completeOnboardingUser: AppContextValue['completeOnboardingUser'] = useCallback(
    async (profile) => {
      const now = new Date().toISOString();
      const activeFb = firebaseUser || auth.currentUser;
      const initialMode = startIntentToInitialMode(profile.startIntent);
      let isAdmin = false;
      let isOwner = false;
      if (activeFb) {
        try {
          const idToken = await activeFb.getIdToken();
          const resp = await fetch('/api/auth/resolve-session', {
            method: 'POST',
            headers: { Authorization: `Bearer ${idToken}` },
          });
          if (resp.ok) {
            const data = await resp.json();
            isAdmin = Boolean(data.isAdmin);
            isOwner = Boolean(data.isOwner || data.isAdmin);
          }
        } catch {
          // Non-fatal
        }
      }

      const acct: UserAccount = {
        uid: activeFb?.uid || profile.uid,
        name: profile.name,
        phoneE164: profile.phoneE164,
        email: profile.email || activeFb?.email || undefined,
        preferredLanguage: profile.language,
        dialectStyle: dialect,
        state: profile.state,
        district: profile.district,
        taluk: profile.taluk,
        village: profile.village,
        modes: [initialMode],
        activeMode: initialMode,
        lastMode: initialMode,
        startIntent: profile.startIntent,
        isAdmin: isOwner || isAdmin,
        isOwner,
        firstRunChecklistDone: [],
        helpingFarmer: profile.helpingFarmer || null,
        consentAcceptedAt: now,
        status: 'active',
        isDemo: !activeFb,
        createdAt: now,
        updatedAt: now,
      };

      const payload = sanitizeForDatabase({
        uid: acct.uid,
        name: acct.name,
        phoneE164: acct.phoneE164,
        email: acct.email,
        preferredLanguage: acct.preferredLanguage,
        dialectStyle: acct.dialectStyle,
        state: acct.state,
        district: acct.district,
        taluk: acct.taluk,
        village: acct.village,
        modes: acct.modes,
        activeMode: acct.activeMode,
        lastMode: acct.lastMode,
        startIntent: acct.startIntent,
        isAdmin: false,
        isOwner: false,
        firstRunChecklistDone: [],
        consentAcceptedAt: acct.consentAcceptedAt,
        status: acct.status,
        createdAt: acct.createdAt,
        updatedAt: acct.updatedAt,
      });

      if (activeFb) {
        try {
          await setDoc(doc(db, 'users', acct.uid), payload, { merge: true });
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          setSaveError({ message: `Could not save user profile: ${msg}` });
          return false;
        }
      }

      if (profile.startIntent === 'company') {
        const companyId = `comp_${acct.uid}`;
        const legalName = profile.companyLegalName?.trim() || acct.name;
        const businessEmail = profile.email || activeFb?.email || '';
        const newComp: CompanyRecord = {
          id: companyId,
          ownerUserId: acct.uid,
          legalName,
          tradeName: legalName,
          entityType: profile.companyEntityType || 'Private Limited',
          businessEmail,
          domainEmailVerified: Boolean(activeFb?.emailVerified),
          signatoryPhone: acct.phoneE164,
          signatoryName: acct.name,
          signatoryDesignation: 'Director / Signatory',
          registeredAddress: `${acct.village}, ${acct.district}, ${acct.state}`,
          trustTier: 'registered',
          verificationStatus: 'not_submitted',
          checks: [],
          registryDisclaimer: REGISTRY_DISCLAIMER_TEXT,
          operatingRegions: [acct.district, acct.state],
          activities: [],
          cropsOfInterest: [],
          acreageRange: '10-100 ac',
          budgetRangeInr: '₹10L - ₹50L',
          documents: [],
          createdAt: now,
          updatedAt: now,
        };
        setCompanies((prev) => [newComp, ...prev.filter((c) => c.id !== companyId)]);
        if (activeFb) {
          const compPayload = sanitizeForDatabase({
            id: newComp.id,
            legalName: newComp.legalName,
            tradeName: newComp.tradeName,
            entityType: newComp.entityType,
            businessEmail: newComp.businessEmail,
            domainEmailVerified: newComp.domainEmailVerified,
            trustTier: 'registered',
            verificationStatus: 'not_submitted',
            registryDisclaimer: newComp.registryDisclaimer,
            ownerUserId: acct.uid,
            signatoryName: newComp.signatoryName,
            signatoryDesignation: newComp.signatoryDesignation,
            registeredAddress: newComp.registeredAddress,
            operatingRegions: newComp.operatingRegions,
            activities: [],
            cropsOfInterest: [],
            acreageRange: newComp.acreageRange,
            budgetRangeInr: newComp.budgetRangeInr,
            documents: [],
            createdAt: now,
            updatedAt: now,
          });
          try {
            await setDoc(doc(db, 'companies', companyId), compPayload, { merge: true });
          } catch {
            // Local state preserved even if offline/retried later
          }
        }
      }

      persistUserLocal(acct);
      setLanguageState(acct.preferredLanguage);
      i18n.changeLanguage(acct.preferredLanguage);
      syncDocumentLanguageMetadata(acct.preferredLanguage);
      if (profile.startIntent === 'want_land') {
        setSelectedParcelId('');
      }
      const route = getDefaultRouteForMode(initialMode, false);
      navigate(route);
      showToast('Welcome to VanaMitra!');
      return true;
    },
    [dialect, firebaseUser, navigate, persistUserLocal, showToast]
  );

  const finalizeFirebaseSignIn = useCallback(
    async (fb: FirebaseUser): Promise<AuthResolutionResult> => {
      setFirebaseUser(fb);
      let isAdmin = false;
      let isOwner = false;
      try {
        const idToken = await fb.getIdToken();
        const resp = await fetch('/api/auth/resolve-session', {
          method: 'POST',
          headers: { Authorization: `Bearer ${idToken}` },
        });
        if (resp.ok) {
          const data = await resp.json();
          isAdmin = Boolean(data.isAdmin);
          isOwner = Boolean(data.isOwner || data.isAdmin);
        }
      } catch {
        // Fallback handled on server
      }

      try {
        const snap = await getDoc(doc(db, 'users', fb.uid));
        if (snap.exists()) {
          const existingAcct = normalizeUserAccount(snap.data());
          if (existingAcct) {
            const hydrated: UserAccount = {
              ...existingAcct,
              email: existingAcct.email || fb.email || undefined,
              isAdmin: Boolean(existingAcct.isAdmin || isAdmin || isOwner),
              isOwner: Boolean(existingAcct.isOwner || isOwner),
              isDemo: false,
            };
            persistUserLocal(hydrated);
            setLanguageState(hydrated.preferredLanguage);
            i18n.changeLanguage(hydrated.preferredLanguage);
            syncDocumentLanguageMetadata(hydrated.preferredLanguage);
            const compVerified = isCompanyVerifiedForUser(hydrated, companies).verified;
            navigate(getDefaultRouteForMode(hydrated.lastMode || hydrated.activeMode, compVerified));
            showToast(
              hydrated.isOwner || hydrated.isAdmin
                ? 'Signed in as System Owner (open Me → System Console).'
                : `Welcome back, ${hydrated.name}!`
            );
            return {
              status: 'existing_user',
              uid: fb.uid,
              email: fb.email || undefined,
              displayName: hydrated.name,
              phoneNumber: hydrated.phoneE164,
              isAdmin: hydrated.isAdmin,
              isOwner: hydrated.isOwner,
            };
          }
        }
      } catch {
        // Continue to onboarding step
      }

      return {
        status: 'needs_onboarding',
        uid: fb.uid,
        email: fb.email || undefined,
        displayName: fb.displayName || undefined,
        phoneNumber: fb.phoneNumber || undefined,
        isAdmin,
        isOwner,
      };
    },
    [companies, navigate, persistUserLocal, showToast]
  );

  const signInWithGoogle = useCallback(async (): Promise<AuthResolutionResult> => {
    const cred = await signInWithGoogleAccount();
    return finalizeFirebaseSignIn(cred.user);
  }, [finalizeFirebaseSignIn]);

  const signInWithEmailPassword = useCallback(
    async (email: string, password: string): Promise<AuthResolutionResult> => {
      const cred = await signInWithEmailPass(email, password);
      return finalizeFirebaseSignIn(cred.user);
    },
    [finalizeFirebaseSignIn]
  );

  const signUpWithEmailPassword = useCallback(
    async (email: string, password: string): Promise<AuthResolutionResult> => {
      const cred = await signUpWithEmailPass(email, password);
      return finalizeFirebaseSignIn(cred.user);
    },
    [finalizeFirebaseSignIn]
  );

  const sendEmailSignInLink = useCallback(async (email: string) => {
    await sendMagicEmailLink(email);
  }, []);

  const completeEmailLinkSignIn = useCallback(
    async (emailOverride?: string): Promise<AuthResolutionResult> => {
      const cred = await completeMagicEmailLink(emailOverride);
      return finalizeFirebaseSignIn(cred.user);
    },
    [finalizeFirebaseSignIn]
  );

  const sendPasswordReset = useCallback(async (email: string) => {
    await resetPasswordEmail(email);
  }, []);

  const signOutUser = useCallback(async () => {
    try {
      await logoutFirebase();
    } catch {
      // Ignore for demo sessions
    }
    persistUserLocal(null);
    setPinLocked(false);
    setFromFarmReturnBanner(false);
    navigate('/farmer/home', true);
  }, [navigate, persistUserLocal]);

  const addModeViaServer = useCallback(
    async (mode: AppMode, redirectPath?: string): Promise<{ ok: boolean; error?: string }> => {
      if (!user) return { ok: false, error: 'Sign in required.' };
      try {
        let auditEntry: { id: string; actorUid: string; action: string; createdAt: string } | null = null;
        if (firebaseUser && !user.isDemo) {
          const res = await apiClient.addMode(mode);
          auditEntry = res.auditEntry || null;
        }
        const modes = user.modes.includes(mode) ? user.modes : [...user.modes, mode];
        const updated: UserAccount = {
          ...user,
          modes,
          activeMode: mode,
          lastMode: mode,
          updatedAt: new Date().toISOString(),
        };
        persistUserLocal(updated);
        if (auditEntry) {
          setAuditLogs((prev) => [
            {
              id: auditEntry.id,
              actorId: auditEntry.actorUid,
              action: auditEntry.action,
              targetId: mode,
              note: `Added ${mode} mode via verified server route.`,
              createdAt: auditEntry.createdAt,
            },
            ...prev,
          ]);
        }
        const compVerified = isCompanyVerifiedForUser(updated, companies).verified;
        navigate(redirectPath || getDefaultRouteForMode(mode, compVerified));
        if (mode === 'landowner') {
          const owned = getLandownerOwnedParcels(parcels, updated);
          if (owned[0]) setSelectedParcelId(owned[0].id);
        } else if (mode === 'farmer') {
          const operated = getFarmerOperatedParcels(parcels, updated);
          if (operated[0]) setSelectedParcelId(operated[0].id);
        }
        showToast(
          mode === 'company' && !compVerified
            ? 'Company mode added (Unverified · Documents not checked until optional checks pass).'
            : `Added & opened ${mode} mode.`
        );
        return { ok: true };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Failed to add mode.';
        setSaveError({ message: msg });
        return { ok: false, error: msg };
      }
    },
    [companies, firebaseUser, navigate, parcels, persistUserLocal, showToast, user]
  );

  const switchMode = useCallback(
    async (mode: AppMode, redirectPath?: string): Promise<boolean> => {
      if (!user) return false;
      if (!user.modes.includes(mode)) {
        const added = await addModeViaServer(mode, redirectPath);
        return added.ok;
      }
      const now = new Date().toISOString();
      const updated: UserAccount = {
        ...user,
        activeMode: mode,
        lastMode: mode,
        updatedAt: now,
      };
      if (firebaseUser && !user.isDemo) {
        await persistDoc('users', user.uid, {
          uid: user.uid,
          name: user.name,
          preferredLanguage: user.preferredLanguage,
          modes: user.modes,
          activeMode: mode,
          lastMode: mode,
          status: user.status,
          updatedAt: now,
        });
      }
      persistUserLocal(updated);
      const compVerified = isCompanyVerifiedForUser(updated, companies).verified;
      navigate(redirectPath || getDefaultRouteForMode(mode, compVerified));
      if (mode === 'landowner') {
        const owned = getLandownerOwnedParcels(parcels, updated);
        if (owned[0]) setSelectedParcelId(owned[0].id);
      } else if (mode === 'farmer') {
        const operated = getFarmerOperatedParcels(parcels, updated);
        setSelectedParcelId(operated[0]?.id || '');
      }
      return true;
    },
    [addModeViaServer, companies, firebaseUser, navigate, parcels, persistDoc, persistUserLocal, user]
  );

  const startHelpingFarmer = useCallback(
    (session: HelpingFarmerSession) => {
      if (!user) return;
      const updated: UserAccount = {
        ...user,
        helpingFarmer: session,
        activeMode: 'farmer',
        lastMode: 'farmer',
        updatedAt: new Date().toISOString(),
      };
      persistUserLocal(updated);
      const operated = getFarmerOperatedParcels(parcels, updated);
      setSelectedParcelId(operated[0]?.id || '');
      navigate('/farmer/home');
      showToast(`Helper Mode active for ${session.name}.`);
    },
    [navigate, parcels, persistUserLocal, showToast, user]
  );

  const exitHelpingFarmer = useCallback(() => {
    if (!user) return;
    const updated: UserAccount = {
      ...user,
      helpingFarmer: null,
      updatedAt: new Date().toISOString(),
    };
    persistUserLocal(updated);
    const operated = getFarmerOperatedParcels(parcels, updated);
    setSelectedParcelId(operated[0]?.id || '');
    navigate(getDefaultRouteForMode(updated.activeMode, companyVerification.verified));
    showToast('Exited Helper Mode.');
  }, [companyVerification.verified, navigate, parcels, persistUserLocal, showToast, user]);

  const markChecklistStepDone = useCallback(
    (stepId: string) => {
      if (!user) return;
      const existing = user.firstRunChecklistDone || [];
      if (existing.includes(stepId)) return;
      const updated: UserAccount = {
        ...user,
        firstRunChecklistDone: [...existing, stepId],
        updatedAt: new Date().toISOString(),
      };
      persistUserLocal(updated);
    },
    [persistUserLocal, user]
  );

  const setPinLock = useCallback((pin: string | null) => {
    setSharedPhonePin(pin);
    if (pin) {
      localStorage.setItem(LS_PIN_KEY, pin);
    } else {
      localStorage.removeItem(LS_PIN_KEY);
      setPinLocked(false);
    }
  }, []);

  const unlockPin = useCallback(
    (pin: string) => {
      if (!sharedPhonePin || pin === sharedPhonePin) {
        setPinLocked(false);
        return true;
      }
      return false;
    },
    [sharedPhonePin]
  );

  const lockScreenNow = useCallback(() => {
    if (sharedPhonePin) setPinLocked(true);
  }, [sharedPhonePin]);

  const addParcel: AppContextValue['addParcel'] = useCallback(
    async (input) => {
      const ownerUid = user?.uid || 'demo_farmer_landed';
      const effectiveFarmerUid = getEffectiveFarmerUid(user) || ownerUid;
      const operatorUid =
        user?.activeMode === 'farmer' || input.ownershipStatus === 'leased_in'
          ? effectiveFarmerUid
          : null;
      const id = `parcel_${Date.now()}`;
      const { approxLat, approxLng } = roundCoordinatesForPrivacy(input.lat, input.lng);
      const geohash = encodeGeohash(approxLat, approxLng, 6);
      const now = new Date().toISOString();

      const parcel: LandParcel = {
        id,
        ownerUid,
        ownerId: ownerUid,
        operatorUid,
        usage: operatorUid ? 'self_cultivated' : 'idle',
        name: input.name,
        state: input.state,
        district: input.district,
        taluk: input.taluk,
        village: input.village,
        areaAcres: input.areaAcres,
        approxLat,
        approxLng,
        geohash,
        soilType: input.soilType,
        waterSource: input.waterSource,
        irrigationType: input.irrigationType,
        ownershipStatus: input.ownershipStatus,
        visibility: 'private',
        currentCrop: input.currentCrop,
        previousCrops: [],
        roadAccess: input.roadAccess,
        isDemo: user?.isDemo,
        updatedAt: now,
      };

      const privateDetail: ParcelPrivateDetail = {
        parcelId: id,
        ownerId: ownerUid,
        surveyNumber: input.surveyNumber,
        exactLat: input.lat,
        exactLng: input.lng,
        documentStatus: 'none',
      };

      if (firebaseUser) {
        const okPublic = await persistDoc('landParcels', id, {
          id: parcel.id,
          ownerUid: parcel.ownerUid,
          ownerId: parcel.ownerId,
          operatorUid: parcel.operatorUid ?? null,
          usage: parcel.usage,
          name: parcel.name,
          state: parcel.state,
          district: parcel.district,
          taluk: parcel.taluk,
          village: parcel.village,
          areaAcres: parcel.areaAcres,
          approxLat: parcel.approxLat,
          approxLng: parcel.approxLng,
          geohash: parcel.geohash,
          soilType: parcel.soilType,
          waterSource: parcel.waterSource,
          irrigationType: parcel.irrigationType,
          ownershipStatus: parcel.ownershipStatus,
          visibility: parcel.visibility,
          currentCrop: parcel.currentCrop,
          roadAccess: parcel.roadAccess,
          updatedAt: parcel.updatedAt,
        });
        if (!okPublic) return false;
        const okPriv = await persistDoc('parcelPrivateDetails', id, {
          parcelId: id,
          ownerId: ownerUid,
          surveyNumber: input.surveyNumber,
          exactLat: input.lat,
          exactLng: input.lng,
          updatedAt: now,
        });
        if (!okPriv) return false;
      }

      setParcels((prev) => [parcel, ...prev]);
      setPrivateParcels((prev) => ({ ...prev, [id]: privateDetail }));
      setSelectedParcelId(id);
      markChecklistStepDone('add_plot');
      showToast(`Saved parcel "${parcel.name}" (Visibility: Private).`);
      return true;
    },
    [firebaseUser, markChecklistStepDone, persistDoc, showToast, user]
  );

  const updateParcelVisibility = useCallback(
    async (parcelId: string, visibility: ParcelVisibility): Promise<boolean> => {
      const target = parcels.find((p) => p.id === parcelId);
      if (!target) return false;
      const updated: LandParcel = { ...target, visibility, updatedAt: new Date().toISOString() };
      if (firebaseUser) {
        const ok = await persistDoc('landParcels', parcelId, {
          id: updated.id,
          ownerUid: updated.ownerUid,
          ownerId: updated.ownerId,
          operatorUid: updated.operatorUid ?? null,
          usage: updated.usage,
          name: updated.name,
          areaAcres: updated.areaAcres,
          visibility: updated.visibility,
          updatedAt: updated.updatedAt,
        });
        if (!ok) return false;
      }
      setParcels((prev) => prev.map((p) => (p.id === parcelId ? updated : p)));
      setVisibilityLogs((prev) => [
        {
          id: `vlog_${Date.now()}`,
          parcelId,
          parcelName: target.name,
          fromVisibility: target.visibility,
          toVisibility: visibility,
          changedAt: new Date().toISOString(),
        },
        ...prev,
      ]);
      markChecklistStepDone('review_parcel');
      showToast(`Parcel visibility updated to ${visibility.toUpperCase()}.`);
      return true;
    },
    [firebaseUser, markChecklistStepDone, parcels, persistDoc, showToast]
  );

  const leaseOutParcelToOwnerMode = useCallback(
    async (parcelId: string, leasedAreaAcres: number): Promise<boolean> => {
      if (!user) return false;
      const target = parcels.find((p) => p.id === parcelId);
      if (!target) return false;
      const safeAcres = Math.max(0.25, Math.min(target.areaAcres, leasedAreaAcres));
      const nextUsage = safeAcres < target.areaAcres ? 'partly_leased' : 'leased_out';
      const nextVis: ParcelVisibility = target.visibility === 'private' ? 'confidential' : target.visibility;
      const now = new Date().toISOString();

      const updated: LandParcel = {
        ...target,
        usage: nextUsage,
        leasedAreaAcres: safeAcres,
        visibility: nextVis,
        updatedAt: now,
      };
      setParcels((prev) => prev.map((p) => (p.id === parcelId ? updated : p)));

      let ok = true;
      if (!user.modes.includes('landowner')) {
        const added = await addModeViaServer('landowner', '/landowner/land');
        ok = added.ok;
      } else {
        await switchMode('landowner', '/landowner/land');
      }
      if (ok) {
        setSelectedParcelId(parcelId);
        setFromFarmReturnBanner(true);
        showToast(`Opened "${target.name}" (${safeAcres} ac) in Landowner mode.`);
      }
      return ok;
    },
    [addModeViaServer, parcels, showToast, switchMode, user]
  );

  const farmOwnedParcelMyself = useCallback(
    async (parcelId: string): Promise<boolean> => {
      if (!user) return false;
      const target = parcels.find((p) => p.id === parcelId);
      if (!target) return false;
      const effectiveUid = getEffectiveFarmerUid(user) || user.uid;
      const updated: LandParcel = {
        ...target,
        operatorUid: effectiveUid,
        usage: 'self_cultivated',
        leasedAreaAcres: 0,
        updatedAt: new Date().toISOString(),
      };
      setParcels((prev) => prev.map((p) => (p.id === parcelId ? updated : p)));

      let ok = true;
      if (!user.modes.includes('farmer')) {
        const added = await addModeViaServer('farmer', '/farmer/farm');
        ok = added.ok;
      } else {
        await switchMode('farmer', '/farmer/farm');
      }
      if (ok) {
        setSelectedParcelId(parcelId);
        setFromFarmReturnBanner(false);
        showToast(`"${target.name}" is now active in My Farm.`);
      }
      return ok;
    },
    [addModeViaServer, parcels, showToast, switchMode, user]
  );

  const saveSoilAnalysis = useCallback(
    async (analysis: SoilAnalysis): Promise<boolean> => {
      if (firebaseUser) {
        const ok = await persistDoc(
          'soilAnalyses',
          analysis.id,
          analysis as unknown as Record<string, unknown>
        );
        if (!ok) return false;
      }
      setSoilAnalyses((prev) => [analysis, ...prev]);
      markChecklistStepDone('check_soil');
      showToast('Soil analysis saved with source labels.');
      return true;
    },
    [firebaseUser, markChecklistStepDone, persistDoc, showToast]
  );

  const logFarmActivity = useCallback(
    async (item: Omit<FarmActivityItem, 'id' | 'ownerId' | 'synced'>): Promise<boolean> => {
      const id = `act_${Date.now()}`;
      const ownerId = getEffectiveFarmerUid(user) || 'demo_farmer_landed';
      const entry: FarmActivityItem = {
        ...item,
        id,
        ownerId,
        synced: isOnline && !user?.isDemo,
        isDemo: user?.isDemo,
      };

      if (!isOnline) {
        const kind =
          item.category === 'expense'
            ? 'farm_expense'
            : item.category === 'revenue'
              ? 'farm_revenue'
              : 'farm_activity';
        await queueOfflineDraft(kind, entry as unknown as Record<string, unknown>);
        const pending = await listPendingDrafts();
        setPendingSyncCount(pending.length);
        setActivities((prev) => [entry, ...prev]);
        showToast('Saved to offline draft queue — will sync automatically when online.');
        return true;
      }

      if (firebaseUser) {
        const col =
          item.category === 'expense'
            ? 'farmExpenses'
            : item.category === 'revenue'
              ? 'farmRevenue'
              : 'farmActivities';
        const ok = await persistDoc(col, id, entry as unknown as Record<string, unknown>);
        if (!ok) return false;
      }

      setActivities((prev) => [entry, ...prev]);
      showToast(`Recorded ${item.category}: ${item.title}`);
      return true;
    },
    [firebaseUser, isOnline, persistDoc, showToast, user]
  );

  const syncOfflineDrafts = useCallback(async () => {
    if (!navigator.onLine) return;
    const pending = await listPendingDrafts();
    if (pending.length === 0) return;
    for (const draft of pending) {
      await markDraftSynced(draft.clientDraftId);
    }
    setActivities((prev) => prev.map((a) => ({ ...a, synced: true })));
    setPendingSyncCount(0);
    showToast(`Synced ${pending.length} offline diary/expense draft(s).`);
  }, [showToast]);

  useEffect(() => {
    if (isOnline) {
      syncOfflineDrafts();
    }
  }, [isOnline, syncOfflineDrafts]);

  const saveHealthReport = useCallback(
    async (report: CropHealthReportItem): Promise<boolean> => {
      if (firebaseUser) {
        const ok = await persistDoc('cropHealthReports', report.id, {
          ...report,
          ownerId: getEffectiveFarmerUid(user) || firebaseUser.uid,
        });
        if (!ok) return false;
      }
      setHealthReports((prev) => [report, ...prev]);
      showToast('Crop health observation saved.');
      return true;
    },
    [firebaseUser, persistDoc, showToast, user]
  );

  const createExpertTicket = useCallback(
    async (topic: string, details: string, parcelId?: string): Promise<boolean> => {
      const id = `tkt_${Date.now()}`;
      const actorId = getEffectiveFarmerUid(user) || 'demo_farmer_landed';
      const deterministicTriage = triageExpertTicketDeterministic(topic, details);
      let autoAnswer =
        'General agronomy note: Verify soil moisture and weather conditions locally before heavy input spending. Contact your local KVK or Kisan Call Centre 1800-180-1551.';
      let autoSources: Array<{ title: string; url: string }> = [
        { title: 'ICAR Krishi Vigyan Kendra Portal', url: 'https://kvk.icar.gov.in/' },
      ];
      let autoConfidence: 'high' | 'medium' | 'low' = deterministicTriage.highRisk ? 'low' : 'medium';
      let requiresKvkHelpline = deterministicTriage.requiresKvkHelpline;
      let helplineInfo = deterministicTriage.helplineInfo;

      if (isOnline && firebaseUser && !user?.isDemo) {
        try {
          const remote = await apiClient.triageExpertTicket({
            ticketId: id,
            topic,
            details,
            language,
          });
          if (remote?.ticket) {
            if (remote.ticket.autoAnswer) autoAnswer = remote.ticket.autoAnswer;
            if (Array.isArray(remote.ticket.autoSources)) autoSources = remote.ticket.autoSources;
            if (remote.ticket.autoConfidence) autoConfidence = remote.ticket.autoConfidence;
            if (typeof remote.ticket.requiresKvkHelpline === 'boolean') {
              requiresKvkHelpline = remote.ticket.requiresKvkHelpline;
            }
            if (remote.ticket.helplineInfo) helplineInfo = remote.ticket.helplineInfo;
          }
          if (remote?.decisionLog) appendGuardianDecision(remote.decisionLog);
        } catch {
          // Offline / demo fallback handled below
        }
      }

      if (autoConfidence === 'low') {
        requiresKvkHelpline = true;
      }

      const decisionId = `gdec_tkt_${Date.now()}`;
      const now = new Date().toISOString();
      const ticket: ExpertTicketItem = {
        id,
        createdBy: actorId,
        createdByName: user?.helpingFarmer?.name || user?.name || 'Farmer',
        parcelId,
        topic,
        details,
        status: requiresKvkHelpline ? 'needs_review' : 'answered',
        autoAnswer,
        autoSources,
        autoConfidence,
        requiresKvkHelpline,
        helplineInfo,
        decisionId,
        createdAt: now,
      };
      if (firebaseUser) {
        const ok = await persistDoc('expertTickets', id, {
          ...ticket,
          userId: ticket.createdBy,
        });
        if (!ok) return false;
      }
      setExpertTickets((prev) => [ticket, ...prev]);
      appendGuardianDecision({
        id: decisionId,
        targetType: 'expert_ticket',
        targetId: id,
        actorId: 'guardian_ticket_triage',
        decision: requiresKvkHelpline ? 'needs_review' : 'auto_answered',
        ruleId: deterministicTriage.ruleId,
        reason: requiresKvkHelpline
          ? 'High-risk or low-confidence query routed with official KVK / Kisan Call Centre helpline guidance.'
          : 'Answered automatically with official agricultural sources.',
        reasonCode: requiresKvkHelpline ? 'TICKET_KVK_HELPLINE' : 'TICKET_AUTO_ANSWERED',
        inputSummary: `${topic} (${deterministicTriage.riskCategory})`,
        modelId: 'deterministic_rules_v1',
        reversible: true,
        timestamp: now,
      });
      showToast(
        requiresKvkHelpline
          ? 'Auto-guidance & KVK helpline ready.'
          : 'Auto-answer ready with official ICAR/KVK sources.'
      );
      return true;
    },
    [appendGuardianDecision, firebaseUser, isOnline, language, persistDoc, showToast, user]
  );

  const updateSeekerProfile = useCallback(
    (patch: Partial<FarmerProfile>) => {
      setLandSeekerProfile((prev) => ({ ...prev, ...patch }));
      markChecklistStepDone('seeker_profile');
    },
    [markChecklistStepDone]
  );

  const submitLandProposal = useCallback(
    async (
      proposal: Omit<LandInterestProposal, 'id' | 'seekerId' | 'seekerName' | 'status' | 'createdAt'>
    ): Promise<boolean> => {
      const id = `prop_${Date.now()}`;
      const effectiveUid = getEffectiveFarmerUid(user) || 'demo_farmer_landless';
      const mod = moderateContentDeterministic('land_interest', proposal.note || '', 0);
      let assessment = mod.assessment;
      let decisionLog = mod.decisionLog;
      if (isOnline && firebaseUser && !user?.isDemo) {
        try {
          const remote = await apiClient.checkModeration({
            targetType: 'land_interest',
            targetId: id,
            text: proposal.note || '',
          });
          if (remote?.assessment) assessment = remote.assessment;
          if (remote?.decisionLog) decisionLog = remote.decisionLog;
        } catch {
          // Local deterministic moderation suffices
        }
      }
      const decisionWithTarget: GuardianDecisionLog = { ...decisionLog, targetId: id };
      appendGuardianDecision(decisionWithTarget);

      const record: LandInterestProposal = {
        ...proposal,
        note: assessment.maskedText,
        id,
        seekerId: effectiveUid,
        seekerName: user?.helpingFarmer?.name || user?.name || 'Farmer Seeker',
        status: 'submitted',
        moderationStatus: assessment.moderationStatus,
        moderationDecisionId: decisionWithTarget.id,
        createdAt: new Date().toISOString(),
      };
      setLandProposals((prev) => [record, ...prev]);
      setNotifications((prev) => [
        {
          id: `notif_${Date.now()}`,
          title:
            assessment.moderationStatus === 'auto_hidden'
              ? 'Proposal held by automated safety check'
              : 'Land Interest Card Sent',
          body:
            assessment.moderationStatus === 'auto_hidden'
              ? `${proposal.parcelName} proposal was auto-hidden (${assessment.reasonCode}). Use Ask for review to clarify.`
              : `Your proposal for ${proposal.parcelName} (${proposal.arrangementType.replace('_', ' ')}) was delivered.`,
          category: 'bid',
          createdAt: new Date().toISOString(),
          read: false,
        },
        ...prev,
      ]);
      markChecklistStepDone('browse_land');
      showToast(
        assessment.moderationStatus === 'auto_hidden'
          ? 'Proposal auto-hidden by Guardian safety filter. Tap "Why was this decided?" to view or ask for review.'
          : assessment.piiMaskedCount > 0
            ? 'Interest Card sent (phone/email masked for public safety).'
            : 'Interest Card sent to landowner.'
      );
      return true;
    },
    [appendGuardianDecision, isOnline, markChecklistStepDone, showToast, user]
  );

  const acceptLandProposal = useCallback(
    async (proposalId: string): Promise<boolean> => {
      const target = landProposals.find((p) => p.id === proposalId);
      if (!target) return false;
      setLandProposals((prev) =>
        prev.map((p) => (p.id === proposalId ? { ...p, status: 'accepted_in_principle' } : p))
      );
      setParcels((prev) =>
        prev.map((parcel) =>
          parcel.id === target.parcelId
            ? {
                ...parcel,
                operatorUid: target.seekerId,
                usage: 'leased_out',
                leasedAreaAcres: parcel.areaAcres,
                leasedFromMaskedLabel: `Leased from (${parcel.village} Owner)`,
                updatedAt: new Date().toISOString(),
              }
            : parcel
        )
      );
      showToast(`Accepted proposal for ${target.parcelName} — parcel linked to farmer's My Farm.`);
      return true;
    },
    [landProposals, showToast]
  );

  const createLandWantedPost = useCallback(
    async (
      post: Omit<LandWantedPost, 'id' | 'seekerId' | 'seekerName' | 'createdAt'>
    ): Promise<boolean> => {
      const id = `lw_${Date.now()}`;
      const record: LandWantedPost = {
        ...post,
        id,
        seekerId: getEffectiveFarmerUid(user) || 'demo_farmer_landless',
        seekerName: user?.helpingFarmer?.name || user?.name || 'Farmer Seeker',
        createdAt: new Date().toISOString(),
      };
      setLandWantedPosts((prev) => [record, ...prev]);
      markChecklistStepDone('post_wanted');
      showToast('Land Wanted post published.');
      return true;
    },
    [markChecklistStepDone, showToast, user]
  );

  const saveLandAudit = useCallback(
    (audit: LandAuditReport) => {
      setLandAudits((prev) => ({ ...prev, [audit.parcelId]: audit }));
      markChecklistStepDone('run_audit');
    },
    [markChecklistStepDone]
  );

  const submitBid = useCallback(
    async (bidInput: Omit<LandBid, 'id' | 'createdAt' | 'updatedAt' | 'versions'>): Promise<boolean> => {
      if (!isOnline) {
        setSaveError({ message: 'Bids cannot be submitted offline. Please reconnect first.' });
        return false;
      }
      const company =
        companies.find(
          (c) => c.id === bidInput.bidderCompanyId || c.ownerUserId === bidInput.bidderUserId
        ) || null;
      const activeStatuses = new Set(['submitted', 'viewed', 'shortlisted', 'countered']);
      const activeBidCount = bids.filter(
        (b) =>
          (b.bidderCompanyId && company && b.bidderCompanyId === company.id) ||
          b.bidderUserId === bidInput.bidderUserId
      ).filter((b) => activeStatuses.has(b.status)).length;

      const perm = evaluateCompanyPermissions(company, activeBidCount);
      if (!perm.canSubmitBids) {
        const msg = perm.bidRateLimitNote;
        setSaveError({ message: msg });
        showToast(msg);
        return false;
      }

      if (isOnline && firebaseUser && !user?.isDemo) {
        try {
          const remote = await apiClient.submitBidChecked({
            companyId: company?.id,
            parcelId: bidInput.parcelId,
            activeBidCount,
            amountPerAcreInr: bidInput.amountPerAcreInr,
          });
          if (remote?.errorCode || remote?.allowed === false) {
            const msg = remote?.message || remote?.errorCode || 'Bid blocked by Guardian checks.';
            setSaveError({ message: msg });
            showToast(msg);
            return false;
          }
        } catch {
          // Proceed with local permission enforcement
        }
      }

      const id = `bid_${Date.now()}`;
      const now = new Date().toISOString();
      const maskedLabel = bidInput.maskedBidderLabel.toLowerCase().includes('not independently verified')
        ? bidInput.maskedBidderLabel
        : `${bidInput.maskedBidderLabel} · Not independently verified`;

      const newBid: LandBid = {
        ...bidInput,
        id,
        maskedBidderLabel: maskedLabel,
        bidderTrustTier: perm.trustTier,
        ownerRiskAccepted: false,
        versions: [
          {
            version: 1,
            amountPerAcreInr: bidInput.amountPerAcreInr,
            notes: bidInput.conditions || 'Initial silent bid',
            submittedAt: now,
          },
        ],
        createdAt: now,
        updatedAt: now,
      };
      if (firebaseUser) {
        const ok = await persistDoc('landBids', id, {
          id: newBid.id,
          opportunityId: newBid.opportunityId,
          parcelId: newBid.parcelId,
          parcelOwnerId: newBid.parcelOwnerId,
          bidderUserId: newBid.bidderUserId,
          bidderCompanyId: newBid.bidderCompanyId,
          bidderTrustTier: newBid.bidderTrustTier,
          ownerRiskAccepted: false,
          amountPerAcreInr: newBid.amountPerAcreInr,
          totalValueInr: newBid.totalValueInr,
          durationMonths: newBid.durationMonths,
          arrangementType: newBid.arrangementType,
          intendedUse: newBid.intendedUse,
          status: newBid.status,
          notes: newBid.conditions,
          createdAt: now,
          updatedAt: now,
        });
        if (!ok) return false;
      }
      setBids((prev) => [newBid, ...prev]);
      appendGuardianDecision({
        id: `gdec_bid_${Date.now()}`,
        targetType: 'company',
        targetId: company?.id || bidInput.bidderUserId,
        actorId: 'guardian_bid_gate',
        decision: 'allowed',
        ruleId: 'BID_SYSTEM_CHECKED_ALLOWED',
        reason: `Silent bid submitted (${activeBidCount + 1}/${perm.maxActiveBids} active cap). Marked not independently verified for owner.`,
        reasonCode: 'BID_ALLOWED_WITH_CAP',
        inputSummary: `parcel=${bidInput.parcelId}, amount=${bidInput.amountPerAcreInr}`,
        modelId: 'deterministic_rules_v1',
        reversible: true,
        timestamp: now,
      });
      setNotifications((prev) => [
        {
          id: `notif_${Date.now()}`,
          title: 'Confidential Silent Bid Submitted',
          body: `₹${bidInput.amountPerAcreInr.toLocaleString('en-IN')}/acre proposal submitted privately to landowner (not independently verified).`,
          category: 'bid',
          createdAt: now,
          read: false,
        },
        ...prev,
      ]);
      showToast('Silent bid submitted confidentially to landowner.');
      return true;
    },
    [appendGuardianDecision, bids, companies, firebaseUser, isOnline, persistDoc, showToast, user?.isDemo]
  );

  const updateBidStatus = useCallback(
    async (
      bidId: string,
      nextStatus: LandBid['status'],
      counterAmountInr?: number,
      note?: string
    ): Promise<boolean> => {
      const target = bids.find((b) => b.id === bidId);
      if (!target) return false;
      const now = new Date().toISOString();
      const updatedAmount = counterAmountInr || target.amountPerAcreInr;
      const parcel = parcels.find((p) => p.id === target.parcelId);
      const area = parcel?.areaAcres || 1;
      const updated: LandBid = {
        ...target,
        status: nextStatus,
        amountPerAcreInr: updatedAmount,
        totalValueInr: Math.round(updatedAmount * area),
        versions: counterAmountInr
          ? [
              ...target.versions,
              {
                version: target.versions.length + 1,
                amountPerAcreInr: counterAmountInr,
                notes: note || `Countered to ₹${counterAmountInr}/acre`,
                submittedAt: now,
              },
            ]
          : target.versions,
        updatedAt: now,
      };
      setBids((prev) => prev.map((b) => (b.id === bidId ? updated : b)));
      markChecklistStepDone('check_offers');
      showToast(`Bid updated to ${nextStatus.replace('_', ' ')}.`);
      return true;
    },
    [bids, markChecklistStepDone, parcels, showToast]
  );

  const acceptCompanyRiskForDeal = useCallback(
    async (bidId: string): Promise<boolean> => {
      const target = bids.find((b) => b.id === bidId);
      if (!target) return false;
      const now = new Date().toISOString();
      if (isOnline && firebaseUser && !user?.isDemo) {
        try {
          await apiClient.acceptCompanyRisk({
            bidId,
            accepted: true,
          });
        } catch {
          // Local explicit consent recorded below
        }
      }
      setBids((prev) =>
        prev.map((b) => (b.id === bidId ? { ...b, ownerRiskAccepted: true, updatedAt: now } : b))
      );
      appendGuardianDecision({
        id: `gdec_risk_${Date.now()}`,
        targetType: 'deal',
        targetId: bidId,
        actorId: user?.uid || 'landowner',
        decision: 'allowed',
        ruleId: 'OWNER_EXPLICIT_RISK_ACCEPTANCE',
        reason:
          'Landowner acknowledged that the company passed automated system checks only and is NOT independently verified on GST/MCA registers.',
        reasonCode: 'OWNER_RISK_ACCEPTED',
        inputSummary: `bidId=${bidId}, bidderTier=${target.bidderTrustTier || 'system_checked'}`,
        modelId: 'deterministic_rules_v1',
        reversible: true,
        timestamp: now,
      });
      return true;
    },
    [appendGuardianDecision, bids, isOnline, user?.isDemo, user?.uid]
  );

  const acceptBidToDeal = useCallback(
    async (bidId: string): Promise<PartnershipDeal | null> => {
      const target = bids.find((b) => b.id === bidId);
      if (!target) return null;
      const tier = target.bidderTrustTier || 'system_checked';
      if (tier === 'registered') {
        setSaveError({
          message: 'Self-declared companies cannot enter an agreement stage until system checks pass.',
        });
        return null;
      }
      if (!target.ownerRiskAccepted) {
        setSaveError({
          message:
            'This company is not independently verified. Acknowledge the risk warning before accepting in principle.',
        });
        return null;
      }
      const parcel = parcels.find((p) => p.id === target.parcelId);
      const now = new Date().toISOString();
      await updateBidStatus(bidId, 'accepted_in_principle');

      const deal: PartnershipDeal = {
        id: `deal_${Date.now()}`,
        parcelId: target.parcelId,
        parcelName: parcel?.name || 'Land Parcel',
        areaAcres: parcel?.areaAcres || 1,
        ownerId: target.parcelOwnerId,
        partnerUserId: target.bidderUserId,
        partnerLabel: target.maskedBidderLabel,
        partnerTrustTier: tier,
        ownerRiskAccepted: Boolean(target.ownerRiskAccepted),
        bidId: target.id,
        arrangementType: target.arrangementType,
        amountPerAcreInr: target.amountPerAcreInr,
        totalValueInr: target.totalValueInr,
        durationMonths: target.durationMonths,
        status: 'accepted_in_principle',
        summaryOriginalLang: language,
        summaryText: `Non-binding acceptance in principle for ${parcel?.name || 'parcel'} (${target.arrangementType.replace('_', ' ')} at ₹${target.amountPerAcreInr}/acre/yr for ${target.durationMonths} months).`,
        legalReviewRecorded: false,
        ownerSignedOfflineConfirmed: false,
        partnerSignedOfflineConfirmed: false,
        milestones: [
          {
            id: 'ms1',
            title: 'Complete bilingual draft & local legal review',
            dueDate: now.slice(0, 10),
            done: false,
          },
          {
            id: 'ms2',
            title: 'Execute stamped agreement & confirm both parties',
            dueDate: now.slice(0, 10),
            done: false,
          },
        ],
        events: [
          {
            id: `ev_${Date.now()}`,
            timestamp: now,
            actorId: user?.uid || 'owner',
            fromState: 'submitted',
            toState: 'accepted_in_principle',
            note: 'Owner manually accepted bid after explicit non-verified company risk warning.',
          },
        ],
        createdAt: now,
        updatedAt: now,
      };
      setDeals((prev) => [deal, ...prev]);
      showToast('Deal moved to Accepted in Principle (non-binding). Prepare Agreement Draft next.');
      return deal;
    },
    [bids, language, parcels, showToast, updateBidStatus, user?.uid]
  );

  const transitionDeal = useCallback(
    async (
      dealId: string,
      toState: DealState,
      note: string,
      updates?: Partial<PartnershipDeal>
    ): Promise<boolean> => {
      const target = deals.find((d) => d.id === dealId);
      if (!target) return false;
      if (target.frozen || target.status === 'disputed') {
        setSaveError({
          message: 'This deal is frozen under dispute. Review the evidence pack and local authority guidance.',
        });
        return false;
      }
      if (!canTransitionDealState(target.status, toState)) {
        setSaveError({ message: `Invalid deal transition from ${target.status} to ${toState}.` });
        return false;
      }
      const now = new Date().toISOString();
      const updated: PartnershipDeal = {
        ...target,
        ...updates,
        status: toState,
        events: [
          ...target.events,
          {
            id: `ev_${Date.now()}`,
            timestamp: now,
            actorId: user?.uid || 'user',
            fromState: target.status,
            toState,
            note,
          },
        ],
        updatedAt: now,
      };
      setDeals((prev) => prev.map((d) => (d.id === dealId ? updated : d)));
      if (toState === 'active') {
        setParcels((prev) =>
          prev.map((p) =>
            p.id === target.parcelId
              ? {
                  ...p,
                  operatorUid: target.partnerUserId,
                  usage: 'leased_out',
                  leasedAreaAcres: target.areaAcres,
                  leasedFromMaskedLabel: `Leased from (${p.village} Owner)`,
                  updatedAt: now,
                }
              : p
          )
        );
      }
      showToast(`Deal state updated to ${toState.replace(/_/g, ' ')}.`);
      return true;
    },
    [deals, showToast, user?.uid]
  );

  const confirmOfflineSign = useCallback(
    async (dealId: string, party: 'owner' | 'partner'): Promise<boolean> => {
      const target = deals.find((d) => d.id === dealId);
      if (!target) return false;
      if (target.frozen || target.status === 'disputed') {
        setSaveError({
          message: 'Deal is frozen while disputed; offline signatures are locked.',
        });
        return false;
      }
      const ownerSigned = party === 'owner' ? true : target.ownerSignedOfflineConfirmed;
      const partnerSigned = party === 'partner' ? true : target.partnerSignedOfflineConfirmed;
      const bothSigned = ownerSigned && partnerSigned;
      const nextState: DealState = bothSigned ? 'active' : 'signed_offline_confirmed';
      const now = new Date().toISOString();

      const updated: PartnershipDeal = {
        ...target,
        ownerSignedOfflineConfirmed: ownerSigned,
        partnerSignedOfflineConfirmed: partnerSigned,
        status:
          target.status === 'under_review' || target.status === 'signed_offline_confirmed'
            ? nextState
            : target.status,
        events: [
          ...target.events,
          {
            id: `ev_${Date.now()}`,
            timestamp: now,
            actorId: user?.uid || party,
            fromState: target.status,
            toState:
              target.status === 'under_review' || target.status === 'signed_offline_confirmed'
                ? nextState
                : target.status,
            note: bothSigned
              ? 'Both owner and partner confirmed stamped agreement execution — Deal Active.'
              : `${party} confirmed stamped agreement signature; awaiting counterparty confirmation.`,
          },
        ],
        updatedAt: now,
      };
      setDeals((prev) => prev.map((d) => (d.id === dealId ? updated : d)));
      if (bothSigned) {
        setParcels((prev) =>
          prev.map((p) =>
            p.id === target.parcelId
              ? {
                  ...p,
                  operatorUid: target.partnerUserId,
                  usage: 'leased_out',
                  leasedAreaAcres: target.areaAcres,
                  leasedFromMaskedLabel: `Leased from (${p.village} Owner)`,
                  updatedAt: now,
                }
              : p
          )
        );
      }
      showToast(
        bothSigned
          ? 'Both parties confirmed — Deal Active! Parcel linked to partner My Farm.'
          : 'Signature confirmation recorded.'
      );
      return true;
    },
    [deals, showToast, user?.uid]
  );

  const submitCompanyVerification = useCallback(
    async (
      companyInput: Partial<CompanyRecord> & {
        legalName: string;
        entityType: string;
        documentTextExtract?: string;
        documentBase64?: string;
        documentMimeType?: string;
      }
    ): Promise<{ ok: boolean; errors?: string[]; trustTier?: CompanyRecord['trustTier'] }> => {
      const now = new Date().toISOString();
      const id = companyInput.id || `comp_${Date.now()}`;
      const ownerUserId = user?.uid || 'demo_company_user';

      let outcome = runDeterministicCompanyChecks(
        {
          companyId: id,
          ownerUserId,
          legalName: companyInput.legalName,
          entityType: companyInput.entityType,
          gstin: companyInput.gstin,
          cinOrLlpin: companyInput.cinOrLlpin,
          pan: companyInput.pan,
          businessEmail: companyInput.businessEmail,
          signatoryPhone: companyInput.signatoryPhone || user?.phoneE164,
          signatoryPhoneOtpVerified:
            companyInput.signatoryPhoneOtpVerified ?? Boolean(user?.phoneE164),
          registeredAddress: companyInput.registeredAddress || 'Karnataka, India',
          documents: companyInput.documents || [
            { label: 'Registration / GST Proof', fileName: 'company_registration_doc.pdf', uploadedAt: now.slice(0, 10) },
          ],
        },
        companies
      );

      if (isOnline && firebaseUser && !user?.isDemo) {
        try {
          const remote = await apiClient.submitCompanyVerification({
            companyId: id,
            legalName: companyInput.legalName,
            tradeName: companyInput.tradeName || companyInput.legalName,
            entityType: companyInput.entityType,
            gstin: companyInput.gstin || '',
            cinOrLlpin: companyInput.cinOrLlpin || '',
            pan: companyInput.pan || '',
            businessEmail: companyInput.businessEmail || '',
            signatoryPhone: companyInput.signatoryPhone || user?.phoneE164 || '',
            signatoryPhoneOtpVerified:
              companyInput.signatoryPhoneOtpVerified ?? Boolean(user?.phoneE164),
            registeredAddress: companyInput.registeredAddress || 'Karnataka, India',
            documents: companyInput.documents,
            documentTextExtract: companyInput.documentTextExtract,
            documentBase64: companyInput.documentBase64,
            documentMimeType: companyInput.documentMimeType,
          });
          if (remote?.outcome) {
            outcome = remote.outcome;
          } else if (remote?.checks) {
            outcome = {
              trustTier: remote.trustTier || outcome.trustTier,
              verificationStatus: remote.verificationStatus || outcome.verificationStatus,
              checks: remote.checks,
              duplicateBlocked: Boolean(remote.duplicateBlocked),
              domainEmailVerifiedBadge: Boolean(remote.domainEmailVerifiedBadge),
              registryDisclaimer: remote.registryDisclaimer || REGISTRY_DISCLAIMER_TEXT,
              decisionLog: remote.decisionLog || outcome.decisionLog,
            };
          }
        } catch {
          // Offline / demo fallback uses deterministic checks computed above
        }
      }

      const failErrors = outcome.checks
        .filter((c) => c.status === 'fail')
        .map((c) => c.fixHintText || c.reasonText);

      const record: CompanyRecord = {
        id,
        legalName: companyInput.legalName,
        tradeName: companyInput.tradeName || companyInput.legalName,
        entityType: companyInput.entityType,
        gstin: companyInput.gstin,
        cinOrLlpin: companyInput.cinOrLlpin,
        udyamNumber: companyInput.udyamNumber,
        pan: companyInput.pan,
        businessEmail: companyInput.businessEmail,
        domainEmailVerified: outcome.domainEmailVerifiedBadge,
        signatoryPhone: companyInput.signatoryPhone || user?.phoneE164,
        signatoryPhoneOtpVerified:
          companyInput.signatoryPhoneOtpVerified ?? Boolean(user?.phoneE164),
        trustTier: outcome.trustTier,
        verificationStatus: outcome.verificationStatus,
        verificationNotes:
          outcome.trustTier === 'system_checked'
            ? 'Documents checked by system · not independently verified.'
            : failErrors[0] || 'Unverified · Documents not checked.',
        checks: outcome.checks,
        registryDisclaimer: outcome.registryDisclaimer,
        ownerUserId,
        signatoryName: companyInput.signatoryName || user?.name || 'Authorised Signatory',
        signatoryDesignation: companyInput.signatoryDesignation || 'Director / Authorised Officer',
        registeredAddress: companyInput.registeredAddress || 'Karnataka, India',
        operatingRegions: companyInput.operatingRegions || ['Mandya', 'Tumakuru'],
        activities: companyInput.activities || ['Produce Sourcing', 'Contract Farming'],
        cropsOfInterest: companyInput.cropsOfInterest || ['Ragi', 'Tur'],
        acreageRange: companyInput.acreageRange || '5–100 acres',
        budgetRangeInr: companyInput.budgetRangeInr || '₹5,00,000 – ₹50,00,000',
        website: companyInput.website,
        documents: companyInput.documents || [
          { label: 'Registration / GST Proof', fileName: 'company_registration_doc.pdf', uploadedAt: now.slice(0, 10) },
        ],
        isDemo: user?.isDemo,
        createdAt: now,
        updatedAt: now,
      };

      setCompanies((prev) => {
        const exists = prev.some((c) => c.id === id);
        return exists ? prev.map((c) => (c.id === id ? record : c)) : [record, ...prev];
      });
      appendGuardianDecision(outcome.decisionLog);
      setTrustSignals((prev) => ({
        ...prev,
        [id]: computeTrustSignal(id, 'company', {
          completedDeals: 0,
          totalStartedDeals: 0,
          onTimePayments: 0,
          totalPayments: 0,
          openDisputes: 0,
          verifiedBadge: false,
          domainEmailVerifiedBadge: record.domainEmailVerified,
        }),
      }));
      markChecklistStepDone('submit_kyb');

      if (outcome.duplicateBlocked) {
        showToast('Submission blocked: duplicate GSTIN, CIN, PAN, or signatory phone detected.');
        return { ok: false, errors: failErrors, trustTier: outcome.trustTier };
      }

      if (outcome.trustTier === 'system_checked') {
        showToast(
          'System checks completed — Documents checked by system (not independently verified).'
        );
        return { ok: true, trustTier: outcome.trustTier };
      }

      showToast(failErrors[0] || 'Checks flagged items to fix. Access remains Self-declared preview.');
      return { ok: false, errors: failErrors, trustTier: outcome.trustTier };
    },
    [appendGuardianDecision, companies, isOnline, markChecklistStepDone, showToast, user]
  );

  const publishProcurementRate = useCallback(
    async (rate: Omit<ProcurementRate, 'id'>): Promise<boolean> => {
      const record: ProcurementRate = { ...rate, id: `proc_${Date.now()}` };
      setProcurementRates((prev) => [record, ...prev]);
      showToast(`Published procurement rate for ${rate.crop} at ₹${rate.ratePerQuintalInr}/qtl.`);
      return true;
    },
    [showToast]
  );

  const createProduceListing = useCallback(
    async (
      listing: Omit<ProduceListing, 'id' | 'sellerId' | 'sellerName' | 'status' | 'createdAt'>
    ): Promise<boolean> => {
      const id = `prod_${Date.now()}`;
      const sellerId = getEffectiveFarmerUid(user) || 'demo_farmer_landed';
      const modText = `${listing.crop} ${listing.variety} ${(listing.certifications || []).join(' ')} ${listing.district}`;
      const mod = moderateContentDeterministic('produce_listing', modText, 0);
      let assessment = mod.assessment;
      let decisionLog = mod.decisionLog;
      if (isOnline && firebaseUser && !user?.isDemo) {
        try {
          const remote = await apiClient.checkModeration({
            targetType: 'produce_listing',
            targetId: id,
            text: modText,
          });
          if (remote?.assessment) assessment = remote.assessment;
          if (remote?.decisionLog) decisionLog = remote.decisionLog;
        } catch {
          // Deterministic moderation suffices offline
        }
      }
      const finalDecision = { ...decisionLog, targetId: id };
      appendGuardianDecision(finalDecision);

      const record: ProduceListing = {
        ...listing,
        id,
        sellerId,
        sellerName: user?.helpingFarmer?.name || user?.name || 'Farmer Seller',
        status: 'active',
        moderationStatus: assessment.moderationStatus,
        moderationDecisionId: finalDecision.id,
        reportCount: 0,
        isDemo: user?.isDemo,
        createdAt: new Date().toISOString(),
      };
      setProduceListings((prev) => [record, ...prev]);
      showToast(
        assessment.moderationStatus === 'auto_hidden'
          ? 'Listing auto-hidden by Guardian safety rules. Use "Why was this decided?" to appeal.'
          : `Listed ${listing.quantityQuintals} qtl ${listing.crop} on Produce Marketplace.`
      );
      return true;
    },
    [appendGuardianDecision, isOnline, showToast, user]
  );

  const createProduceOrder = useCallback(
    async (
      listingId: string,
      quantityQuintals: number,
      agreedPricePerQuintalInr: number
    ): Promise<ProduceOrder | null> => {
      if (!isOnline) {
        setSaveError({ message: 'Produce orders require an internet connection.' });
        return null;
      }
      const listing = produceListings.find((l) => l.id === listingId);
      if (!listing) return null;
      const now = new Date().toISOString();
      const order: ProduceOrder = {
        id: `ord_${Date.now()}`,
        listingId,
        crop: listing.crop,
        quantityQuintals,
        agreedPricePerQuintalInr,
        totalAmountInr: Math.round(quantityQuintals * agreedPricePerQuintalInr),
        buyerId: user?.uid || 'demo_company_user',
        buyerLabel: user?.name || 'Agro Buyer',
        sellerId: listing.sellerId,
        sellerLabel: listing.sellerName,
        status: 'received',
        paymentMode: 'manual_confirmation',
        buyerPaymentConfirmed: false,
        sellerPaymentConfirmed: false,
        createdAt: now,
        updatedAt: now,
      };
      setOrders((prev) => [order, ...prev]);
      showToast('Produce order placed.');
      return order;
    },
    [isOnline, produceListings, showToast, user]
  );

  const advanceProduceOrder = useCallback(
    async (
      orderId: string,
      toState: OrderState,
      extra?: Partial<ProduceOrder>
    ): Promise<boolean> => {
      const target = orders.find((o) => o.id === orderId);
      if (!target) return false;
      if (!canTransitionOrderState(target.status, toState) && toState !== target.status) {
        setSaveError({ message: `Cannot move order from ${target.status} to ${toState}.` });
        return false;
      }
      const merged: ProduceOrder = {
        ...target,
        ...extra,
        status: toState,
        updatedAt: new Date().toISOString(),
      };
      if (merged.buyerPaymentConfirmed && merged.sellerPaymentConfirmed && merged.status === 'payment_confirmed') {
        merged.status = 'completed';
      }
      setOrders((prev) => prev.map((o) => (o.id === orderId ? merged : o)));
      showToast(`Order status updated: ${merged.status.replace(/_/g, ' ')}.`);
      return true;
    },
    [orders, showToast]
  );

  const sendTranslatedMessage = useCallback(
    async (conversationId: string, text: string): Promise<boolean> => {
      const trimmed = text.trim();
      if (!trimmed) return false;
      const id = `msg_${Date.now()}`;
      const senderId = user?.uid || 'user';
      const mod = moderateContentDeterministic('message', trimmed, 0);
      let assessment = mod.assessment;
      let decisionLog = mod.decisionLog;
      if (isOnline && firebaseUser && !user?.isDemo) {
        try {
          const remote = await apiClient.checkModeration({
            targetType: 'message',
            targetId: id,
            text: trimmed,
          });
          if (remote?.assessment) assessment = remote.assessment;
          if (remote?.decisionLog) decisionLog = remote.decisionLog;
        } catch {
          // Local deterministic check suffices
        }
      }
      const finalDecision = { ...decisionLog, targetId: id };
      appendGuardianDecision(finalDecision);

      const safeText = assessment.maskedText;
      const targetLang: LanguageCode = language === 'en' ? 'kn' : 'en';
      const secondaryLang: LanguageCode = language === 'hi' ? 'kn' : 'hi';
      let translatedMain = safeText;
      let translatedSec = safeText;
      let aiTranslated = false;
      try {
        const [r1, r2] = await Promise.all([
          apiClient.translateText(safeText, language, targetLang),
          apiClient.translateText(safeText, language, secondaryLang),
        ]);
        if (r1?.translatedText) {
          translatedMain = r1.translatedText;
          aiTranslated = Boolean(r1.aiTranslated);
        }
        if (r2?.translatedText) translatedSec = r2.translatedText;
      } catch {
        // Fallback keeps masked safeText visible
      }

      const msg: TranslatedMessage = {
        id,
        conversationId,
        senderId,
        senderName: user?.name || 'Participant',
        originalLang: language,
        originalText: safeText,
        translations: {
          [targetLang]: translatedMain,
          [secondaryLang]: translatedSec,
        },
        aiTranslated,
        containsFinancialTerms: /₹|rs|inr|acre|quintal|%|advance|deposit/i.test(safeText),
        moderationStatus: assessment.moderationStatus,
        moderationDecisionId: finalDecision.id,
        createdAt: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, msg]);
      if (assessment.moderationStatus === 'auto_hidden') {
        showToast('Message auto-hidden due to scam/off-platform payment or safety trigger.');
      } else if (assessment.piiMaskedCount > 0) {
        showToast('Phone numbers or emails in message were masked automatically.');
      }
      return true;
    },
    [appendGuardianDecision, isOnline, language, showToast, user]
  );

  const addMandiAlert = useCallback(
    (commodity: string, targetPriceInr: number) => {
      if (!commodity.trim() || targetPriceInr <= 0) return;
      const alert: MandiPriceAlert = {
        id: `malert_${Date.now()}`,
        commodity: commodity.trim(),
        targetPriceInr,
        createdAt: new Date().toISOString(),
      };
      setMandiAlerts((prev) => [alert, ...prev]);
      showToast(`Price alert set for ${commodity} >= ₹${targetPriceInr}/qtl.`);
    },
    [showToast]
  );

  const removeMandiAlert = useCallback((alertId: string) => {
    setMandiAlerts((prev) => prev.filter((a) => a.id !== alertId));
  }, []);

  const submitBuyerOffer = useCallback(
    async (
      listingId: string,
      quantityQuintals: number,
      offerPriceInrPerQuintal: number,
      note: string
    ): Promise<boolean> => {
      if (!isOnline) {
        setSaveError({ message: 'Offers require an internet connection.' });
        return false;
      }
      const listing = produceListings.find((l) => l.id === listingId);
      if (!listing) return false;
      const offer: BuyerProduceOffer = {
        id: `bof_${Date.now()}`,
        listingId,
        crop: listing.crop,
        buyerId: user?.uid || 'demo_company_user',
        buyerLabel: user?.name || 'Agro Buyer',
        quantityQuintals,
        offerPriceInrPerQuintal,
        note: note.trim() || 'Standard grade FAQ collection pickup.',
        status: 'pending',
        createdAt: new Date().toISOString(),
      };
      setBuyerOffers((prev) => [offer, ...prev]);
      showToast(`Offer sent on ${listing.crop} lot at ₹${offerPriceInrPerQuintal}/qtl.`);
      return true;
    },
    [isOnline, produceListings, showToast, user]
  );

  const respondBuyerOffer = useCallback(
    async (offerId: string, decision: 'accepted' | 'rejected'): Promise<boolean> => {
      const target = buyerOffers.find((o) => o.id === offerId);
      if (!target) return false;
      setBuyerOffers((prev) => prev.map((o) => (o.id === offerId ? { ...o, status: decision } : o)));
      if (decision === 'accepted') {
        const now = new Date().toISOString();
        const listing = produceListings.find((l) => l.id === target.listingId);
        const order: ProduceOrder = {
          id: `ord_${Date.now()}`,
          listingId: target.listingId,
          crop: target.crop,
          quantityQuintals: target.quantityQuintals,
          agreedPricePerQuintalInr: target.offerPriceInrPerQuintal,
          totalAmountInr: Math.round(target.quantityQuintals * target.offerPriceInrPerQuintal),
          buyerId: target.buyerId,
          buyerLabel: target.buyerLabel,
          sellerId: listing?.sellerId || user?.uid || 'demo_farmer_landed',
          sellerLabel: listing?.sellerName || user?.name || 'Farmer Seller',
          status: 'offer_accepted',
          paymentMode: 'manual_confirmation',
          buyerPaymentConfirmed: false,
          sellerPaymentConfirmed: false,
          createdAt: now,
          updatedAt: now,
        };
        setOrders((prev) => [order, ...prev]);
        showToast(`Offer accepted for ${target.crop} — order created.`);
      } else {
        showToast('Buyer offer declined.');
      }
      return true;
    },
    [buyerOffers, produceListings, showToast, user]
  );

  const publishProcurementRequest = useCallback(
    async (req: Omit<ProcurementRequest, 'id' | 'status' | 'createdAt'>): Promise<boolean> => {
      const record: ProcurementRequest = {
        ...req,
        id: `preq_${Date.now()}`,
        status: 'open',
        createdAt: new Date().toISOString(),
      };
      setProcurementRequests((prev) => [record, ...prev]);
      showToast(`Published procurement request for ${req.quantityQuintals} qtl ${req.crop}.`);
      return true;
    },
    [showToast]
  );

  const inviteTeamMember = useCallback(
    (member: Omit<CompanyTeamMember, 'id' | 'status' | 'addedAt'>) => {
      if (!member.name.trim() || !member.contact.trim()) return;
      const record: CompanyTeamMember = {
        ...member,
        id: `tm_${Date.now()}`,
        status: 'invited',
        addedAt: new Date().toISOString(),
      };
      setCompanyTeamMembers((prev) => [record, ...prev]);
      showToast(`Added ${member.name} to company team.`);
    },
    [showToast]
  );

  const toggleDealMilestone = useCallback((dealId: string, milestoneId: string) => {
    setDeals((prev) =>
      prev.map((d) =>
        d.id === dealId
          ? {
              ...d,
              milestones: d.milestones.map((m) =>
                m.id === milestoneId ? { ...m, done: !m.done } : m
              ),
              updatedAt: new Date().toISOString(),
            }
          : d
      )
    );
  }, []);

  const refreshSatelliteNdvi = useCallback(
    async (parcelId: string) => {
      const target = parcels.find((p) => p.id === parcelId);
      try {
        const res = await apiClient.fetchSentinelNdvi(parcelId, target?.approxLat, target?.approxLng);
        if (res) {
          setSatelliteObs((prev) => ({ ...prev, [parcelId]: res as SatelliteObservation }));
          showToast('Updated Sentinel-2 NDVI observation.');
        }
      } catch {
        showToast('Could not fetch live Copernicus Sentinel-2 data; using fallback snapshot.');
      }
    },
    [parcels, showToast]
  );

  const registerFpoGroup = useCallback(
    async (group: Omit<FpoGroup, 'id' | 'coordinatorId' | 'status'>): Promise<boolean> => {
      const record: FpoGroup = {
        ...group,
        id: `fpo_${Date.now()}`,
        coordinatorId: getEffectiveFarmerUid(user) || 'demo_farmer_landed',
        status: 'active',
        isDemo: user?.isDemo,
      };
      setFpoGroups((prev) => [record, ...prev]);
      showToast(`Registered FPO "${group.name}".`);
      return true;
    },
    [showToast, user]
  );

  const disputeDeal = useCallback(
    async (dealId: string): Promise<PartnershipDeal | null> => {
      const target = deals.find((d) => d.id === dealId);
      if (!target) return null;
      const actorId = user?.uid || 'owner';
      const built = buildDisputeEvidencePack(target, actorId);
      let evidencePack = built.evidencePack;
      let decisionLog = built.decisionLog;

      if (isOnline && firebaseUser && !user?.isDemo) {
        try {
          const remote = await apiClient.disputeDeal(dealId, {
            deal: target,
            reason: 'Deal disputed by party',
          });
          if (remote?.evidencePack) evidencePack = remote.evidencePack;
          if (remote?.decisionLog) decisionLog = remote.decisionLog;
        } catch {
          // Local evidence pack generated deterministically
        }
      }

      const now = new Date().toISOString();
      const updated: PartnershipDeal = {
        ...target,
        status: 'disputed',
        frozen: true,
        disputeEvidencePack: evidencePack,
        events: [
          ...target.events,
          {
            id: `ev_disp_${Date.now()}`,
            timestamp: now,
            actorId,
            fromState: target.status,
            toState: 'disputed',
            note: 'Deal moved to disputed and frozen. Automatic evidence pack attached.',
          },
        ],
        updatedAt: now,
      };
      setDeals((prev) => prev.map((d) => (d.id === dealId ? updated : d)));
      appendGuardianDecision(decisionLog);
      showToast('Deal frozen as Disputed. Evidence pack and DLSA/Revenue guidance attached.');
      return updated;
    },
    [appendGuardianDecision, deals, firebaseUser, isOnline, showToast, user?.isDemo, user?.uid]
  );

  const submitContentReport = useCallback(
    async (
      targetType: 'company' | 'parcel' | 'produce_listing' | 'land_interest' | 'message',
      targetId: string,
      reason: string
    ): Promise<{ suspendedListing?: boolean; downgraded?: boolean; uniqueReportCount: number }> => {
      const reporterUid = user?.uid || `anon_${Date.now()}`;
      const key = `${targetType}:${targetId}`;
      const nextReporters = Array.from(new Set([...(reportedTargetActors[key] || []), reporterUid]));
      setReportedTargetActors((prev) => ({ ...prev, [key]: nextReporters }));

      if (isOnline && firebaseUser && !user?.isDemo) {
        try {
          await apiClient.submitReport({
            targetType,
            targetId,
            reason,
          });
        } catch {
          // Deterministic report state applied below
        }
      }

      if (targetType === 'company') {
        const comp = companies.find((c) => c.id === targetId);
        if (comp) {
          const outcome = applyCompanyReportDowngrade(comp, nextReporters.length, 3);
          setCompanies((prev) => prev.map((c) => (c.id === targetId ? outcome.updatedCompany : c)));
          appendGuardianDecision(outcome.decisionLog);
          showToast(
            outcome.downgraded
              ? 'Company trust tier downgraded after independent reports.'
              : `Report recorded (${nextReporters.length}/3).`
          );
          return { downgraded: outcome.downgraded, uniqueReportCount: nextReporters.length };
        }
      }

      const result = processIndependentReports(
        targetType === 'company' ? 'parcel' : targetType,
        targetId,
        nextReporters,
        3
      );
      appendGuardianDecision(result.decisionLog);

      if (targetType === 'parcel') {
        setParcels((prev) =>
          prev.map((p) =>
            p.id === targetId
              ? {
                  ...p,
                  moderationStatus: result.suspendedListing ? 'suspended' : p.moderationStatus,
                  reportCount: result.uniqueReportCount,
                }
              : p
          )
        );
      } else if (targetType === 'produce_listing') {
        setProduceListings((prev) =>
          prev.map((l) =>
            l.id === targetId
              ? {
                  ...l,
                  moderationStatus: result.suspendedListing ? 'suspended' : l.moderationStatus,
                  reportCount: result.uniqueReportCount,
                }
              : l
          )
        );
      } else if (targetType === 'land_interest') {
        setLandProposals((prev) =>
          prev.map((pr) =>
            pr.id === targetId
              ? {
                  ...pr,
                  moderationStatus: result.suspendedListing ? 'suspended' : pr.moderationStatus,
                  reportCount: result.uniqueReportCount,
                }
              : pr
          )
        );
      } else if (targetType === 'message') {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === targetId
              ? { ...m, moderationStatus: result.suspendedListing ? 'suspended' : m.moderationStatus }
              : m
          )
        );
      }

      showToast(
        result.suspendedListing
          ? 'Listing temporarily suspended after 3 independent reports (account stays active).'
          : `Report recorded (${result.uniqueReportCount}/3 before temporary listing suspension).`
      );
      return { suspendedListing: result.suspendedListing, uniqueReportCount: result.uniqueReportCount };
    },
    [appendGuardianDecision, companies, firebaseUser, isOnline, reportedTargetActors, showToast, user?.isDemo, user?.uid]
  );

  const emergencySuspendRestore = useCallback(
    async (
      action: 'suspend' | 'restore',
      targetType: 'user' | 'parcel' | 'produce_listing',
      targetId: string,
      reason: string,
      typedConfirmation: string
    ): Promise<{ ok: boolean; error?: string }> => {
      const expected = `${action.toUpperCase()} ${targetId}`;
      if (typedConfirmation.trim() !== expected) {
        return { ok: false, error: `Type "${expected}" exactly to confirm.` };
      }
      if (!user?.isOwner && !user?.isAdmin) {
        return { ok: false, error: 'System Owner claim required.' };
      }

      if (isOnline && firebaseUser && !user?.isDemo) {
        try {
          const res = await apiClient.runEmergencyGovernance({
            action,
            targetType,
            targetId,
            reason,
            typedConfirmation,
          });
          if (res?.errorCode) {
            return { ok: false, error: res.error || res.errorCode };
          }
          if (res?.decisionLog) appendGuardianDecision(res.decisionLog);
        } catch {
          return { ok: false, error: 'Emergency governance request failed.' };
        }
      }

      const now = new Date().toISOString();
      const key = `${targetType}:${targetId}`;
      setSuspendedTargets((prev) => ({ ...prev, [key]: action === 'suspend' }));
      if (targetType === 'parcel') {
        setParcels((prev) =>
          prev.map((p) =>
            p.id === targetId ? { ...p, moderationStatus: action === 'suspend' ? 'suspended' : 'visible' } : p
          )
        );
      } else if (targetType === 'produce_listing') {
        setProduceListings((prev) =>
          prev.map((l) =>
            l.id === targetId ? { ...l, moderationStatus: action === 'suspend' ? 'suspended' : 'visible' } : l
          )
        );
      }
      appendGuardianDecision({
        id: `gdec_emg_${Date.now()}`,
        targetType,
        targetId,
        actorId: user.uid,
        decision: action === 'suspend' ? 'suspended' : 'restored',
        ruleId: 'OWNER_EMERGENCY_OVERRIDE',
        reason: `System Owner ${action}: ${reason}`,
        reasonCode: action === 'suspend' ? 'EMERGENCY_SUSPENDED' : 'EMERGENCY_RESTORED',
        inputSummary: `${targetType}=${targetId}`,
        modelId: 'owner_emergency_control',
        reversible: true,
        timestamp: now,
      });
      showToast(`Emergency ${action} applied to ${targetType} ${targetId}.`);
      return { ok: true };
    },
    [appendGuardianDecision, firebaseUser, isOnline, showToast, user?.isAdmin, user?.isDemo, user?.isOwner, user?.uid]
  );

  const refreshGovernanceSummary = useCallback(async () => {
    try {
      const src = await apiClient.fetchDataSources();
      if (Array.isArray(src?.sources)) setDataSources(src.sources);
    } catch {
      // Ignore offline
    }
    if (!user?.isOwner && !user?.isAdmin) return;
    if (user?.isDemo || !firebaseUser) return;
    try {
      const sum = await apiClient.fetchGovernanceSummary();
      if (Array.isArray(sum?.decisions) && sum.decisions.length > 0) {
        setGuardianDecisions(sum.decisions);
      }
      if (Array.isArray(sum?.jobRuns) && sum.jobRuns.length > 0) {
        setJobRuns(sum.jobRuns);
      }
      if (Array.isArray(sum?.dataSources) && sum.dataSources.length > 0) {
        setDataSources(sum.dataSources);
      }
      if (Array.isArray(sum?.ownerInbox)) {
        setOwnerInbox(sum.ownerInbox);
      }
      setSystemTelemetry({
        aiModels: sum?.aiModels || null,
        sharedStore: sum?.sharedStore || null,
        voiceUsage: sum?.voiceUsage || null,
      });
    } catch {
      // Retain local telemetry
    }
  }, [firebaseUser, user?.isAdmin, user?.isDemo, user?.isOwner]);

  const markAllNotificationsRead = useCallback(() => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  }, []);

  const exportUserDataJson = useCallback(() => {
    const uid = getEffectiveFarmerUid(user) || user?.uid;
    const bundle = {
      exportedAt: new Date().toISOString(),
      account: user,
      parcels: parcels.filter((p) => p.ownerId === uid || p.operatorUid === uid),
      soilAnalyses: soilAnalyses.filter((s) => s.ownerId === uid),
      activities: activities.filter((a) => a.ownerId === uid),
      healthReports,
    };
    return JSON.stringify(bundle, null, 2);
  }, [activities, healthReports, parcels, soilAnalyses, user]);

  const requestAccountDeletion = useCallback(() => {
    if (!user) return;
    const updated: UserAccount = {
      ...user,
      status: 'deletion_requested',
      updatedAt: new Date().toISOString(),
    };
    persistUserLocal(updated);
    showToast('DPDP account deletion request logged. System deletion workflow initiated.');
  }, [persistUserLocal, showToast, user]);

  const parsedRoute = useMemo(() => parseRoute(currentPath), [currentPath]);
  const routeGuard = useMemo(
    () => evaluateRouteGuard(parsedRoute, user, companyVerification.verified),
    [companyVerification.verified, parsedRoute, user]
  );

  const activeMode: AppMode = useMemo(() => {
    if (!user) return 'farmer';
    if (parsedRoute.mode !== 'admin' && user.modes.includes(parsedRoute.mode)) {
      return parsedRoute.mode;
    }
    return user.activeMode;
  }, [parsedRoute.mode, user]);

  const farmerOperatedParcels = useMemo(
    () => getFarmerOperatedParcels(parcels, user),
    [parcels, user]
  );
  const landownerOwnedParcels = useMemo(
    () => getLandownerOwnedParcels(parcels, user),
    [parcels, user]
  );
  const farmerHasParcels = useMemo(() => hasOperatedParcels(parcels, user), [parcels, user]);

  const activeScreenLabel = useMemo(() => {
    if (!user) return 'onboarding';
    return `${activeMode} / ${parsedRoute.section}`;
  }, [activeMode, parsedRoute.section, user]);

  const value: AppContextValue = {
    user,
    firebaseUser,
    isOnline,
    lastDataUpdatedAt,
    language,
    dialect,
    highContrast,
    lowDataMode,
    pinLocked,
    sharedPhonePin,
    currentPath,
    parsedRoute,
    routeGuard,
    activeMode,
    activeScreenLabel,
    farmerHasParcels,
    farmerOperatedParcels,
    landownerOwnedParcels,
    companyVerification,
    fromFarmReturnBanner,
    dismissFromFarmBanner,
    modeSheetOpen,
    setModeSheetOpen,
    selectedParcelId,
    askMitraOpen,
    askMitraPrefill,
    pendingSyncCount,
    saveError,
    toastMessage,
    parcels,
    privateParcels,
    soilAnalyses,
    crops,
    schemes,
    mspTable,
    terminology,
    knowledgeDocs,
    mandiPrices,
    procurementRates,
    companies,
    bids,
    deals,
    produceListings,
    orders,
    messages,
    trustSignals,
    landAudits,
    satelliteObs,
    fpoGroups,
    activities,
    healthReports,
    expertTickets,
    landSeekerProfile,
    landProposals,
    landWantedPosts,
    notifications,
    auditLogs,
    visibilityLogs,
    guardianDecisions,
    jobRuns,
    dataSources,
    ownerInbox,
    systemTelemetry,
    suspendedTargets,
    mandiAlerts,
    buyerOffers,
    procurementRequests,
    companyTeamMembers,
    navigate,
    setLanguage,
    setDialect,
    setHighContrast,
    setLowDataMode,
    setSelectedParcelId,
    openAskMitra,
    closeAskMitra,
    clearSaveError,
    showToast,
    enterDemoMode,
    completeOnboardingUser,
    signInWithGoogle,
    signInWithEmailPassword,
    signUpWithEmailPassword,
    sendEmailSignInLink,
    completeEmailLinkSignIn,
    sendPasswordReset,
    signOutUser,
    switchMode,
    addModeViaServer,
    startHelpingFarmer,
    exitHelpingFarmer,
    markChecklistStepDone,
    setPinLock,
    unlockPin,
    lockScreenNow,
    addParcel,
    updateParcelVisibility,
    leaseOutParcelToOwnerMode,
    farmOwnedParcelMyself,
    saveSoilAnalysis,
    logFarmActivity,
    syncOfflineDrafts,
    saveHealthReport,
    createExpertTicket,
    updateSeekerProfile,
    submitLandProposal,
    acceptLandProposal,
    createLandWantedPost,
    saveLandAudit,
    submitBid,
    updateBidStatus,
    acceptBidToDeal,
    transitionDeal,
    confirmOfflineSign,
    submitCompanyVerification,
    publishProcurementRate,
    createProduceListing,
    createProduceOrder,
    advanceProduceOrder,
    sendTranslatedMessage,
    addMandiAlert,
    removeMandiAlert,
    submitBuyerOffer,
    respondBuyerOffer,
    publishProcurementRequest,
    inviteTeamMember,
    toggleDealMilestone,
    acceptCompanyRiskForDeal,
    disputeDeal,
    submitContentReport,
    emergencySuspendRestore,
    refreshGovernanceSummary,
    refreshSatelliteNdvi,
    registerFpoGroup,
    markAllNotificationsRead,
    exportUserDataJson,
    requestAccountDeletion,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
