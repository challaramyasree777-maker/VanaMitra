import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, User as FirebaseUser } from 'firebase/auth';
import { collection, doc, getDoc, getDocs, limit, query, setDoc, where } from 'firebase/firestore';
import i18n, { syncDocumentLanguageMetadata } from '../../i18n';
import { IS_DEMO_ENABLED } from '../config/demoGuard';
import type {
  AppMode,
  CompanyRecord,
  GuardianDecisionLog,
  HelpingFarmerSession,
  JobRunRecord,
  LandBid,
  LandParcel,
  LanguageCode,
  OwnerInboxMessage,
  ParcelPrivateDetail,
  PartnershipDeal,
  ProduceListing,
  ProduceOrder,
  StartIntent,
  TranslatedMessage,
  TrustSignal,
  UserAccount,
} from '../../domain/types';
import {
  DEMO_BIDS,
  DEMO_COMPANIES,
  DEMO_DEALS,
  DEMO_GUARDIAN_DECISIONS,
  DEMO_JOB_RUNS,
  DEMO_MESSAGES,
  DEMO_ORDERS,
  DEMO_PARCELS,
  DEMO_PRIVATE_PARCELS,
  DEMO_PRODUCE_LISTINGS,
  DEMO_TRUST_SIGNALS,
  DEMO_USERS,
} from '../../domain/seedData';
import {
  REGISTRY_DISCLAIMER_TEXT,
  applyCompanyReportDowngrade,
  processIndependentReports,
} from '../../domain/guardianEngine';
import {
  getFarmerOperatedParcels,
  getLandownerOwnedParcels,
  isCompanyVerifiedForUser,
  normalizeUserAccount,
  startIntentToInitialMode,
} from '../../domain/modeState';
import { evaluateRouteGuard, getDefaultRouteForMode, RouteGuardResult } from '../../domain/routing';
import { sanitizeForDatabase } from '../../domain/validators';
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
} from '../../services/firebaseClient';
import { apiClient } from '../../services/apiClient';
import { useAuthSession } from './AuthSessionContext';
import type {
  AuthResolutionResult,
  DemoUserKey,
  LandInterestProposal,
  SystemTelemetryState,
} from './AppContextTypes';

export interface MarketplaceSharedContextValue {
  parcels: LandParcel[];
  setParcels: React.Dispatch<React.SetStateAction<LandParcel[]>>;
  privateParcels: Record<string, ParcelPrivateDetail>;
  setPrivateParcels: React.Dispatch<React.SetStateAction<Record<string, ParcelPrivateDetail>>>;
  companies: CompanyRecord[];
  setCompanies: React.Dispatch<React.SetStateAction<CompanyRecord[]>>;
  companyVerification: { verified: boolean; company: CompanyRecord | null };
  bids: LandBid[];
  setBids: React.Dispatch<React.SetStateAction<LandBid[]>>;
  deals: PartnershipDeal[];
  setDeals: React.Dispatch<React.SetStateAction<PartnershipDeal[]>>;
  landProposals: LandInterestProposal[];
  setLandProposals: React.Dispatch<React.SetStateAction<LandInterestProposal[]>>;
  produceListings: ProduceListing[];
  setProduceListings: React.Dispatch<React.SetStateAction<ProduceListing[]>>;
  orders: ProduceOrder[];
  setOrders: React.Dispatch<React.SetStateAction<ProduceOrder[]>>;
  messages: TranslatedMessage[];
  setMessages: React.Dispatch<React.SetStateAction<TranslatedMessage[]>>;
  trustSignals: Record<string, TrustSignal>;
  setTrustSignals: React.Dispatch<React.SetStateAction<Record<string, TrustSignal>>>;
  guardianDecisions: GuardianDecisionLog[];
  appendGuardianDecision: (log: GuardianDecisionLog) => void;
  jobRuns: JobRunRecord[];
  ownerInbox: OwnerInboxMessage[];
  systemTelemetry: SystemTelemetryState;
  suspendedTargets: Record<string, boolean>;
  routeGuard: RouteGuardResult;
  activeMode: AppMode;
  activeScreenLabel: string;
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
}

const MarketplaceSharedContext = createContext<MarketplaceSharedContextValue | null>(null);

