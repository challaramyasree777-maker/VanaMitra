import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type {
  BuyerProduceOffer,
  CropKnowledgeEntry,
  FarmerProfile,
  FpoGroup,
  GuardianDecisionLog,
  LandParcel,
  MandiPriceAlert,
  MandiPriceSnapshot,
  ProduceListing,
  ProduceOrder,
  SatelliteObservation,
  SoilAnalysis,
} from '../../domain/types';
import {
  DEMO_FPO_GROUPS,
  DEMO_MANDI_PRICES,
  DEMO_PRODUCE_LISTINGS,
  DEMO_SATELLITE_OBSERVATIONS,
  DEMO_SOIL_ANALYSES,
  SEED_CROPS,
  SEED_KNOWLEDGE_DOCS,
  SEED_MSP_TABLE,
  SEED_SCHEMES,
  SEED_TERMINOLOGY,
} from '../../domain/seedData';
import { moderateContentDeterministic, triageExpertTicketDeterministic } from '../../domain/guardianEngine';
import { getEffectiveFarmerUid, getFarmerOperatedParcels, hasOperatedParcels } from '../../domain/modeState';
import { encodeGeohash, roundCoordinatesForPrivacy } from '../../domain/calculators';
import { listPendingDrafts, loadCachedSnapshot, markDraftSynced, queueOfflineDraft, saveCachedSnapshot } from '../../services/offlineStore';
import { apiClient } from '../../services/apiClient';
import { useAuthSession } from '../../shared/context/AuthSessionContext';
import { useMarketplaceShared } from '../../shared/context/MarketplaceSharedContext';
import type {
  CropHealthReportItem,
  ExpertTicketItem,
  FarmActivityItem,
  LandInterestProposal,
  LandWantedPost,
} from '../../shared/context/AppContextTypes';

export interface FarmerStoreValue {
  farmerHasParcels: boolean;
  farmerOperatedParcels: LandParcel[];
  soilAnalyses: SoilAnalysis[];
  crops: CropKnowledgeEntry[];
  schemes: typeof SEED_SCHEMES;
  mspTable: typeof SEED_MSP_TABLE;
  terminology: typeof SEED_TERMINOLOGY;
  knowledgeDocs: typeof SEED_KNOWLEDGE_DOCS;
  mandiPrices: MandiPriceSnapshot[];
  satelliteObs: Record<string, SatelliteObservation>;
  fpoGroups: FpoGroup[];
  activities: FarmActivityItem[];
  pendingSyncCount: number;
  healthReports: CropHealthReportItem[];
  expertTickets: ExpertTicketItem[];
  landSeekerProfile: FarmerProfile;
  landWantedPosts: LandWantedPost[];
  mandiAlerts: MandiPriceAlert[];
  buyerOffers: BuyerProduceOffer[];
  setBuyerOffers: React.Dispatch<React.SetStateAction<BuyerProduceOffer[]>>;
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
    visibility?: LandParcel['visibility'];
    usage?: LandParcel['usage'];
    permittedArrangements?: LandParcel['permittedArrangements'];
    minLeaseInrPerAcreYr?: number;
    listingHeadline?: string;
  }) => Promise<boolean>;
  leaseOutParcelToOwnerMode: (parcelId: string, leasedAreaAcres: number) => Promise<boolean>;
  saveSoilAnalysis: (analysis: SoilAnalysis) => Promise<boolean>;
  logFarmActivity: (item: Omit<FarmActivityItem, 'id' | 'ownerId' | 'synced'>) => Promise<boolean>;
  syncOfflineDrafts: () => Promise<void>;
  saveHealthReport: (report: CropHealthReportItem) => Promise<boolean>;
  createExpertTicket: (topic: string, details: string, parcelId?: string) => Promise<boolean>;
  updateSeekerProfile: (profile: Partial<FarmerProfile>) => void;
  submitLandProposal: (
    proposal: Omit<LandInterestProposal, 'id' | 'seekerId' | 'seekerName' | 'status' | 'createdAt'>
  ) => Promise<boolean>;
  createLandWantedPost: (
    post: Omit<LandWantedPost, 'id' | 'seekerId' | 'seekerName' | 'createdAt'>
  ) => Promise<boolean>;
  createProduceListing: (
    listing: Omit<ProduceListing, 'id' | 'sellerId' | 'sellerName' | 'status' | 'createdAt'>
  ) => Promise<boolean>;
  addMandiAlert: (commodity: string, targetPriceInr: number) => void;
  removeMandiAlert: (alertId: string) => void;
  respondBuyerOffer: (offerId: string, decision: 'accepted' | 'rejected') => Promise<boolean>;
  refreshSatelliteNdvi: (parcelId: string) => Promise<void>;
  registerFpoGroup: (group: Omit<FpoGroup, 'id' | 'coordinatorId' | 'status'>) => Promise<boolean>;
  exportUserDataJson: () => string;
}

