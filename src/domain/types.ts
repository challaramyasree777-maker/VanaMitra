export type LanguageCode = 'kn' | 'hi' | 'te' | 'en' | 'ta' | 'mr' | 'bn' | 'ml';

export type LocalizedTextMap = Partial<Record<LanguageCode, string>> & {
  aiTranslated?: Partial<Record<LanguageCode, boolean>>;
};

export type AppMode = 'farmer' | 'landowner' | 'company';

export type StartIntent =
  | 'farm_own_land'
  | 'want_land'
  | 'own_land_not_farming'
  | 'company';

export type UserRole =
  | 'farmer_landed'
  | 'farmer_landless'
  | 'landowner'
  | 'company_member'
  | 'fpo_coordinator'
  | 'helper'
  | 'admin';

export type DataFreshnessStatus = 'LIVE' | 'CACHED' | 'SAMPLE' | 'AI_ESTIMATE' | 'UNAVAILABLE';

export type CompanyTrustTier = 'registered' | 'system_checked';

export type CropVerificationTier = 'ai_draft' | 'auto_checked' | 'needs_review';

export type AreaUnit = 'acre' | 'gunta' | 'hectare' | 'cent';

export type ParcelVisibility = 'private' | 'confidential' | 'public';

export type ParcelUsage = 'self_cultivated' | 'idle' | 'idle_for_lease' | 'partly_leased' | 'leased_out';

export type ModerationStatus = 'visible' | 'auto_hidden' | 'suspended';

export type TrafficLight = 'green' | 'amber' | 'red';

export type VerificationStatus =
  | 'not_submitted'
  | 'submitted'
  | 'under_review'
  | 'system_checked'
  | 'verified'
  | 'rejected'
  | 'requires_info'
  | 'expired';

export type DealState =
  | 'submitted'
  | 'viewed'
  | 'shortlisted'
  | 'countered'
  | 'rejected'
  | 'expired'
  | 'accepted_in_principle'
  | 'agreement_draft'
  | 'under_review'
  | 'signed_offline_confirmed'
  | 'active'
  | 'completed'
  | 'disputed';

export type OrderState =
  | 'received'
  | 'offer_accepted'
  | 'quantity_confirmed'
  | 'pickup_scheduled'
  | 'dispatched'
  | 'delivered'
  | 'payment_pending'
  | 'payment_confirmed'
  | 'completed';

export type ArrangementType =
  | 'fixed_lease'
  | 'cash_lease'
  | 'crop_share'
  | 'contract_farming'
  | 'farm_management'
  | 'plantation'
  | 'solar_lease'
  | 'other_partnership';

export interface HelpingFarmerSession {
  uid: string;
  name: string;
  phoneE164: string;
  consentOtpVerifiedAt: string;
}

export interface ModerationRestriction {
  restrictedUntil: string;
  strikeCount: number;
  decisionId: string;
  reasonCode: string;
}