export const MarketplaceSharedProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    user,
    setUser,
    firebaseUser,
    setFirebaseUser,
    isOnline,
    setLastDataUpdatedAt,
    setLanguageState,
    dialect,
    setDialect,
    setPinLocked,
    parsedRoute,
    navigate,
    setSelectedParcelId,
    setFromFarmReturnBanner,
    setSaveError,
    showToast,
    persistUserLocal,
    persistDoc,
    setAuditLogs,
    setDataSources,
  } = useAuthSession();

  const [parcels, setParcels] = useState<LandParcel[]>(DEMO_PARCELS);
  const [privateParcels, setPrivateParcels] = useState<Record<string, ParcelPrivateDetail>>(DEMO_PRIVATE_PARCELS);
  const [companies, setCompanies] = useState<CompanyRecord[]>(DEMO_COMPANIES);
  const [bids, setBids] = useState<LandBid[]>(DEMO_BIDS);
  const [deals, setDeals] = useState<PartnershipDeal[]>(DEMO_DEALS);
  const [produceListings, setProduceListings] = useState<ProduceListing[]>(DEMO_PRODUCE_LISTINGS);
  const [orders, setOrders] = useState<ProduceOrder[]>(DEMO_ORDERS);
  const [messages, setMessages] = useState<TranslatedMessage[]>(DEMO_MESSAGES);
  const [trustSignals, setTrustSignals] = useState<Record<string, TrustSignal>>(DEMO_TRUST_SIGNALS);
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

  const [guardianDecisions, setGuardianDecisions] = useState<GuardianDecisionLog[]>(DEMO_GUARDIAN_DECISIONS);
  const [jobRuns, setJobRuns] = useState<JobRunRecord[]>(DEMO_JOB_RUNS);
  const [ownerInbox, setOwnerInbox] = useState<OwnerInboxMessage[]>([]);
  const [systemTelemetry, setSystemTelemetry] = useState<SystemTelemetryState>({
    aiModels: null,
    sharedStore: null,
    voiceUsage: null,
  });
  const [suspendedTargets, setSuspendedTargets] = useState<Record<string, boolean>>({});
  const [reportedTargetActors, setReportedTargetActors] = useState<Record<string, string[]>>({});

  const appendGuardianDecision = useCallback((log: GuardianDecisionLog) => {
    setGuardianDecisions((prev) => [log, ...prev]);
  }, []);

  const companyVerification = useMemo(
    () => isCompanyVerifiedForUser(user, companies),
    [companies, user]
  );

  useEffect(() => {
    if (!user) return;
    if (typeof window !== 'undefined' && (window.location.pathname === '/' || window.location.pathname === '')) {
      const def = getDefaultRouteForMode(user.lastMode || user.activeMode, companyVerification.verified);
      navigate(def, true);
    }
  }, [companyVerification.verified, navigate, user]);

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
          const qPublic = query(
            collection(db, 'landParcels'),
            where('visibility', '==', 'public'),
            limit(50)
          );
          const qBidsOwner = query(
            collection(db, 'landBids'),
            where('parcelOwnerId', '==', fbUser.uid),
            limit(50)
          );
          const qBidsBidder = query(
            collection(db, 'landBids'),
            where('bidderUserId', '==', fbUser.uid),
            limit(50)
          );
          const emptySnap = { docs: [] as Array<{ data: () => unknown }> };
          const [pSnap, opSnap, pubSnap, bOwnerSnap, bBidderSnap] = await Promise.all([
            getDocs(qOwner).catch(() => emptySnap),
            getDocs(qOperator).catch(() => emptySnap),
            getDocs(qPublic).catch(() => emptySnap),
            getDocs(qBidsOwner).catch(() => emptySnap),
            getDocs(qBidsBidder).catch(() => emptySnap),
          ]);
          const loadedMap = new Map<string, LandParcel>();
          for (const d of [...pSnap.docs, ...opSnap.docs, ...pubSnap.docs]) {
            const p = d.data() as LandParcel;
            if (p && p.id) loadedMap.set(p.id, p);
          }
          const loaded = Array.from(loadedMap.values());
          if (loaded.length > 0) {
            setParcels((prev) => {
              const ids = new Set(loaded.map((l) => l.id));
              return [...loaded, ...prev.filter((p) => !ids.has(p.id))];
            });
            setLastDataUpdatedAt(new Date().toISOString());
          }
          const bidMap = new Map<string, LandBid>();
          for (const d of [...bOwnerSnap.docs, ...bBidderSnap.docs]) {
            const b = d.data() as LandBid;
            if (b && b.id) bidMap.set(b.id, b);
          }
          const loadedBids = Array.from(bidMap.values());
          if (loadedBids.length > 0) {
            setBids((prev) => {
              const ids = new Set(loadedBids.map((b) => b.id));
              return [...loadedBids, ...prev.filter((b) => !ids.has(b.id))];
            });
          }
        } catch (err) {
          console.warn('Firestore profile lookup skipped:', err);
        }
      }
    });
    return () => unsub();
  }, [setDialect, setFirebaseUser, setLanguageState, setLastDataUpdatedAt, setUser, user?.isDemo]);

  const enterDemoMode = useCallback(
    (roleKey: DemoUserKey, chosenLang?: LanguageCode) => {
      if (!IS_DEMO_ENABLED) return;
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
    [companies, navigate, parcels, persistUserLocal, setLanguageState, setSelectedParcelId, showToast]
  );

  const completeOnboardingUser: MarketplaceSharedContextValue['completeOnboardingUser'] = useCallback(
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
            // Local state preserved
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
      navigate(getDefaultRouteForMode(initialMode, false));
      showToast('Welcome to VanaMitra!');
      return true;
    },
    [dialect, firebaseUser, navigate, persistUserLocal, setLanguageState, setSaveError, setSelectedParcelId, showToast]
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
    [companies, navigate, persistUserLocal, setFirebaseUser, setLanguageState, showToast]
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
  }, [navigate, persistUserLocal, setFromFarmReturnBanner, setPinLocked]);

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
    [companies, firebaseUser, navigate, parcels, persistUserLocal, setAuditLogs, setSaveError, setSelectedParcelId, showToast, user]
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
    [addModeViaServer, companies, firebaseUser, navigate, parcels, persistDoc, persistUserLocal, setSelectedParcelId, user]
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
    [navigate, parcels, persistUserLocal, setSelectedParcelId, showToast, user]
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
  }, [companyVerification.verified, navigate, parcels, persistUserLocal, setSelectedParcelId, showToast, user]);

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
          await apiClient.submitReport({ targetType, targetId, reason });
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
      if (Array.isArray(sum?.decisions) && sum.decisions.length > 0) setGuardianDecisions(sum.decisions);
      if (Array.isArray(sum?.jobRuns) && sum.jobRuns.length > 0) setJobRuns(sum.jobRuns);
      if (Array.isArray(sum?.dataSources) && sum.dataSources.length > 0) setDataSources(sum.dataSources);
      if (Array.isArray(sum?.ownerInbox)) setOwnerInbox(sum.ownerInbox);
      setSystemTelemetry({
        aiModels: sum?.aiModels || null,
        sharedStore: sum?.sharedStore || null,
        voiceUsage: sum?.voiceUsage || null,
      });
    } catch {
      // Retain local telemetry
    }
  }, [firebaseUser, setDataSources, user?.isAdmin, user?.isDemo, user?.isOwner]);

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

  const activeScreenLabel = useMemo(() => {
    if (!user) return 'onboarding';
    return `${activeMode} / ${parsedRoute.section}`;
  }, [activeMode, parsedRoute.section, user]);

  const value: MarketplaceSharedContextValue = {
    parcels,
    setParcels,
    privateParcels,
    setPrivateParcels,
    companies,
    setCompanies,
    companyVerification,
    bids,
    setBids,
    deals,
    setDeals,
    landProposals,
    setLandProposals,
    produceListings,
    setProduceListings,
    orders,
    setOrders,
    messages,
    setMessages,
    trustSignals,
    setTrustSignals,
    guardianDecisions,
    appendGuardianDecision,
    jobRuns,
    ownerInbox,
    systemTelemetry,
    suspendedTargets,
    routeGuard,
    activeMode,
    activeScreenLabel,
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
    submitContentReport,
    emergencySuspendRestore,
    refreshGovernanceSummary,
  };

  return (
    <MarketplaceSharedContext.Provider value={value}>{children}</MarketplaceSharedContext.Provider>
  );
};

export function useMarketplaceShared(): MarketplaceSharedContextValue {
  const ctx = useContext(MarketplaceSharedContext);
  if (!ctx) throw new Error('useMarketplaceShared must be used inside MarketplaceSharedProvider');
  return ctx;
}