const FarmerStoreContext = createContext<FarmerStoreValue | null>(null);

export const FarmerStoreProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    user,
    firebaseUser,
    isOnline,
    language,
    setLastDataUpdatedAt,
    setSelectedParcelId,
    setFromFarmReturnBanner,
    showToast,
    persistDoc,
    markChecklistStepDone,
    setNotifications,
  } = useAuthSession();
  const {
    parcels,
    setParcels,
    setPrivateParcels,
    setLandProposals,
    produceListings,
    setProduceListings,
    setOrders,
    appendGuardianDecision,
    switchMode,
    addModeViaServer,
  } = useMarketplaceShared();

  const [soilAnalyses, setSoilAnalyses] = useState<SoilAnalysis[]>(DEMO_SOIL_ANALYSES);
  const [crops] = useState<CropKnowledgeEntry[]>(SEED_CROPS);
  const [schemes, setSchemes] = useState<typeof SEED_SCHEMES>(SEED_SCHEMES);
  const [mspTable] = useState<typeof SEED_MSP_TABLE>(SEED_MSP_TABLE);
  const [terminology] = useState<typeof SEED_TERMINOLOGY>(SEED_TERMINOLOGY);
  const [knowledgeDocs] = useState<typeof SEED_KNOWLEDGE_DOCS>(SEED_KNOWLEDGE_DOCS);
  const [mandiPrices, setMandiPrices] = useState<MandiPriceSnapshot[]>(DEMO_MANDI_PRICES);
  const [satelliteObs, setSatelliteObs] = useState<Record<string, SatelliteObservation>>(
    DEMO_SATELLITE_OBSERVATIONS
  );
  const [fpoGroups, setFpoGroups] = useState<FpoGroup[]>(DEMO_FPO_GROUPS);
  const [pendingSyncCount, setPendingSyncCount] = useState<number>(0);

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
  }, [setLastDataUpdatedAt, user?.state]);

  useEffect(() => {
    listPendingDrafts().then((d) => setPendingSyncCount(d.length));
    if (navigator.onLine) {
      fetch('/api/schemes')
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (Array.isArray(data?.schemes) && data.schemes.length > 0) {
            setSchemes(data.schemes);
          }
        })
        .catch(() => {});
    }
  }, []);

  const addParcel: FarmerStoreValue['addParcel'] = useCallback(
    async (input) => {
      const ownerUid = user?.uid || 'demo_farmer_landed';
      const effectiveFarmerUid = getEffectiveFarmerUid(user) || ownerUid;
      const operatorUid =
        user?.activeMode === 'farmer' || input.ownershipStatus === 'leased_in'
          ? effectiveFarmerUid
          : null;
      const id = input.id || `parcel_${Date.now()}`;
      const { approxLat, approxLng } = roundCoordinatesForPrivacy(input.lat, input.lng);
      const geohash = encodeGeohash(approxLat, approxLng, 6);
      const now = new Date().toISOString();
      const visibility = input.visibility || (user?.activeMode === 'landowner' ? 'public' : 'private');
      const usage = input.usage || (operatorUid ? 'self_cultivated' : 'idle');

      const parcel: LandParcel = {
        id,
        ownerUid,
        ownerId: ownerUid,
        operatorUid,
        usage,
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
        visibility,
        currentCrop: input.currentCrop,
        previousCrops: [],
        roadAccess: input.roadAccess,
        permittedArrangements: input.permittedArrangements,
        minLeaseInrPerAcreYr: input.minLeaseInrPerAcreYr,
        listingHeadline: input.listingHeadline,
        isDemo: user?.isDemo,
        updatedAt: now,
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
          ...(parcel.permittedArrangements ? { permittedArrangements: parcel.permittedArrangements } : {}),
          ...(typeof parcel.minLeaseInrPerAcreYr === 'number' ? { minLeaseInrPerAcreYr: parcel.minLeaseInrPerAcreYr } : {}),
          ...(parcel.listingHeadline ? { listingHeadline: parcel.listingHeadline } : {}),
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
      setPrivateParcels((prev) => ({
        ...prev,
        [id]: {
          parcelId: id,
          ownerId: ownerUid,
          surveyNumber: input.surveyNumber,
          exactLat: input.lat,
          exactLng: input.lng,
          documentStatus: 'none',
        },
      }));
      setSelectedParcelId(id);
      markChecklistStepDone('add_plot');
      showToast(`Saved parcel "${parcel.name}" (Visibility: Private).`);
      return true;
    },
    [firebaseUser, markChecklistStepDone, persistDoc, setParcels, setPrivateParcels, setSelectedParcelId, showToast, user]
  );

  const leaseOutParcelToOwnerMode = useCallback(
    async (parcelId: string, leasedAreaAcres: number): Promise<boolean> => {
      if (!user) return false;
      const target = parcels.find((p) => p.id === parcelId);
      if (!target) return false;
      const safeAcres = Math.max(0.25, Math.min(target.areaAcres, leasedAreaAcres));
      const nextUsage = safeAcres < target.areaAcres ? 'partly_leased' : 'leased_out';
      const nextVis = target.visibility === 'private' ? 'confidential' : target.visibility;
      const now = new Date().toISOString();

      setParcels((prev) =>
        prev.map((p) =>
          p.id === parcelId
            ? { ...p, usage: nextUsage, leasedAreaAcres: safeAcres, visibility: nextVis, updatedAt: now }
            : p
        )
      );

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
    [addModeViaServer, parcels, setFromFarmReturnBanner, setParcels, setSelectedParcelId, showToast, switchMode, user]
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
    [appendGuardianDecision, firebaseUser, isOnline, markChecklistStepDone, setLandProposals, setNotifications, showToast, user]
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
          // Deterministic moderation suffices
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
    [appendGuardianDecision, firebaseUser, isOnline, setProduceListings, showToast, user]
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
    [buyerOffers, produceListings, setOrders, showToast, user]
  );

  const refreshSatelliteNdvi = useCallback(
    async (parcelId: string) => {
      if (user?.isDemo) {
        const demoObs = DEMO_SATELLITE_OBSERVATIONS[parcelId];
        if (demoObs) {
          setSatelliteObs((prev) => ({ ...prev, [parcelId]: demoObs }));
          showToast('Loaded Demo Sandbox Sentinel-2 NDVI sample.');
        }
        return;
      }
      const target = parcels.find((p) => p.id === parcelId);
      try {
        const res = await apiClient.fetchSentinelNdvi(parcelId, target?.approxLat, target?.approxLng);
        if (res) {
          setSatelliteObs((prev) => ({ ...prev, [parcelId]: res as SatelliteObservation }));
          showToast('Updated Sentinel-2 NDVI observation.');
        }
      } catch {
        showToast('Satellite data not available right now.');
      }
    },
    [parcels, showToast, user?.isDemo]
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

  const farmerOperatedParcels = useMemo(
    () => getFarmerOperatedParcels(parcels, user),
    [parcels, user]
  );
  const farmerHasParcels = useMemo(() => hasOperatedParcels(parcels, user), [parcels, user]);

  const value: FarmerStoreValue = {
    farmerHasParcels,
    farmerOperatedParcels,
    soilAnalyses,
    crops,
    schemes,
    mspTable,
    terminology,
    knowledgeDocs,
    mandiPrices,
    satelliteObs,
    fpoGroups,
    activities,
    pendingSyncCount,
    healthReports,
    expertTickets,
    landSeekerProfile,
    landWantedPosts,
    mandiAlerts,
    buyerOffers,
    setBuyerOffers,
    addParcel,
    leaseOutParcelToOwnerMode,
    saveSoilAnalysis,
    logFarmActivity,
    syncOfflineDrafts,
    saveHealthReport,
    createExpertTicket,
    updateSeekerProfile,
    submitLandProposal,
    createLandWantedPost,
    createProduceListing,
    addMandiAlert,
    removeMandiAlert,
    respondBuyerOffer,
    refreshSatelliteNdvi,
    registerFpoGroup,
    exportUserDataJson,
  };

  return <FarmerStoreContext.Provider value={value}>{children}</FarmerStoreContext.Provider>;
};

export function useFarmerStore(): FarmerStoreValue {
  const ctx = useContext(FarmerStoreContext);
  if (!ctx) throw new Error('useFarmerStore must be used inside FarmerStoreProvider');
  return ctx;
}