export interface UserAccount {
  uid: string;
  name: string;
  nameLocalized?: Partial<Record<LanguageCode, string>>;
  phoneE164: string;
  email?: string;
  preferredLanguage: LanguageCode;
  dialectStyle?: string;
  state: string;
  district: string;
  taluk: string;
  village: string;
  startIntent: StartIntent;
  modes: AppMode[];
  activeMode: AppMode;
  lastMode?: AppMode;
  isAdmin?: boolean;
  isOwner?: boolean;
  roles?: UserRole[];
  activeRole?: UserRole;
  helpingFarmer?: HelpingFarmerSession | null;
  companyId?: string;
  consentAcceptedAt?: string;
  status: 'active' | 'suspended' | 'deletion_requested';
  moderationRestriction?: ModerationRestriction;
  firstRunChecklistDone?: string[];
  checklistDone?: string[];
  highContrast?: boolean;
  lowDataMode?: boolean;
  pinHash?: string;
  isDemo?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface VerificationCheckItem {
  id: string;
  category: 'deterministic' | 'duplicate' | 'otp' | 'email' | 'gemini_document';
  status: 'pass' | 'warn' | 'fail';
  ruleId: string;
  reasonCode: string;
  reasonText: string;
  fixHintCode?: string;
  fixHintText?: string;
}

export interface GuardianDecisionLog {
  id: string;
  targetType:
    | 'company'
    | 'parcel'
    | 'produce_listing'
    | 'land_interest'
    | 'message'
    | 'crop_knowledge'
    | 'scheme'
    | 'msp'
    | 'expert_ticket'
    | 'deal'
    | 'bid'
    | 'user'
    | 'job'
    | 'system';
  targetId: string;
  actorId: string;
  decision:
    | 'system_checked'
    | 'restricted_registered'
    | 'downgraded'
    | 'auto_hidden'
    | 'masked_pii'
    | 'rate_limited'
    | 'suspended'
    | 'restored'
    | 'auto_checked'
    | 'needs_review'
    | 'dispute_frozen'
    | 'auto_answered'
    | 'allowed'
    | 'degraded';
  ruleId: string;
  reason: string;
  reasonCode: string;
  inputSummary: string;
  modelId: string;
  reversible: boolean;
  reversedByDecisionId?: string;
  timestamp: string;
}

export interface OwnerInboxMessage {
  id: string;
  senderUid: string;
  senderName: string;
  companyId?: string;
  companyName?: string;
  contactEmail?: string;
  subject: string;
  message: string;
  preferredLanguage: LanguageCode | string;
  status: 'unread' | 'replied' | 'dismissed';
  aiSummary?: string;
  draftReplies?: Record<string, string>;
  sentReplyText?: string;
  sentViaEmail?: boolean;
  repliedAt?: string;
  createdAt: string;
}

export interface ModerationAssessment {
  targetType: 'parcel' | 'produce_listing' | 'land_interest' | 'message';
  moderationStatus: ModerationStatus;
  riskScore: number;
  categories: string[];
  piiMaskedCount: number;
  maskedText: string;
  reasonCode: string;
  reasonText: string;
  ruleId: string;
  modelId: string;
  strikeCount: number;
  rateLimited: boolean;
  temporarilyRestricted: boolean;
}

export interface DisputeEvidencePack {
  packId: string;
  dealId: string;
  generatedAt: string;
  frozenAt: string;
  summaryText: string;
  timeline: DealEvent[];
  guidanceAuthorities: Array<{
    title: string;
    description: string;
    contactHint: string;
  }>;
}

export interface JobRunRecord {
  id: string;
  jobName: 'knowledge_check' | 'schemes_freshness' | 'data_health' | 'mandi_sync' | 'owner_digest';
  triggeredBy: 'scheduler' | 'inline' | 'owner';
  status: 'completed' | 'partial' | 'failed';
  itemsProcessed: number;
  summary: string;
  startedAt: string;
  completedAt: string;
  modelId: string;
}

export interface DataSourceHealthRecord {
  id: string;
  name: string;
  purpose: string;
  status: 'ok' | 'demo_fallback' | 'error';
  lastAttemptAt: string;
  lastSuccessAt?: string;
  error?: string;
}

export interface FarmerProfile {
  userId: string;
  experienceYears: number;
  preferredCrops: string[];
  equipment: string[];
  labourTeamSize: number;
  workingCapitalRange: string;
  preferredRadiusKm: number;
  preferredArrangement: ArrangementType;
  availableAsCaretaker: boolean;
  caretakerRatePerMonthInr?: number;
  landWantedPostId?: string;
  referencesNote?: string;
}

export interface LandParcel {
  id: string;
  ownerId: string;
  ownerUid: string;
  operatorUid?: string | null;
  usage: ParcelUsage;
  leasedAreaAcres?: number;
  leasedFromMaskedLabel?: string;
  name: string;
  state: string;
  district: string;
  taluk: string;
  village: string;
  areaAcres: number;
  approxLat: number;
  approxLng: number;
  geohash: string;
  soilType: string;
  waterSource: 'rainfed' | 'borewell' | 'canal' | 'open_well' | 'pond' | 'drip_shared';
  irrigationType: 'rainfed' | 'drip' | 'sprinkler' | 'flood';
  ownershipStatus: 'owned' | 'family_owned' | 'leased_in';
  visibility: ParcelVisibility;
  currentCrop: string;
  previousCrops?: string[];
  roadAccess: 'paved' | 'kuccha' | 'unpaved' | 'footpath';
  permittedArrangements?: ArrangementType[];
  minLeaseInrPerAcreYr?: number;
  listingHeadline?: string;
  moderationStatus?: ModerationStatus;
  moderationDecisionId?: string;
  reportCount?: number;
  isDemo?: boolean;
  updatedAt: string;
}

export interface ParcelPrivateDetail {
  parcelId: string;
  ownerId: string;
  surveyNumber: string;
  exactLat: number;
  exactLng: number;
  boundaryGeoJson?: string;
  documentStatus?: string;
  updatedAt?: string;
}

export type ParcelPrivateDetails = ParcelPrivateDetail;

export interface SoilAnalysis {
  id: string;
  parcelId: string;
  ownerId: string;
  createdAt: string;
  visualObservation?: {
    sourceType?: 'ai_visual';
    soilClass: string;
    texture: string;
    organicMatterVisual?: 'low' | 'medium' | 'high';
    organicMatterIndicator?: string;
    surfaceMoistureVisual?: 'dry' | 'moist' | 'wet';
    moistureIndicator?: string;
    cracking?: string;
    colour?: string;
    confidence: number;
    plainExplanation: string;
    limitations: string[];
  };
  regionalDataset?: {
    sourceType?: 'regional_dataset';
    sourceName: string;
    resolutionMeters?: number;
    resolution?: string;
    observedAt?: string;
    ph?: number;
    clayPct?: number;
    sandPct?: number;
    siltPct?: number;
    organicCarbonGKg?: number;
    organicCarbonGkg?: number;
    nitrogenCgkg?: number;
    soilTempC?: number;
    soilMoisture0to1cm?: number;
    soilMoisture3to9cm?: number;
    cecCmolkg?: number;
    bulkDensity?: number;
    disclaimer?: string;
  };
  labOrShcValues?: {
    sourceType?: 'lab_shc';
    labName: string;
    testDate?: string;
    sampleDate?: string;
    ph?: number;
    ecDsM?: number;
    ec?: number;
    organicCarbonPct?: number;
    nitrogenKgHa?: number;
    phosphorusKgHa?: number;
    potassiumKgHa?: number;
    userConfirmed?: boolean;
    confirmedByUser?: boolean;
  };
  notes?: string;
  userEnteredNotes?: string;
  recommendation?: string;
}

export interface CropSourceReference {
  title: string;
  url: string;
  fetchedAt: string;
  official: boolean;
}

export interface CropKnowledgeEntry {
  id: string;
  nameEn: string;
  names?: Partial<Record<LanguageCode, string>>;
  nameLocalized?: Partial<Record<LanguageCode, string>>;
  category?: 'millet' | 'pulse' | 'oilseed' | 'cereal' | 'commercial' | 'horticulture' | 'spice';
  seasons: Array<'Kharif' | 'Rabi' | 'Summer' | 'Perennial'>;
  suitableSoils: string[];
  waterNeed: 'low' | 'medium' | 'high';
  durationDays: [number, number];
  minTempC: number;
  maxTempC: number;
  minRainMm?: number;
  indicativeCostPerAcreInr: [number, number];
  indicativeYieldQuintalPerAcre: [number, number];
  indicativePricePerQuintalInr: [number, number];
  mainRisks: string[];
  mainRisksLocalized?: Partial<Record<LanguageCode, string[]>>;
  source: string;
  sourceLocalized?: Partial<Record<LanguageCode, string>>;
  sourceUrls?: CropSourceReference[];
  lastCheckedAt?: string;
  reviewReason?: string;
  version?: string;
  trustTier?: CropVerificationTier;
  verificationStatus:
    | 'ai_draft'
    | 'auto_checked'
    | 'needs_review';
  active: boolean;
}

export interface LandAuditGauge {
  score: number;
  light: TrafficLight;
  sourceType: 'regional_dataset' | 'user_entered' | 'satellite_archive';
  label: string;
}

export interface LandAuditReport {
  id: string;
  parcelId: string;
  ownerId: string;
  createdAt: string;
  generatedAt?: string;
  soilHealthScore?: number;
  waterAvailabilityScore?: number;
  accessibilityScore?: number;
  alternateUseScore?: number;
  overallScore?: number;
  gauges: {
    soilHealth: LandAuditGauge;
    waterAvailability: LandAuditGauge;
    accessibility: LandAuditGauge;
    alternateUseSuitability: LandAuditGauge;
  };
  elevationMeters?: number;
  nearbyFacilities: Array<{ name: string; type?: string; typeCode?: string; distanceKm: number; lat?: number; lng?: number }>;
  indicativeRentRangeInrPerAcreYear: [number, number];
  rentAssumptions: string;
  suitablePathways: Array<{
    pathway: string;
    whyItFits: string;
    requirements: string;
    risks: string;
    needsVerification: string;
  }>;
  sharedPublicly?: boolean;
  recommendations?: string[];
  missingDataWarnings?: string[];
  disclaimer?: string;
}

export interface CostBreakdownInput {
  areaAcres: number;
  seedsInr: number;
  fertilisersInr: number;
  soilPrepInr: number;
  labourInr: number;
  irrigationInr: number;
  electricityFuelInr: number;
  pestManagementInr: number;
  equipmentRentalInr: number;
  transportInr: number;
  packagingInr: number;
  storageInr: number;
  otherInr: number;
  expectedYieldQuintalsPerAcre: number;
  conservativePriceInr: number;
  expectedPriceInr: number;
  optimisticPriceInr: number;
  rainFails?: boolean;
}

export interface CostProfitSummary {
  areaAcres: number;
  totalCostInr: number;
  costPerAcreInr: number;
  effectiveYieldQuintals: number;
  breakEvenPricePerQuintalInr: number;
  breakEvenYieldQuintalsPerAcre: number;
  scenarios: {
    conservative: { pricePerQuintal: number; revenueInr: number; profitInr: number };
    expected: { pricePerQuintal: number; revenueInr: number; profitInr: number };
    optimistic: { pricePerQuintal: number; revenueInr: number; profitInr: number };
  };
  categories: Array<{ key: string; label: string; amountInr: number }>;
  rainFailsApplied: boolean;
  disclaimer: string;
}

export interface CompanyRecord {
  id: string;
  legalName: string;
  tradeName: string;
  entityType: string;
  gstin?: string;
  cinOrLlpin?: string;
  udyamNumber?: string;
  pan?: string;
  businessEmail?: string;
  domainEmailVerified: boolean;
  signatoryPhone?: string;
  signatoryPhoneOtpVerified?: boolean;
  trustTier: CompanyTrustTier;
  verificationStatus: VerificationStatus;
  verificationNotes?: string;
  checks?: VerificationCheckItem[];
  registryDisclaimer?: string;
  reportCount?: number;
  ownerUserId: string;
  signatoryName: string;
  signatoryDesignation: string;
  registeredAddress: string;
  operatingRegions: string[];
  activities: string[];
  cropsOfInterest: string[];
  acreageRange: string;
  budgetRangeInr: string;
  website?: string;
  documents: Array<{
    label: string;
    fileName: string;
    uploadedAt: string;
    extractedSummary?: string;
  }>;
  isDemo?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface LandBid {
  id: string;
  opportunityId: string;
  parcelId: string;
  parcelOwnerId: string;
  bidderUserId: string;
  bidderCompanyId?: string;
  maskedBidderLabel: string;
  bidderTrustTier?: CompanyTrustTier;
  ownerRiskAccepted?: boolean;
  arrangementType: ArrangementType;
  durationMonths: number;
  amountPerAcreInr: number;
  totalValueInr: number;
  depositInr: number;
  intendedUse: string;
  operatingPlan: string;
  paymentSchedule: string;
  conditions: string;
  riskIndicator: TrafficLight;
  riskPlainText?: string;
  expiresAt?: string;
  status: 'submitted' | 'viewed' | 'shortlisted' | 'countered' | 'rejected' | 'expired' | 'accepted_in_principle';
  versions: Array<{
    version: number;
    amountPerAcreInr: number;
    notes: string;
    submittedAt: string;
  }>;
  isDemo?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface DealEvent {
  id: string;
  timestamp: string;
  actorId: string;
  fromState: DealState;
  toState: DealState;
  note: string;
}

export interface PartnershipDeal {
  id: string;
  parcelId: string;
  parcelName: string;
  areaAcres: number;
  ownerId: string;
  partnerUserId: string;
  partnerLabel: string;
  partnerTrustTier?: CompanyTrustTier;
  ownerRiskAccepted?: boolean;
  bidId?: string;
  arrangementType: ArrangementType;
  amountPerAcreInr: number;
  totalValueInr: number;
  durationMonths: number;
  status: DealState;
  frozen?: boolean;
  disputeEvidencePack?: DisputeEvidencePack;
  summaryOriginalLang: LanguageCode;
  summaryText: string;
  summaryTranslated?: Partial<Record<LanguageCode, string>>;
  agreementDraftEn?: string;
  agreementDraftLocal?: string;
  legalReviewRecorded: boolean;
  ownerSignedOfflineConfirmed: boolean;
  partnerSignedOfflineConfirmed: boolean;
  milestones: Array<{ id: string; title: string; dueDate: string; done: boolean }>;
  events: DealEvent[];
  createdAt: string;
  updatedAt: string;
}

export interface ProduceListing {
  id: string;
  sellerId: string;
  sellerName: string;
  crop: string;
  variety: string;
  quantityQuintals: number;
  grade: 'A' | 'B' | 'C' | 'FAQ';
  harvestDate: string;
  district: string;
  state: string;
  askPriceInrPerQuintal: number;
  pickupOrDelivery: 'farm_pickup' | 'pickup' | 'mandi_drop' | 'both';
  certifications: string[];
  status: 'active' | 'reserved' | 'sold' | 'withdrawn';
  moderationStatus?: ModerationStatus;
  moderationDecisionId?: string;
  reportCount?: number;
  isDemo?: boolean;
  createdAt: string;
}

export interface ProcurementRate {
  id: string;
  companyId: string;
  companyName: string;
  crop: string;
  variety?: string;
  state?: string;
  district?: string;
  ratePerQuintalInr: number;
  minQtyQuintals?: number;
  gradeSpec?: string;
  collectionCentre: string;
  validUntil: string;
  active: boolean;
  isDemo?: boolean;
}

export interface ProduceOrder {
  id: string;
  listingId: string;
  crop: string;
  quantityQuintals: number;
  agreedPricePerQuintalInr: number;
  totalAmountInr: number;
  buyerId: string;
  buyerLabel: string;
  sellerId: string;
  sellerLabel: string;
  status: OrderState;
  paymentMode: 'manual_confirmation';
  paymentReference?: string;
  buyerPaymentConfirmed: boolean;
  sellerPaymentConfirmed: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface MandiPriceAlert {
  id: string;
  commodity: string;
  targetPriceInr: number;
  createdAt: string;
}

export interface BuyerProduceOffer {
  id: string;
  listingId: string;
  crop: string;
  buyerId: string;
  buyerLabel: string;
  quantityQuintals: number;
  offerPriceInrPerQuintal: number;
  note: string;
  status: 'pending' | 'accepted' | 'rejected';
  createdAt: string;
}

export interface ProcurementRequest {
  id: string;
  companyId: string;
  companyName: string;
  crop: string;
  quantityQuintals: number;
  targetRateInrPerQuintal: number;
  district: string;
  deliveryWindow: string;
  status: 'open' | 'closed';
  createdAt: string;
}

export interface CompanyTeamMember {
  id: string;
  companyId: string;
  name: string;
  role: string;
  contact: string;
  status: 'active' | 'invited';
  addedAt: string;
}

export interface MandiPriceSnapshot {
  id: string;
  commodity: string;
  variety?: string;
  state: string;
  district: string;
  market: string;
  minPrice: number;
  maxPrice: number;
  modalPrice: number;
  arrivalDate: string;
  fetchedAt?: string;
  source: string;
  freshnessStatus?: DataFreshnessStatus;
  isDemo: boolean;
}

export interface WeatherForecast {
  lat: number;
  lng: number;
  fetchedAt: string;
  source: string;
  sourceName?: string;
  freshnessStatus?: DataFreshnessStatus;
  elevationMeters?: number | null;
  isDemo: boolean;
  current: {
    tempC: number;
    rainMm: number;
    windKmh: number;
    humidityPct: number;
  };
  hourly48h?: Array<{
    time: string;
    tempC: number;
    rainMm: number;
    rainProbPct: number;
    humidityPct: number;
    windKmh: number;
  }>;
  daily: Array<{
    date: string;
    tempMaxC: number;
    tempMinC: number;
    rainMm: number;
    rainProbPct: number;
  }>;
  next3DaysRainMm: number;
  heatStressRisk: boolean;
  heatWaveAlert?: boolean;
  heavyRainAlert?: boolean;
}

export interface TrustSignal {
  entityId: string;
  entityType: 'company' | 'farmer' | 'landowner';
  verifiedBadge: boolean;
  domainEmailVerifiedBadge: boolean;
  trustTier?: CompanyTrustTier;
  completedDeals: number;
  contractCompletionRate: number | null;
  paymentTimeliness: 'green' | 'amber' | 'red' | 'insufficient_history';
  disputeStatus: 'clear' | 'open_review';
  insufficientHistory: boolean;
  computedAt: string;
}

export interface TranslatedMessage {
  id: string;
  conversationId: string;
  senderId: string;
  senderName: string;
  originalLang: LanguageCode;
  originalText: string;
  translations: Partial<Record<LanguageCode, string>>;
  aiTranslated: boolean;
  containsFinancialTerms: boolean;
  moderationStatus?: ModerationStatus;
  moderationDecisionId?: string;
  piiMaskedCount?: number;
  createdAt: string;
}

export interface FarmActivityItem {
  id: string;
  parcelId: string;
  ownerId: string;
  category: 'diary' | 'expense' | 'revenue';
  title: string;
  amountInr: number;
  date: string;
  notes?: string;
  synced: boolean;
  isDemo?: boolean;
}

export interface CropHealthReportItem {
  id: string;
  parcelId: string;
  cropName: string;
  createdAt: string;
  symptomsSummary: string;
  possibilities: Array<{
    name: string;
    confidence: number;
    reasoning: string;
    preventiveSteps?: string[];
  }>;
  safeActions?: string[];
  recommendedNextStep?: string;
  escalatedToExpert?: boolean;
  disclaimer: string;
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
  proposedRateOrShare: string;
  proposedDurationMonths: number;
  experienceSummary: string;
  isGroupProposal?: boolean;
  groupSize?: number;
  status: 'submitted' | 'shortlisted' | 'accepted_in_principle' | 'rejected';
  moderationStatus?: ModerationStatus;
  moderationDecisionId?: string;
  createdAt: string;
}

export interface LandWantedPost {
  id: string;
  seekerId: string;
  seekerName: string;
  district: string;
  state: string;
  minAcres: number;
  maxAcres: number;
  preferredArrangement: ArrangementType;
  cropsPlanned: string;
  notes: string;
  createdAt: string;
}

export interface SatelliteObservation {
  id?: string;
  parcelId: string;
  ownerId?: string;
  provider?: string;
  date?: string;
  observedAt?: string;
  resolutionMeters?: number;
  ndviMean: number | null;
  ndviMin?: number | null;
  ndviMax?: number | null;
  ndviSeries?: Array<{ date: string; ndvi: number; cloudPct: number }>;
  cloudCoverPct: number | null;
  confidence?: 'high' | 'medium' | 'low' | 'unavailable';
  source?: string;
  statusNote?: string;
  freshnessStatus?: DataFreshnessStatus;
  isDemo: boolean;
  note?: string;
}

export interface FpoGroup {
  id: string;
  name: string;
  registrationNumber?: string;
  district: string;
  state: string;
  coordinatorId: string;
  memberCount: number;
  focusCrops: string[];
  collectiveListingCount?: number;
  status: 'active';
  isDemo?: boolean;
}

export interface AppNotification {
  id: string;
  title: string;
  body: string;
  category: 'weather' | 'bid' | 'deal' | 'market' | 'system';
  createdAt: string;
  read: boolean;
}

export interface AuditLogEntry {
  id: string;
  actorId: string;
  action: string;
  targetId: string;
  note: string;
  createdAt: string;
}

export interface VisibilityLogEntry {
  id: string;
  parcelId: string;
  parcelName: string;
  fromVisibility: ParcelVisibility;
  toVisibility: ParcelVisibility;
  changedAt: string;
}

export interface AskMitraResult {
  answer: string;
  recommendedNextStep: string;
  sources: string[];
  confidence: 'high' | 'medium' | 'low';
  limitations: string;
  aiGenerated: boolean;
  modelUsed?: string;
  suggestedAction?: {
    type: 'save_diary_note' | 'create_expert_ticket';
    label: string;
    payload: Record<string, unknown>;
  } | null;
}

export interface TerminologyEntry {
  id: string;
  termEn: string;
  kn?: string;
  hi?: string;
  te?: string;
  note?: string;
  translations?: Partial<Record<LanguageCode, string>>;
  meaningEn?: string;
}

export interface GovernmentSchemeEntry {
  id: string;
  name: string;
  state: string;
  category: string;
  eligibilitySummary: string;
  officialUrl: string;
  lastVerifiedAt: string;
  fetchedAt?: string;
  missingInfoHint: string;
}

export interface MspPriceEntry {
  crop: string;
  season: string;
  mspInrPerQuintal: number;
  source: string;
  sourceUrl?: string;
  fetchedAt?: string;
}
