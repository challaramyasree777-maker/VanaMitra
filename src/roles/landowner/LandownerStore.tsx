import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import type {
  DealState,
  LandAuditReport,
  LandBid,
  LandParcel,
  LanguageCode,
  ParcelVisibility,
  PartnershipDeal,
  TranslatedMessage,
} from '../../domain/types';
import { buildDisputeEvidencePack, moderateContentDeterministic } from '../../domain/guardianEngine';
import { getEffectiveFarmerUid, getLandownerOwnedParcels } from '../../domain/modeState';
import { canTransitionDealState } from '../../domain/marketplaceEngine';
import { apiClient } from '../../services/apiClient';
import { useAuthSession } from '../../shared/context/AuthSessionContext';
import { useMarketplaceShared } from '../../shared/context/MarketplaceSharedContext';
import type { VisibilityLogItem } from '../../shared/context/AppContextTypes';

export interface LandownerStoreValue {
  landownerOwnedParcels: LandParcel[];
  visibilityLogs: VisibilityLogItem[];
  landAudits: Record<string, LandAuditReport>;
  updateParcelVisibility: (parcelId: string, visibility: ParcelVisibility) => Promise<boolean>;
  farmOwnedParcelMyself: (parcelId: string) => Promise<boolean>;
  saveLandAudit: (audit: LandAuditReport) => void;
  acceptLandProposal: (proposalId: string) => Promise<boolean>;
  updateBidStatus: (
    bidId: string,
    nextStatus: LandBid['status'],
    counterAmountInr?: number,
    note?: string
  ) => Promise<boolean>;
  acceptCompanyRiskForDeal: (bidId: string) => Promise<boolean>;
  acceptBidToDeal: (bidId: string) => Promise<PartnershipDeal | null>;
  transitionDeal: (
    dealId: string,
    toState: DealState,
    note: string,
    updates?: Partial<PartnershipDeal>
  ) => Promise<boolean>;
  confirmOfflineSign: (dealId: string, party: 'owner' | 'partner') => Promise<boolean>;
  toggleDealMilestone: (dealId: string, milestoneId: string) => void;
  disputeDeal: (dealId: string) => Promise<PartnershipDeal | null>;
  sendTranslatedMessage: (conversationId: string, text: string) => Promise<boolean>;
}

const LandownerStoreContext = createContext<LandownerStoreValue | null>(null);

export const LandownerStoreProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    user,
    firebaseUser,
    isOnline,
    language,
    setSelectedParcelId,
    setFromFarmReturnBanner,
    setSaveError,
    showToast,
    persistDoc,
    markChecklistStepDone,
  } = useAuthSession();
  const {
    parcels,
    setParcels,
    bids,
    setBids,
    deals,
    setDeals,
    landProposals,
    setLandProposals,
    setMessages,
    appendGuardianDecision,
    switchMode,
    addModeViaServer,
  } = useMarketplaceShared();

  const [visibilityLogs, setVisibilityLogs] = useState<VisibilityLogItem[]>([]);
  const [landAudits, setLandAudits] = useState<Record<string, LandAuditReport>>({});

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
    [firebaseUser, markChecklistStepDone, parcels, persistDoc, setParcels, showToast]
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
    [addModeViaServer, parcels, setFromFarmReturnBanner, setParcels, setSelectedParcelId, showToast, switchMode, user]
  );

  const saveLandAudit = useCallback(
    (audit: LandAuditReport) => {
      setLandAudits((prev) => ({ ...prev, [audit.parcelId]: audit }));
      markChecklistStepDone('run_audit');
    },
    [markChecklistStepDone]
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
    [landProposals, setLandProposals, setParcels, showToast]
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
      showToast(`Offer updated to ${nextStatus.replace('_', ' ')}.`);
      return true;
    },
    [bids, markChecklistStepDone, parcels, setBids, showToast]
  );

  const acceptCompanyRiskForDeal = useCallback(
    async (bidId: string): Promise<boolean> => {
      const target = bids.find((b) => b.id === bidId);
      if (!target) return false;
      const now = new Date().toISOString();
      if (isOnline && firebaseUser && !user?.isDemo) {
        try {
          await apiClient.acceptCompanyRisk({ bidId, accepted: true });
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
          'Landowner acknowledged verification warning before revealing exact parcel details / contact.',
        reasonCode: 'OWNER_RISK_ACCEPTED',
        inputSummary: `bidId=${bidId}, bidderTier=${target.bidderTrustTier || 'registered'}`,
        modelId: 'deterministic_rules_v1',
        reversible: true,
        timestamp: now,
      });
      return true;
    },
    [appendGuardianDecision, bids, firebaseUser, isOnline, setBids, user?.isDemo, user?.uid]
  );

  const acceptBidToDeal = useCallback(
    async (bidId: string): Promise<PartnershipDeal | null> => {
      const target = bids.find((b) => b.id === bidId);
      if (!target) return null;
      const tier = target.bidderTrustTier || 'registered';
      if (!target.ownerRiskAccepted) {
        setSaveError({
          message:
            'This company is not independently verified. Acknowledge the notice before accepting to talk.',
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
            note: 'Owner accepted offer to start talking after reviewing verification notice.',
          },
        ],
        createdAt: now,
        updatedAt: now,
      };
      setDeals((prev) => [deal, ...prev]);
      showToast('Offer accepted to talk (non-binding). Prepare Agreement Draft next.');
      return deal;
    },
    [bids, language, parcels, setDeals, setSaveError, showToast, updateBidStatus, user?.uid]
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
    [deals, setDeals, setParcels, setSaveError, showToast, user?.uid]
  );

  const confirmOfflineSign = useCallback(
    async (dealId: string, party: 'owner' | 'partner'): Promise<boolean> => {
      const target = deals.find((d) => d.id === dealId);
      if (!target) return false;
      if (target.frozen || target.status === 'disputed') {
        setSaveError({ message: 'Deal is frozen while disputed; offline signatures are locked.' });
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
    [deals, setDeals, setParcels, setSaveError, showToast, user?.uid]
  );

  const toggleDealMilestone = useCallback(
    (dealId: string, milestoneId: string) => {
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
    },
    [setDeals]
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
    [appendGuardianDecision, deals, firebaseUser, isOnline, setDeals, showToast, user?.isDemo, user?.uid]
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
    [appendGuardianDecision, firebaseUser, isOnline, language, setMessages, showToast, user]
  );

  const landownerOwnedParcels = useMemo(
    () => getLandownerOwnedParcels(parcels, user),
    [parcels, user]
  );

  const value: LandownerStoreValue = {
    landownerOwnedParcels,
    visibilityLogs,
    landAudits,
    updateParcelVisibility,
    farmOwnedParcelMyself,
    saveLandAudit,
    acceptLandProposal,
    updateBidStatus,
    acceptCompanyRiskForDeal,
    acceptBidToDeal,
    transitionDeal,
    confirmOfflineSign,
    toggleDealMilestone,
    disputeDeal,
    sendTranslatedMessage,
  };

  return (
    <LandownerStoreContext.Provider value={value}>{children}</LandownerStoreContext.Provider>
  );
};

export function useLandownerStore(): LandownerStoreValue {
  const ctx = useContext(LandownerStoreContext);
  if (!ctx) throw new Error('useLandownerStore must be used inside LandownerStoreProvider');
  return ctx;
}
