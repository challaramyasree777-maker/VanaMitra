import React, { createContext, useCallback, useContext, useState } from 'react';
import type {
  CompanyRecord,
  CompanyTeamMember,
  LandBid,
  OrderState,
  ProcurementRate,
  ProcurementRequest,
  ProduceOrder,
} from '../../domain/types';
import { DEMO_PROCUREMENT_RATES } from '../../domain/seedData';
import {
  REGISTRY_DISCLAIMER_TEXT,
  evaluateCompanyPermissions,
  runDeterministicCompanyChecks,
} from '../../domain/guardianEngine';
import { canTransitionOrderState, computeTrustSignal } from '../../domain/marketplaceEngine';
import { apiClient } from '../../services/apiClient';
import { useAuthSession } from '../../shared/context/AuthSessionContext';
import { useMarketplaceShared } from '../../shared/context/MarketplaceSharedContext';
import { useFarmerStore } from '../farmer/FarmerStore';

export interface CompanyStoreValue {
  procurementRates: ProcurementRate[];
  procurementRequests: ProcurementRequest[];
  companyTeamMembers: CompanyTeamMember[];
  submitBid: (bid: Omit<LandBid, 'id' | 'createdAt' | 'updatedAt' | 'versions'>) => Promise<boolean>;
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
  createProduceOrder: (
    listingId: string,
    quantityQuintals: number,
    agreedPricePerQuintalInr: number
  ) => Promise<ProduceOrder | null>;
  advanceProduceOrder: (orderId: string, toState: OrderState, extra?: Partial<ProduceOrder>) => Promise<boolean>;
  submitBuyerOffer: (
    listingId: string,
    quantityQuintals: number,
    offerPriceInrPerQuintal: number,
    note: string
  ) => Promise<boolean>;
  publishProcurementRequest: (
    req: Omit<ProcurementRequest, 'id' | 'status' | 'createdAt'>
  ) => Promise<boolean>;
  inviteTeamMember: (member: Omit<CompanyTeamMember, 'id' | 'status' | 'addedAt'>) => void;
}

const CompanyStoreContext = createContext<CompanyStoreValue | null>(null);

export const CompanyStoreProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    user,
    firebaseUser,
    isOnline,
    setSaveError,
    showToast,
    persistDoc,
    markChecklistStepDone,
    setNotifications,
  } = useAuthSession();
  const {
    companies,
    setCompanies,
    bids,
    setBids,
    produceListings,
    orders,
    setOrders,
    setTrustSignals,
    appendGuardianDecision,
  } = useMarketplaceShared();
  const { setBuyerOffers } = useFarmerStore();

  const [procurementRates, setProcurementRates] = useState<ProcurementRate[]>(DEMO_PROCUREMENT_RATES);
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

  const submitBid = useCallback(
    async (bidInput: Omit<LandBid, 'id' | 'createdAt' | 'updatedAt' | 'versions'>): Promise<boolean> => {
      if (!isOnline) {
        setSaveError({ message: 'Offers cannot be submitted offline. Please reconnect first.' });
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
            companyLegalName: company?.legalName || user?.name,
            parcelId: bidInput.parcelId,
            activeBidCount,
          });
          if (remote?.errorCode || remote?.allowed === false) {
            const msg = remote?.message || remote?.errorCode || 'Offer blocked by Guardian checks.';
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
      const maskedLabel = bidInput.maskedBidderLabel.toLowerCase().includes('not verified')
        ? bidInput.maskedBidderLabel
        : perm.trustTier === 'system_checked'
          ? `${bidInput.maskedBidderLabel} · Documents checked by system`
          : `${bidInput.maskedBidderLabel} · Not verified`;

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
            notes: bidInput.conditions || 'Initial offer',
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
        ruleId: perm.trustTier === 'system_checked' ? 'BID_SYSTEM_CHECKED_ALLOWED' : 'BID_UNVERIFIED_ALLOWED_WITH_WARNING',
        reason: `Offer submitted under ${perm.trustTier} tier. Owner sees verification status before sharing details.`,
        reasonCode: 'BID_ALLOWED_WITH_WARNING',
        inputSummary: `parcel=${bidInput.parcelId}, amount=${bidInput.amountPerAcreInr}`,
        modelId: 'deterministic_rules_v1',
        reversible: true,
        timestamp: now,
      });
      setNotifications((prev) => [
        {
          id: `notif_${Date.now()}`,
          title: 'Private Offer Submitted',
          body: `₹${bidInput.amountPerAcreInr.toLocaleString('en-IN')}/acre offer sent privately to landowner.`,
          category: 'bid',
          createdAt: now,
          read: false,
        },
        ...prev,
      ]);
      showToast('Offer submitted privately to landowner.');
      return true;
    },
    [appendGuardianDecision, bids, companies, firebaseUser, isOnline, persistDoc, setBids, setNotifications, setSaveError, showToast, user?.isDemo, user?.name]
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
            : failErrors[0] || 'Not verified. Check before sharing details.',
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
        showToast('Documents checked by system (badge unlocked).');
        return { ok: true, trustTier: outcome.trustTier };
      }

      showToast(failErrors[0] || 'Saved company profile (optional badge pending).');
      return { ok: false, errors: failErrors, trustTier: outcome.trustTier };
    },
    [appendGuardianDecision, companies, firebaseUser, isOnline, markChecklistStepDone, setCompanies, setTrustSignals, showToast, user]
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
    [isOnline, produceListings, setOrders, setSaveError, showToast, user]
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
    [orders, setOrders, setSaveError, showToast]
  );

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
      const offer = {
        id: `bof_${Date.now()}`,
        listingId,
        crop: listing.crop,
        buyerId: user?.uid || 'demo_company_user',
        buyerLabel: user?.name || 'Agro Buyer',
        quantityQuintals,
        offerPriceInrPerQuintal,
        note: note.trim() || 'Standard grade FAQ collection pickup.',
        status: 'pending' as const,
        createdAt: new Date().toISOString(),
      };
      setBuyerOffers((prev) => [offer, ...prev]);
      showToast(`Offer sent on ${listing.crop} lot at ₹${offerPriceInrPerQuintal}/qtl.`);
      return true;
    },
    [isOnline, produceListings, setBuyerOffers, setSaveError, showToast, user]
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

  const value: CompanyStoreValue = {
    procurementRates,
    procurementRequests,
    companyTeamMembers,
    submitBid,
    submitCompanyVerification,
    publishProcurementRate,
    createProduceOrder,
    advanceProduceOrder,
    submitBuyerOffer,
    publishProcurementRequest,
    inviteTeamMember,
  };

  return <CompanyStoreContext.Provider value={value}>{children}</CompanyStoreContext.Provider>;
};

export function useCompanyStore(): CompanyStoreValue {
  const ctx = useContext(CompanyStoreContext);
  if (!ctx) throw new Error('useCompanyStore must be used inside CompanyStoreProvider');
  return ctx;
}

