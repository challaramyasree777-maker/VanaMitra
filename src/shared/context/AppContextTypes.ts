import type { User as FirebaseUser } from 'firebase/auth';
import type {
  AppMode,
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
  ArrangementType,
} from '../../domain/types';
import type {
  DEMO_USERS,
  SEED_KNOWLEDGE_DOCS,
  SEED_MSP_TABLE,
  SEED_SCHEMES,
  SEED_TERMINOLOGY,
} from '../../domain/seedData';
import type { ParsedRoute, RouteGuardResult } from '../../domain/routing';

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

export type DemoUserKey = keyof typeof DEMO_USERS;

export interface AuthResolutionResult {
  status: 'existing_user' | 'needs_onboarding';
  uid: string;
  email?: string;
  displayName?: string;
  phoneNumber?: string;
  isAdmin?: boolean;
  isOwner?: boolean;
}

export interface SystemTelemetryState {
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
}

export interface AppContextValue {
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

  modeSheetOpen: boolean;
  setModeSheetOpen: (open: boolean) => void;
  selectedParcelId: string;
  askMitraOpen: boolean;
  askMitraPrefill: string;
  pendingSyncCount: number;
  saveError: SaveErrorState | null;
  toastMessage: string | null;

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
  pushNotification?: (item: Omit<NotificationItem, 'id' | 'createdAt' | 'read'> & { id?: string }) => void;
  auditLogs: AdminAuditLogItem[];
  visibilityLogs: VisibilityLogItem[];
  guardianDecisions: GuardianDecisionLog[];
  jobRuns: JobRunRecord[];
  dataSources: DataSourceHealthRecord[];
  ownerInbox: OwnerInboxMessage[];
  systemTelemetry: SystemTelemetryState;
  suspendedTargets: Record<string, boolean>;
  mandiAlerts: MandiPriceAlert[];
  buyerOffers: BuyerProduceOffer[];
  procurementRequests: ProcurementRequest[];
  companyTeamMembers: CompanyTeamMember[];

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

  addParcel: (input: {
    id?: string;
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
    visibility?: ParcelVisibility;
    usage?: LandParcel['usage'];
    permittedArrangements?: LandParcel['permittedArrangements'];
    minLeaseInrPerAcreYr?: number;
    listingHeadline?: string;
  }) => Promise<boolean>;
  updateParcelVisibility: (parcelId: string, visibility: ParcelVisibility) => Promise<boolean>;
  leaseOutParcelToOwnerMode: (parcelId: string, leasedAreaAcres: number) => Promise<boolean>;
  farmOwnedParcelMyself: (parcelId: string) => Promise<boolean>;
  saveSoilAnalysis: (analysis: SoilAnalysis) => Promise<boolean>;
  logFarmActivity: (item: Omit<FarmActivityItem, 'id' | 'ownerId' | 'synced'>) => Promise<boolean>;
  syncOfflineDrafts: () => Promise<void>;
  saveHealthReport: (report: CropHealthReportItem) => Promise<boolean>;
  createExpertTicket: (topic: string, details: string, parcelId?: string) => Promise<boolean>;

  updateSeekerProfile: (profile: Partial<FarmerProfile>) => void;
  submitLandProposal: (
    proposal: Omit<LandInterestProposal, 'id' | 'seekerId' | 'seekerName' | 'status' | 'createdAt'>
  ) => Promise<boolean>;
  acceptLandProposal: (proposalId: string) => Promise<boolean>;
  createLandWantedPost: (
    post: Omit<LandWantedPost, 'id' | 'seekerId' | 'seekerName' | 'createdAt'>
  ) => Promise<boolean>;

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

  refreshSatelliteNdvi: (parcelId: string) => Promise<void>;
  registerFpoGroup: (group: Omit<FpoGroup, 'id' | 'coordinatorId' | 'status'>) => Promise<boolean>;

  markAllNotificationsRead: () => void;
  exportUserDataJson: () => string;
  requestAccountDeletion: () => void;
}

