import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Camera,
  CheckCircle2,
  Download,
  Eye,
  FileText,
  Flag,
  Gavel,
  HelpCircle,
  Landmark,
  Languages,
  Lock,
  MapPin,
  Scale,
  ShieldAlert,
  Sparkles,
  Sprout,
  Trash2,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { LandAuditReport, LandBid, ParcelVisibility } from '../../domain/types';
import { formatINR } from '../../domain/calculators';
import { getFirstRunChecklist } from '../../domain/modeState';
import { apiClient } from '../../services/apiClient';
import { useApp } from '../../context/AppContext';
import { useRegisterAction } from '../../voice/VoiceContext';
import { TrafficLightStatus } from '../common/AgronomyVisuals';
import { LeafletParcelMap } from '../common/LeafletParcelMap';
import { TransparencyAppealSheet } from '../common/TransparencyAppealSheet';
import { LandOfferWizard, compressStripExifPhoto } from './LandOfferWizard';
import { DataBadge } from '../../shared/DataBadge';
import { Button, Card, Chip, EmptyState, Field, INPUT_CLASS, Sheet, Stat } from '../ui';

export const LandownerWorkspace: React.FC = () => {
  const { t } = useTranslation();
  const {
    user,
    language,
    parsedRoute,
    currentPath,
    navigate,
    switchMode,
    landownerOwnedParcels,
    privateParcels,
    selectedParcelId,
    setSelectedParcelId,
    addParcel,
    updateParcelVisibility,
    visibilityLogs,
    fromFarmReturnBanner,
    dismissFromFarmBanner,
    farmOwnedParcelMyself,
    markChecklistStepDone,
    landAudits,
    saveLandAudit,
    landProposals,
    acceptLandProposal,
    bids,
    updateBidStatus,
    acceptBidToDeal,
    acceptCompanyRiskForDeal,
    deals,
    transitionDeal,
    confirmOfflineSign,
    toggleDealMilestone,
    disputeDeal,
    submitContentReport,
    messages,
    sendTranslatedMessage,
  } = useApp();

  const activeSection =
    parsedRoute.section === 'land' || parsedRoute.section === 'offers'
      ? parsedRoute.section
      : 'home';

  const activeParcel = useMemo(
    () =>
      landownerOwnedParcels.find((p) => p.id === selectedParcelId) ||
      landownerOwnedParcels[0] ||
      null,
    [landownerOwnedParcels, selectedParcelId]
  );
  const privateDetail = activeParcel ? privateParcels[activeParcel.id] : undefined;

  const [landSubTool, setLandSubTool] = useState<'visibility' | 'audit'>('visibility');
  const [offersTab, setOffersTab] = useState<'bids' | 'proposals' | 'deals' | 'messages'>('bids');
  const [compareBidsMode, setCompareBidsMode] = useState(false);
  const [auditBusy, setAuditBusy] = useState(false);
  const [counterInput, setCounterInput] = useState<Record<string, string>>({});
  const [draftBusy, setDraftBusy] = useState<string | null>(null);
  const [chatText, setChatText] = useState('');
  const [showOriginalMap, setShowOriginalMap] = useState<Record<string, boolean>>({});
  const [virtualPoolingOptIn, setVirtualPoolingOptIn] = useState(false);
  const [riskModalBid, setRiskModalBid] = useState<LandBid | null>(null);
  const [riskAckChecked, setRiskAckChecked] = useState(false);
  const [wizardOpen, setWizardOpen] = useState(false);
  const [parcelPhotos, setParcelPhotos] = useState<Record<string, string[]>>({});
  const [whyTarget, setWhyTarget] = useState<{
    targetType: 'company' | 'parcel' | 'land_interest' | 'message' | 'deal';
    targetId: string;
    targetLabel?: string;
  } | null>(null);

  const downloadEvidencePack = (dealId: string, text: string) => {
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vanamitra-dispute-${dealId}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const toolParam = params.get('tool');
    const tabParam = params.get('tab');
    if (toolParam === 'audit') setLandSubTool('audit');
    if (
      tabParam === 'bids' ||
      tabParam === 'proposals' ||
      tabParam === 'deals' ||
      tabParam === 'messages'
    ) {
      setOffersTab(tabParam);
    }
  }, [currentPath]);

  const parcelBids = useMemo(
    () =>
      bids.filter(
        (b) =>
          landownerOwnedParcels.some((op) => op.id === b.parcelId) ||
          b.parcelOwnerId === user?.uid ||
          (user?.isDemo && b.parcelOwnerId === 'demo_landowner')
      ),
    [bids, landownerOwnedParcels, user?.isDemo, user?.uid]
  );

  const incomingProposals = useMemo(
    () =>
      landProposals.filter(
        (pr) =>
          landownerOwnedParcels.some((op) => op.id === pr.parcelId) ||
          user?.isDemo
      ),
    [landProposals, landownerOwnedParcels, user?.isDemo]
  );

  const runRemoteAudit = async () => {
    if (!activeParcel) return;
    setAuditBusy(true);
    try {
      const [grids, weather, facilities] = await Promise.all([
        apiClient.fetchSoilGrids(activeParcel.approxLat, activeParcel.approxLng).catch(() => null),
        apiClient.fetchWeather(activeParcel.approxLat, activeParcel.approxLng).catch(() => null),
        apiClient.fetchFacilities(activeParcel.approxLat, activeParcel.approxLng).catch(() => null),
      ]);

      const nearbyList = Array.isArray(facilities?.facilities) ? facilities.facilities : [];
      const aiRec = await apiClient
        .fetchLandRecommendations({
          parcelName: activeParcel.name,
          district: activeParcel.district,
          state: activeParcel.state,
          areaAcres: activeParcel.areaAcres,
          soilType: activeParcel.soilType,
          waterSource: activeParcel.waterSource,
          roadAccess: activeParcel.roadAccess,
          facilities: nearbyList,
          soilGridsPh: grids?.ph,
          rainNext3DaysMm: weather?.next3DaysRainMm,
          language,
        })
        .catch(() => null);

      const soilScore =
        activeParcel.soilType.toLowerCase().includes('black') ||
        activeParcel.soilType.toLowerCase().includes('loam')
          ? 76
          : 60;
      const waterScore = activeParcel.waterSource === 'rainfed' ? 42 : 78;
      const accessScore =
        activeParcel.roadAccess === 'paved'
          ? 84
          : activeParcel.roadAccess === 'kuccha'
            ? 62
            : 38;
      const altScore = 74;

      const baseRentMin = activeParcel.waterSource === 'rainfed' ? 9000 : 18000;
      const baseRentMax = activeParcel.waterSource === 'rainfed' ? 16000 : 28000;

      const report: LandAuditReport = {
        id: `audit_${Date.now()}`,
        parcelId: activeParcel.id,
        ownerId: user?.uid || activeParcel.ownerId,
        createdAt: new Date().toISOString(),
        gauges: {
          soilHealth: {
            score: soilScore,
            light: soilScore >= 70 ? 'green' : 'amber',
            sourceType: grids ? 'regional_dataset' : 'user_entered',
            label: `SoilGrids pH ~${grids?.ph ?? '6.8'} · ${activeParcel.soilType}`,
          },
          waterAvailability: {
            score: waterScore,
            light: waterScore >= 70 ? 'green' : waterScore >= 45 ? 'amber' : 'red',
            sourceType: 'user_entered',
            label: `${activeParcel.waterSource} · 3-day forecast ${weather?.next3DaysRainMm ?? 0} mm`,
          },
          accessibility: {
            score: accessScore,
            light: accessScore >= 70 ? 'green' : accessScore >= 50 ? 'amber' : 'red',
            sourceType: 'regional_dataset',
            label: `${activeParcel.roadAccess} road access · OSM nearby check`,
          },
          alternateUseSuitability: {
            score: altScore,
            light: 'green',
            sourceType: 'regional_dataset',
            label: 'Agroforestry / Pulse-Millet Contract / Caretaker',
          },
        },
        elevationMeters: weather?.elevationMeters || 620,
        nearbyFacilities: nearbyList,
        indicativeRentRangeInrPerAcreYear: [baseRentMin, baseRentMax],
        rentAssumptions:
          (aiRec?.rentAssumptions && String(aiRec.rentAssumptions).trim()) ||
          'Indicative non-binding benchmark based on local soil class, water access, and road connectivity. Actual lease depends on tenure, deposit, and state laws.',
        suitablePathways:
          Array.isArray(aiRec?.suitablePathways) && aiRec.suitablePathways.length > 0
            ? aiRec.suitablePathways
            : [
          {
            pathway: 'Contract Farming / Seed Multiplication',
            whyItFits: `${activeParcel.areaAcres} acres in ${activeParcel.district} suits Tur, Millet, or Oilseed blocks.`,
            requirements:
              'Clear seasonal schedule, pre-agreed floor rate, and local witness/stamped agreement.',
            risks: 'Monsoon delay or off-take quality disputes.',
            needsVerification: 'Confirm buyer GST/history and soil health card before signing.',
          },
          {
            pathway: 'Agroforestry / Plantation (e.g. Melia Dubia / Mango)',
            whyItFits: 'Reduces annual supervisory visits for non-resident owners.',
            requirements: '3–5 year commitment, protective drip line or watchman arrangement.',
            risks: 'Longer payback horizon.',
            needsVerification: 'Verify boundary fencing and borewell recharge.',
          },
          {
            pathway: 'Virtual Land Pooling (Adjacent Owners Co-Listing)',
            whyItFits:
              'Combines adjacent plots into a single discovery block without transferring ownership title.',
            requirements: 'Explicit opt-in from every individual parcel owner.',
            risks: 'Requires all participating owners to agree on arrangement terms.',
            needsVerification: 'Separate stamped agreement required for each owner.',
          },
        ],
        sharedPublicly: false,
      };
      saveLandAudit(report);
    } finally {
      setAuditBusy(false);
    }
  };

  const currentAudit = activeParcel ? landAudits[activeParcel.id] : undefined;
  const checklistSteps = useMemo(
    () => getFirstRunChecklist('own_land_not_farming', false, t),
    [t]
  );
  const completedSteps = user?.firstRunChecklistDone || [];

  const dealMilestoneStats = useMemo(() => {
    const totalMs = deals.reduce((s, d) => s + (d.milestones?.length || 0), 0);
    const doneMs = deals.reduce(
      (s, d) => s + (d.milestones?.filter((m) => m.done).length || 0),
      0
    );
    return { totalMs, doneMs };
  }, [deals]);

  useRegisterAction('owner.create_land_listing', {
    run: () => {
      if (!activeParcel) {
        switchMode('farmer', '/farmer/farm');
        return { ok: true, status: 'executed', message: t('landowner.emptyAction') };
      }
      if (activeSection !== 'land') navigate('/landowner/land');
      setLandSubTool('visibility');
      return { ok: true, status: 'executed', message: t('landowner.manageLandBtn') };
    },
  });

  useRegisterAction('owner.change_visibility', {
    availability: () => ({ available: Boolean(activeParcel) }),
    run: (params) => {
      if (!activeParcel) {
        return { ok: false, status: 'unavailable', message: t('landowner.emptyTitle') };
      }
      const vis: ParcelVisibility =
        params.visibility === 'private' ||
        params.visibility === 'confidential' ||
        params.visibility === 'public'
          ? params.visibility
          : 'public';
      const targetId =
        typeof params.parcelId === 'string' && params.parcelId ? params.parcelId : activeParcel.id;
      if (activeSection !== 'land') navigate('/landowner/land');
      setLandSubTool('visibility');
      updateParcelVisibility(targetId, vis);
      return { ok: true, status: 'executed', message: `${activeParcel.name}: ${vis}` };
    },
  });

  useRegisterAction('owner.run_land_audit', {
    availability: () => ({ available: Boolean(activeParcel) }),
    run: async () => {
      if (!activeParcel) {
        return { ok: false, status: 'unavailable', message: t('landowner.emptyTitle') };
      }
      if (activeSection !== 'land') navigate('/landowner/land?tool=audit');
      setLandSubTool('audit');
      await runRemoteAudit();
      return { ok: true, status: 'executed', message: t('landowner.runAuditAction') };
    },
  });

  useRegisterAction('owner.compare_bids', {
    run: () => {
      if (activeSection !== 'offers') navigate('/landowner/offers');
      setOffersTab('bids');
      setCompareBidsMode(true);
      return { ok: true, status: 'executed', message: t('landowner.compareBidsBtn') };
    },
  });

  useRegisterAction('owner.shortlist_bid', {
    availability: () => ({ available: parcelBids.length > 0 }),
    run: (params) => {
      const targetBid =
        (typeof params.bidId === 'string' && parcelBids.find((b) => b.id === params.bidId)) ||
        parcelBids[0];
      if (!targetBid) {
        return { ok: false, status: 'unavailable', message: t('landowner.silentInboxTitle') };
      }
      if (activeSection !== 'offers') navigate('/landowner/offers');
      setOffersTab('bids');
      updateBidStatus(targetBid.id, 'shortlisted');
      return {
        ok: true,
        status: 'executed',
        message: `${targetBid.maskedBidderLabel}: ${t('landowner.shortlistBtn')}`,
      };
    },
  });

  useRegisterAction('owner.reject_bid', {
    availability: () => ({ available: parcelBids.length > 0 }),
    run: (params) => {
      const targetBid =
        (typeof params.bidId === 'string' && parcelBids.find((b) => b.id === params.bidId)) ||
        parcelBids[0];
      if (!targetBid) {
        return { ok: false, status: 'unavailable', message: t('landowner.silentInboxTitle') };
      }
      if (activeSection !== 'offers') navigate('/landowner/offers');
      setOffersTab('bids');
      updateBidStatus(targetBid.id, 'rejected');
      return {
        ok: true,
        status: 'executed',
        message: `${targetBid.maskedBidderLabel}: ${t('landowner.rejectBtn')}`,
      };
    },
  });

  useRegisterAction('owner.accept_bid', {
    availability: () => ({ available: parcelBids.length > 0 }),
    run: async (params) => {
      const targetBid =
        (typeof params.bidId === 'string' && parcelBids.find((b) => b.id === params.bidId)) ||
        parcelBids[0];
      if (!targetBid) {
        return { ok: false, status: 'unavailable', message: t('landowner.silentInboxTitle') };
      }
      if (activeSection !== 'offers') navigate('/landowner/offers');
      setOffersTab('bids');
      if (!targetBid.ownerRiskAccepted) {
        setRiskAckChecked(false);
        setRiskModalBid(targetBid);
        return { ok: true, status: 'executed', message: t('guardian.riskWarningTitle') };
      }
      await acceptBidToDeal(targetBid.id);
      return {
        ok: true,
        status: 'executed',
        message: `${targetBid.maskedBidderLabel}: ${t('landowner.acceptPrincipleBtn')}`,
      };
    },
  });

  useRegisterAction('owner.send_message', {
    run: async (params) => {
      setOffersTab('messages');
      if (activeSection !== 'offers') navigate('/landowner/offers?tab=messages');
      const txt = typeof params.messageText === 'string' ? params.messageText.trim() : '';
      if (txt) {
        await sendTranslatedMessage('conv_demo_01', txt);
        return { ok: true, status: 'executed', message: txt };
      }
      return { ok: true, status: 'executed', message: t('landowner.messagesTitle') };
    },
  });

  return (
    <div className="space-y-5 min-w-0">
      {/* Return-to-farm Banner after "Lease out part of this land" */}
      {fromFarmReturnBanner && (
        <Card variant="highlight" padding="sm" className="flex flex-wrap items-center justify-between gap-3">
          <div className="text-sm text-[#1A2419]">{t('landowner.returnBanner')}</div>
          <div className="flex flex-wrap gap-2">
            <Button
              size="compact"
              onClick={() => {
                dismissFromFarmBanner();
                switchMode('farmer', '/farmer/farm');
              }}
            >
              <ArrowLeft className="w-4 h-4 shrink-0" />
              <span>{t('landowner.backToFarmBtn')}</span>
            </Button>
            <Button size="compact" variant="secondary" onClick={dismissFromFarmBanner}>
              {t('common.dismiss')}
            </Button>
          </div>
        </Card>
      )}

      {/* ==================== LANDOWNER HOME ==================== */}
      {activeSection === 'home' && (
        <div className="space-y-5 min-w-0">
          <Card className="space-y-4">
            <div className="space-y-1">
              <Chip tone="green">{t('landowner.workspaceChip')}</Chip>
              <h1 className="text-2xl font-bold text-[#1A2419]">{t('landowner.overviewTitle')}</h1>
              <p className="text-sm text-[#526050]">{t('landowner.overviewDesc')}</p>
            </div>

            <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,10rem),1fr))] gap-3">
              <Stat label={t('landowner.statOwned')} value={landownerOwnedParcels.length} tone="green" />
              <Stat label={t('landowner.statBids')} value={parcelBids.length} />
              <Stat label={t('landowner.statProposals')} value={incomingProposals.length} />
              <Stat label={t('landowner.statDeals')} value={deals.length} />
            </div>

            <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,14rem),1fr))] gap-3">
              <Button onClick={() => navigate('/landowner/land')}>
                <Landmark className="w-4 h-4 shrink-0" />
                <span>{t('landowner.manageLandBtn')}</span>
              </Button>
              <Button variant="secondary" onClick={() => navigate('/landowner/land?tool=audit')}>
                <Sparkles className="w-4 h-4 shrink-0 text-[#1B5E20]" />
                <span>{t('landowner.runAuditBtn')}</span>
              </Button>
              <Button variant="ghost" onClick={() => navigate('/landowner/offers')}>
                <Gavel className="w-4 h-4 shrink-0 text-[#1B5E20]" />
                <span>
                  {t('landowner.reviewOffersBtn', {
                    count: parcelBids.length + incomingProposals.length,
                  })}
                </span>
              </Button>
            </div>

            {activeParcel && parcelBids.length === 0 && (
              <Card variant="tint" padding="sm" className="flex flex-wrap items-center justify-between gap-3 border border-[#1B5E20]/25">
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="text-sm font-bold text-[#1A2419]">
                    {t('landowner.runAuditBtn')}
                  </div>
                  <p className="text-xs text-[#526050]">
                    {t('landowner.auditDesc')}
                  </p>
                </div>
                <Button
                  size="compact"
                  onClick={() => {
                    navigate('/landowner/land?tool=audit');
                    void runRemoteAudit();
                  }}
                >
                  <Sparkles className="w-4 h-4 shrink-0" />
                  <span>{t('landowner.runAuditAction')}</span>
                </Button>
              </Card>
            )}
          </Card>

          {/* Compact Typical Lease Rates Reference Card (ONLY from in-app comparable offers; "not enough data yet" if < 5) */}
          {(() => {
            const comparableRates = [
              ...bids
                .filter((b) => typeof b.amountPerAcreInr === 'number' && b.amountPerAcreInr > 0)
                .map((b) => b.amountPerAcreInr),
              ...deals
                .filter((d) => typeof d.amountPerAcreInr === 'number' && d.amountPerAcreInr > 0)
                .map((d) => d.amountPerAcreInr),
            ].sort((a, b) => a - b);
            const hasEnough = comparableRates.length >= 5;
            const lowRate = hasEnough ? comparableRates[Math.floor(comparableRates.length * 0.25)] : 0;
            const highRate = hasEnough ? comparableRates[Math.floor(comparableRates.length * 0.75)] : 0;
            return (
              <Card className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-base font-bold text-[#1A2419]">
                    {t('landowner.typicalLeaseRatesTitle')}
                  </h2>
                  <DataBadge
                    status={hasEnough ? 'LIVE' : 'UNAVAILABLE'}
                    source={t('landowner.inAppOffersSource')}
                    compact
                  />
                </div>
                {hasEnough ? (
                  <p className="text-sm text-[#1A2419] tabular-nums font-semibold">
                    {formatINR(lowRate)} – {formatINR(highRate)} / {t('common.acre')} / {t('common.year')}{' '}
                    <span className="font-normal text-xs text-[#526050]">
                      ({t('landowner.comparableCountLabel', { count: comparableRates.length })})
                    </span>
                  </p>
                ) : (
                  <p className="text-sm font-medium text-[#526050]">
                    {t('landowner.typicalLeaseRatesNotEnough', { count: comparableRates.length })}
                  </p>
                )}
                <p className="text-xs text-[#526050]">
                  {t('landowner.typicalLeaseRatesNote')}
                </p>
              </Card>
            );
          })()}

          {/* L09 Performance Monitoring Overview */}
          {deals.length > 0 && (
            <Card className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-bold text-[#1A2419]">
                  {t('landowner.monitoringTitle')}
                </h2>
                <Chip tone="green">
                  {t('landowner.milestonesCompleted', {
                    done: dealMilestoneStats.doneMs,
                    total: dealMilestoneStats.totalMs,
                  })}
                </Chip>
              </div>
              <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,15rem),1fr))] gap-3">
                {deals.slice(0, 3).map((d) => {
                  const doneCount = d.milestones?.filter((m) => m.done).length || 0;
                  const totalCount = d.milestones?.length || 0;
                  return (
                    <Card key={d.id} variant="tint" padding="sm" className="space-y-1 text-xs">
                      <div className="font-bold text-sm text-[#1A2419]">{d.parcelName}</div>
                      <div className="text-[#526050]">
                        {t(`enum.dealState.${d.status}`, {
                          defaultValue: d.status.replace(/_/g, ' '),
                        })}{' '}
                        · {doneCount}/{totalCount} {t('landowner.milestonesLabel')}
                      </div>
                    </Card>
                  );
                })}
              </div>
            </Card>
          )}

          <Card className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-[#1A2419]">{t('landowner.quickStartTitle')}</h2>
              <Chip tone="neutral">
                {completedSteps.length}/{checklistSteps.length} {t('common.done')}
              </Chip>
            </div>
            <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,15rem),1fr))] gap-3">
              {checklistSteps.map((step, idx) => {
                const done = completedSteps.includes(step.id);
                return (
                  <Card
                    key={step.id}
                    variant={done ? 'highlight' : 'tint'}
                    padding="sm"
                    className="flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs font-bold text-[#1B5E20]">
                        <span>{t('common.stepN', { num: idx + 1 })}</span>
                        {done && <CheckCircle2 className="w-4 h-4 shrink-0" />}
                      </div>
                      <div className="font-bold text-sm text-[#1A2419]">{step.title}</div>
                      <p className="text-xs text-[#526050]">{step.description}</p>
                    </div>
                    <Button
                      size="compact"
                      variant={done ? 'secondary' : 'primary'}
                      onClick={() => {
                        markChecklistStepDone(step.id);
                        navigate(step.route);
                      }}
                    >
                      {done ? t('common.openAgain') : t('common.startStep')}
                    </Button>
                  </Card>
                );
              })}
            </div>
          </Card>

          <Card variant="warning" padding="sm" className="flex items-start gap-3 text-sm">
            <AlertTriangle className="w-5 h-5 text-[#9A6700] shrink-0 mt-0.5" />
            <div>
              <strong className="text-[#1A2419]">{t('landowner.stateLawNoticeTitle')}</strong>{' '}
              <span className="text-[#526050]">{t('stateLawBanner')}</span>
            </div>
          </Card>
        </div>
      )}

      {/* ==================== MY LAND & REMOTE AUDIT ==================== */}
      {activeSection === 'land' && (
        <div className="space-y-5 min-w-0">
          {!activeParcel ? (
            <EmptyState
              icon={<Landmark className="w-7 h-7" />}
              title={t('landowner.emptyTitle')}
              description={t('landowner.emptyDesc')}
              actionLabel={t('landowner.emptyAction')}
              onAction={() => switchMode('farmer', '/farmer/farm')}
            />
          ) : (
            <>
              <Card className="space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Chip tone="green">
                        {t('landowner.ownedParcelPrefix')} ·{' '}
                        {t(`enum.usage.${activeParcel.usage}`, {
                          defaultValue: activeParcel.usage.replace(/_/g, ' '),
                        })}
                      </Chip>
                      {activeParcel.leasedAreaAcres ? (
                        <Chip tone="amber">
                          {t('landowner.openForLeaseSuffix', {
                            acres: activeParcel.leasedAreaAcres,
                          })}
                        </Chip>
                      ) : null}
                    </div>
                    <h1 className="text-2xl font-bold text-[#1A2419]">{activeParcel.name}</h1>
                    <p className="text-sm text-[#526050]">
                      {activeParcel.village}, {activeParcel.taluk}, {activeParcel.district},{' '}
                      {activeParcel.state} ·{' '}
                      <strong className="tabular-nums">
                        {activeParcel.areaAcres} {t('common.acres')}
                      </strong>{' '}
                      ·{' '}
                      {t(`enum.soilType.${activeParcel.soilType}`, {
                        defaultValue: activeParcel.soilType,
                      })}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2 items-center">
                    <select
                      aria-label={t('landowner.selectOwnedAria')}
                      value={activeParcel.id}
                      onChange={(e) => setSelectedParcelId(e.target.value)}
                      className={`${INPUT_CLASS} w-full sm:w-auto sm:min-w-[14rem]`}
                    >
                      {landownerOwnedParcels.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({p.areaAcres} {t('common.acShort')})
                        </option>
                      ))}
                    </select>
                    <Button
                      size="compact"
                      onClick={() => setWizardOpen(true)}
                    >
                      <Landmark className="w-4 h-4 shrink-0" />
                      <span>{t('landowner.putLandOnOfferBtn')}</span>
                    </Button>
                    <Button
                      size="compact"
                      variant="secondary"
                      data-voice-target="owner-add-parcel-btn"
                      onClick={() => farmOwnedParcelMyself(activeParcel.id)}
                    >
                      <Sprout className="w-4 h-4 shrink-0 text-[#1B5E20]" />
                      <span>{t('landowner.farmMyselfBtn')}</span>
                    </Button>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <Chip
                    interactive
                    active={landSubTool === 'visibility'}
                    onClick={() => setLandSubTool('visibility')}
                  >
                    {t('landowner.subVisibility')}
                  </Chip>
                  <Chip
                    interactive
                    active={landSubTool === 'audit'}
                    onClick={() => setLandSubTool('audit')}
                  >
                    {t('landowner.subAudit')}
                  </Chip>
                </div>
              </Card>

              {landSubTool === 'visibility' && (
                <Card className="space-y-4">
                  <Card variant="tint" padding="sm" className="flex flex-wrap items-center justify-between gap-3 text-sm">
                    <div className="flex items-start gap-2 min-w-0">
                      <Lock className="w-4 h-4 text-[#1B5E20] shrink-0 mt-1" />
                      <span>
                        <strong>{t('landowner.ownerVaultTitle')}</strong>{' '}
                        {t('landowner.surveyPrefix')}{' '}
                        {privateDetail?.surveyNumber || t('landowner.surveyProtected')} ·{' '}
                        {t('landowner.exactGpsPrefix')}{' '}
                        <span className="tabular-nums">
                          {privateDetail
                            ? `${privateDetail.exactLat.toFixed(4)}, ${privateDetail.exactLng.toFixed(4)}`
                            : t('landowner.gpsMasked')}
                        </span>{' '}
                        {t('landowner.neverShownNote')}
                      </span>
                    </div>
                    <Chip tone="amber">
                      {privateDetail?.documentStatus === 'submitted_not_govt_verified'
                        ? t('landowner.docUploaded')
                        : t('landowner.docMissing')}
                    </Chip>
                  </Card>

                  <div className="space-y-2">
                    <div className="flex items-center gap-2 font-bold text-sm">
                      <Eye className="w-4 h-4 text-[#1B5E20] shrink-0" />
                      <span>{t('landowner.visibilityControlTitle')}</span>
                    </div>
                    <div
                      data-voice-target="owner-visibility-controls"
                      className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,14rem),1fr))] gap-3"
                    >
                      {(
                        [
                          [
                            'private',
                            t('landowner.visPrivateTitle'),
                            t('landowner.visPrivateDesc'),
                          ],
                          [
                            'confidential',
                            t('landowner.visConfTitle'),
                            t('landowner.visConfDesc'),
                          ],
                          [
                            'public',
                            t('landowner.visPublicTitle'),
                            t('landowner.visPublicDesc'),
                          ],
                        ] as Array<[ParcelVisibility, string, string]>
                      ).map(([vis, title, desc]) => {
                        const active = activeParcel.visibility === vis;
                        return (
                          <button
                            key={vis}
                            type="button"
                            onClick={() => updateParcelVisibility(activeParcel.id, vis)}
                            className={`min-h-[76px] rounded-xl border p-3.5 text-left transition cursor-pointer ${
                              active
                                ? 'border-[#1B5E20] bg-[#1B5E20] text-white'
                                : 'border-[#E2DFD5] bg-[#FAF6EC] text-[#1A2419] hover:border-[#1B5E20]'
                            }`}
                          >
                            <div className="font-bold text-sm">{title}</div>
                            <div
                              className={`text-xs mt-1 ${
                                active ? 'text-white/90' : 'text-[#526050]'
                              }`}
                            >
                              {desc}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <LeafletParcelMap
                    centerLat={activeParcel.approxLat}
                    centerLng={activeParcel.approxLng}
                    zoom={11}
                    markers={[
                      {
                        id: activeParcel.id,
                        lat: activeParcel.approxLat,
                        lng: activeParcel.approxLng,
                        label: `${activeParcel.name} (${t(`enum.visibility.${activeParcel.visibility}`, { defaultValue: activeParcel.visibility })})`,
                        subtitle: `${activeParcel.areaAcres} ${t('common.acres')} · ${t(`enum.soilType.${activeParcel.soilType}`, { defaultValue: activeParcel.soilType })}`,
                      },
                    ]}
                    heightClass="h-56"
                  />

                  {visibilityLogs.length > 0 && (
                    <div className="text-xs text-[#526050] border-t border-[#E2DFD5] pt-3">
                      <strong>{t('landowner.recentVisChanges')}</strong>{' '}
                      {visibilityLogs
                        .slice(0, 3)
                        .map((l) => `${l.parcelName}: ${l.fromVisibility} → ${l.toVisibility}`)
                        .join(' · ')}
                    </div>
                  )}

                  {/* Side-by-side Exact vs ~3 km Preview */}
                  <div className="border-t border-[#E2DFD5] pt-4 space-y-2.5">
                    <div className="text-xs font-bold text-[#1A2419]">{t('landowner.exactVsApproxTitle')}</div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <Card variant="tint" padding="sm" className="space-y-1">
                        <div className="font-bold text-[#1B5E20] flex items-center gap-1">
                          <Lock className="w-3.5 h-3.5" />
                          {t('landowner.exactPreviewTitle')}
                        </div>
                        <div>{activeParcel.name} · {activeParcel.areaAcres} {t('common.acres')}</div>
                        <div>{t('landowner.surveyPrefix')} {privateDetail?.surveyNumber || t('landowner.surveyProtected')}</div>
                        <div className="tabular-nums">
                          {privateDetail
                            ? `${privateDetail.exactLat.toFixed(4)}, ${privateDetail.exactLng.toFixed(4)}`
                            : t('landowner.gpsMasked')}
                        </div>
                      </Card>
                      <Card padding="sm" className="space-y-1">
                        <div className="font-bold text-[#1E3A5F] flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5" />
                          {t('landowner.approxPreviewTitle')}
                        </div>
                        <div>{activeParcel.district} · {activeParcel.areaAcres} {t('common.acres')}</div>
                        <div className="tabular-nums">
                          ~3 km: {activeParcel.approxLat.toFixed(2)}, {activeParcel.approxLng.toFixed(2)}
                        </div>
                        <div className="text-[11px] text-[#526050]">{t('landowner.approxHiddenHint')}</div>
                      </Card>
                    </div>
                  </div>

                  {/* 8-photo <300 KB EXIF-stripped gallery */}
                  <div className="border-t border-[#E2DFD5] pt-4 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#1A2419]">{t('landowner.photosTitle')}</span>
                      <label className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#1B5E20] bg-[#FAF6EC] px-3 py-1.5 text-xs font-bold text-[#1B5E20] cursor-pointer">
                        <Camera className="w-3.5 h-3.5" />
                        <span>{t('landowner.addPhotoBtn')}</span>
                        <input
                          type="file"
                          accept="image/*"
                          multiple
                          onChange={async (e) => {
                            const files = e.target.files;
                            if (!files) return;
                            const existing = parcelPhotos[activeParcel.id] || [];
                            const next = [...existing];
                            for (const f of Array.from(files)) {
                              if (next.length >= 8) break;
                              next.push(await compressStripExifPhoto(f));
                            }
                            setParcelPhotos((prev) => ({ ...prev, [activeParcel.id]: next.slice(0, 8) }));
                          }}
                          className="sr-only"
                        />
                      </label>
                    </div>
                    {(parcelPhotos[activeParcel.id] || []).length > 0 && (
                      <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
                        {(parcelPhotos[activeParcel.id] || []).map((src, idx) => (
                          <div key={idx} className="relative rounded-xl overflow-hidden border border-[#E2DFD5] aspect-square">
                            <img src={src} alt={`Parcel ${idx + 1}`} className="w-full h-full object-cover" />
                            <button
                              type="button"
                              onClick={() =>
                                setParcelPhotos((prev) => ({
                                  ...prev,
                                  [activeParcel.id]: (prev[activeParcel.id] || []).filter((_, i) => i !== idx),
                                }))
                              }
                              aria-label={t('common.remove', { defaultValue: 'Remove' })}
                              className="absolute top-1 right-1 rounded-full bg-black/60 p-1 text-white cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </Card>
              )}

              {landSubTool === 'audit' && (
                <div className="space-y-5">
                  <Card className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0">
                        <h2 className="text-xl font-bold">
                          {t('landowner.auditTitle', { name: activeParcel.name })}
                        </h2>
                        <p className="text-sm text-[#526050]">{t('landowner.auditDesc')}</p>
                      </div>
                      <Button
                        data-voice-target="owner-run-audit-btn"
                        disabled={auditBusy}
                        onClick={runRemoteAudit}
                      >
                        <Sparkles className="w-4 h-4 shrink-0" />
                        <span>
                          {auditBusy ? t('landowner.runningAudit') : t('landowner.runAuditAction')}
                        </span>
                      </Button>
                    </div>

                    {currentAudit ? (
                      <div className="space-y-4">
                        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,12rem),1fr))] gap-3">
                          {Object.entries(currentAudit.gauges).map(([key, g]) => (
                            <Card key={key} variant="tint" padding="sm" className="space-y-1">
                              <TrafficLightStatus light={g.light} label={`${g.score}/100`} />
                              <div className="text-xs font-bold">
                                {t(`landowner.gauges.${key}`, {
                                  defaultValue: key.replace(/([A-Z])/g, ' $1'),
                                })}
                              </div>
                              <div className="text-xs text-[#526050]">{g.label}</div>
                            </Card>
                          ))}
                        </div>

                        <Card variant="highlight" padding="sm" className="space-y-1">
                          <div className="text-sm font-bold text-[#1B5E20]">
                            {t('landowner.indicativeRent')}{' '}
                            <span className="tabular-nums">
                              {formatINR(currentAudit.indicativeRentRangeInrPerAcreYear[0])} –{' '}
                              {formatINR(currentAudit.indicativeRentRangeInrPerAcreYear[1])}{' '}
                              {t('common.perAcreYr')}
                            </span>
                          </div>
                          <div className="text-xs text-[#526050]">{currentAudit.rentAssumptions}</div>
                        </Card>

                        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,15rem),1fr))] gap-3">
                          {currentAudit.suitablePathways.map((pw) => (
                            <Card key={pw.pathway} padding="sm" className="space-y-1.5 text-xs">
                              <div className="font-bold text-sm text-[#1A2419]">{pw.pathway}</div>
                              <div>
                                <strong>{t('landowner.fitsPrefix')}</strong> {pw.whyItFits}
                              </div>
                              <div>
                                <strong>{t('landowner.needsPrefix')}</strong> {pw.requirements}
                              </div>
                              <div className="text-[#9A6700]">
                                <strong>{t('landowner.verifyPrefix')}</strong> {pw.needsVerification}
                              </div>
                            </Card>
                          ))}
                        </div>

                        <label className="inline-flex min-h-[48px] items-center gap-2 rounded-xl border border-[#E2DFD5] bg-[#FAF6EC] px-4 py-2 text-sm font-semibold cursor-pointer">
                          <input
                            type="checkbox"
                            checked={virtualPoolingOptIn}
                            onChange={(e) => setVirtualPoolingOptIn(e.target.checked)}
                            className="h-5 w-5 accent-[#1B5E20]"
                          />
                          <span>{t('landowner.virtualPoolingOptIn')}</span>
                        </label>

                        {currentAudit.nearbyFacilities.length > 0 && (
                          <div className="space-y-3">
                            <div className="text-xs text-[#526050]">
                              <strong>{t('landowner.nearbyOsmPrefix')}</strong>{' '}
                              {currentAudit.nearbyFacilities
                                .map((f) => `${f.name || f.typeCode || f.type || 'Facility'} (${f.distanceKm} km)`)
                                .join(' · ')}
                            </div>
                            <LeafletParcelMap
                              centerLat={activeParcel.approxLat}
                              centerLng={activeParcel.approxLng}
                              zoom={11}
                              heightClass="h-56 sm:h-64"
                              markers={[
                                {
                                  id: activeParcel.id,
                                  lat: activeParcel.approxLat,
                                  lng: activeParcel.approxLng,
                                  label: activeParcel.name,
                                  subtitle: `${activeParcel.areaAcres} ${t('common.acShort')} · ${activeParcel.district}`,
                                  approximateCircleMeters: 2000,
                                  tone: 'parcel',
                                },
                                ...currentAudit.nearbyFacilities
                                  .filter((f) => typeof f.lat === 'number' && typeof f.lng === 'number')
                                  .map((f, idx) => ({
                                    id: `fac_${idx}`,
                                    lat: f.lat as number,
                                    lng: f.lng as number,
                                    label: f.name || f.typeCode || f.type || 'Facility',
                                    subtitle: `${f.typeCode || f.type || 'infra'} · ${f.distanceKm} km`,
                                    tone: 'facility' as const,
                                  })),
                              ]}
                            />
                          </div>
                        )}
                      </div>
                    ) : (
                      <Card variant="tint" padding="sm" className="text-sm text-[#526050]">
                        {t('landowner.auditPlaceholder')}
                      </Card>
                    )}
                  </Card>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* ==================== OFFERS & DEALS ==================== */}
      {activeSection === 'offers' && (
        <div className="space-y-5 min-w-0">
          <div className="flex flex-wrap gap-2">
            <Chip
              interactive
              active={offersTab === 'bids'}
              onClick={() => setOffersTab('bids')}
            >
              {t('landowner.tabBids', { count: parcelBids.length })}
            </Chip>
            <Chip
              interactive
              active={offersTab === 'proposals'}
              onClick={() => setOffersTab('proposals')}
            >
              {t('landowner.tabProposals', { count: incomingProposals.length })}
            </Chip>
            <Chip
              interactive
              active={offersTab === 'deals'}
              onClick={() => setOffersTab('deals')}
            >
              {t('landowner.tabDeals', { count: deals.length })}
            </Chip>
            <Chip
              interactive
              active={offersTab === 'messages'}
              onClick={() => setOffersTab('messages')}
            >
              {t('navMessages')} ({messages.length})
            </Chip>
          </div>

          {offersTab === 'bids' && (
            <Card data-voice-target="owner-bids-list" className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2 font-bold text-xl">
                    <Gavel className="w-5 h-5 text-[#1B5E20] shrink-0" />
                    <span>{t('landowner.silentInboxTitle')}</span>
                  </div>
                  <p className="text-sm text-[#526050]">{t('landowner.silentInboxDesc')}</p>
                </div>
                {parcelBids.length > 0 && (
                  <Button
                    size="compact"
                    variant="secondary"
                    onClick={() => setCompareBidsMode((v) => !v)}
                  >
                    {compareBidsMode ? t('landowner.cardViewBtn') : t('landowner.compareBidsBtn')}
                  </Button>
                )}
              </div>

              {compareBidsMode && parcelBids.length > 0 ? (
                <div className="overflow-x-auto" data-allow-x-scroll="true">
                  <table className="w-full min-w-[36rem] text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-[#E2DFD5] text-left text-[#526050]">
                        <th className="py-2 pr-3">{t('landowner.compareColBidder')}</th>
                        <th className="py-2 pr-3">{t('landowner.perAcreYrLabel')}</th>
                        <th className="py-2 pr-3">{t('landowner.totalValueLabel')}</th>
                        <th className="py-2 pr-3">{t('landowner.durationDepositLabel')}</th>
                        <th className="py-2 pr-3">{t('common.status')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {parcelBids.map((bid) => (
                        <tr key={bid.id} className="border-b border-[#E2DFD5]/70">
                          <td className="py-2.5 pr-3 font-semibold text-[#1A2419]">
                            {bid.maskedBidderLabel}
                          </td>
                          <td className="py-2.5 pr-3 tabular-nums font-bold text-[#1B5E20]">
                            {formatINR(bid.amountPerAcreInr)}
                          </td>
                          <td className="py-2.5 pr-3 tabular-nums">{formatINR(bid.totalValueInr)}</td>
                          <td className="py-2.5 pr-3 tabular-nums">
                            {bid.durationMonths}m · {formatINR(bid.depositInr)}
                          </td>
                          <td className="py-2.5 pr-3">
                            <Chip tone={bid.status === 'shortlisted' ? 'green' : 'amber'}>
                              {t(`enum.dealState.${bid.status}`, {
                                defaultValue: bid.status.replace(/_/g, ' '),
                              })}
                            </Chip>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : null}

              <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,18rem),1fr))] gap-4">
                {parcelBids.map((bid) => (
                  <Card key={bid.id} variant="tint" padding="sm" className="space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="text-xs font-semibold uppercase text-[#1B5E20]">
                          {t(`enum.arrangement.${bid.arrangementType}`, {
                            defaultValue: bid.arrangementType.replace(/_/g, ' '),
                          })}{' '}
                          · {t('common.status')}:{' '}
                          {t(`enum.dealState.${bid.status}`, {
                            defaultValue: bid.status.replace(/_/g, ' '),
                          })}
                        </div>
                        <h3 className="font-bold text-base text-[#1A2419]">
                          {bid.maskedBidderLabel}
                        </h3>
                        <div className="flex flex-wrap items-center gap-1.5 mt-1">
                          <Chip tone="amber">
                            {bid.bidderTrustTier === 'system_checked'
                              ? t('landowner.notIndependentlyVerified')
                              : t('landowner.unverifiedCheckDetails')}
                          </Chip>
                          {bid.ownerRiskAccepted && (
                            <Chip tone="green">{t('landowner.riskAcknowledgedChip')}</Chip>
                          )}
                        </div>
                      </div>
                      <TrafficLightStatus
                        light={bid.riskIndicator}
                        label={t(`enum.risk.${bid.riskIndicator}`, {
                          defaultValue: bid.riskIndicator.toUpperCase(),
                        })}
                      />
                    </div>

                    <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,6.5rem),1fr))] gap-2 text-xs bg-white rounded-xl p-3 border border-[#E2DFD5]">
                      <div>
                        <div className="text-[#526050]">{t('landowner.perAcreYrLabel')}</div>
                        <div className="tabular-nums font-bold text-sm text-[#1B5E20]">
                          {formatINR(bid.amountPerAcreInr)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[#526050]">{t('landowner.totalValueLabel')}</div>
                        <div className="tabular-nums font-bold text-sm">
                          {formatINR(bid.totalValueInr)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[#526050]">{t('landowner.durationDepositLabel')}</div>
                        <div className="tabular-nums font-bold text-sm">
                          {bid.durationMonths}m · {formatINR(bid.depositInr)}
                        </div>
                      </div>
                    </div>

                    <div className="text-xs space-y-1 text-[#1A2419]">
                      <div>
                        <strong>{t('landowner.planPrefix')}</strong> {bid.intendedUse} —{' '}
                        {bid.operatingPlan}
                      </div>
                      <div>
                        <strong>{t('landowner.paymentPrefix')}</strong> {bid.paymentSchedule}
                      </div>
                      <div className="text-[#526050]">{bid.riskPlainText}</div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <Button
                        size="compact"
                        variant="secondary"
                        data-voice-target="owner-bid-shortlist-btn"
                        onClick={() => updateBidStatus(bid.id, 'shortlisted')}
                      >
                        {t('landowner.shortlistBtn')}
                      </Button>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <input
                          type="number"
                          placeholder={t('landowner.counterPlaceholder')}
                          value={counterInput[bid.id] || ''}
                          onChange={(e) =>
                            setCounterInput((prev) => ({ ...prev, [bid.id]: e.target.value }))
                          }
                          className={`${INPUT_CLASS} w-32 tabular-nums`}
                        />
                        <Button
                          size="compact"
                          variant="ghost"
                          onClick={() => {
                            const val = Number(counterInput[bid.id]);
                            if (val > 0) {
                              updateBidStatus(bid.id, 'countered', val);
                            } else {
                              setCounterInput((prev) => ({
                                ...prev,
                                [bid.id]: String(Math.round((bid.amountPerAcreInr || 25000) * 1.1)),
                              }));
                            }
                          }}
                        >
                          {t('landowner.counterBtn')}
                        </Button>
                      </div>
                      <Button
                        size="compact"
                        data-voice-target="owner-bid-accept-btn"
                        onClick={() => {
                          if (!bid.ownerRiskAccepted) {
                            setRiskAckChecked(false);
                            setRiskModalBid(bid);
                            return;
                          }
                          acceptBidToDeal(bid.id);
                        }}
                      >
                        {t('landowner.acceptPrincipleBtn')}
                      </Button>
                      <Button
                        size="compact"
                        variant="danger"
                        data-voice-target="owner-bid-reject-btn"
                        onClick={() => updateBidStatus(bid.id, 'rejected')}
                      >
                        {t('landowner.rejectBtn')}
                      </Button>
                      {bid.bidderCompanyId && (
                        <Button
                          size="compact"
                          variant="ghost"
                          onClick={() =>
                            setWhyTarget({
                              targetType: 'company',
                              targetId: bid.bidderCompanyId!,
                              targetLabel: bid.maskedBidderLabel,
                            })
                          }
                        >
                          <HelpCircle className="w-3.5 h-3.5 shrink-0" />
                          <span>{t('landowner.checkTrustInfoBtn')}</span>
                        </Button>
                      )}
                    </div>
                  </Card>
                ))}
              </div>
            </Card>
          )}

          {offersTab === 'proposals' && (
            <Card className="space-y-4">
              <div>
                <h2 className="text-xl font-bold">{t('landowner.proposalsTitle')}</h2>
                <p className="text-sm text-[#526050]">{t('landowner.proposalsDesc')}</p>
              </div>
              {incomingProposals.length === 0 ? (
                <p className="text-sm text-[#526050]">{t('landowner.noProposals')}</p>
              ) : (
                <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,18rem),1fr))] gap-4">
                  {incomingProposals.map((pr) => (
                    <Card key={pr.id} variant="tint" padding="sm" className="space-y-2.5 text-sm">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold text-[#1A2419]">{pr.seekerName}</span>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Chip tone={pr.status === 'accepted_in_principle' ? 'green' : 'amber'}>
                            {t(`enum.dealState.${pr.status}`, {
                              defaultValue: pr.status.replace(/_/g, ' '),
                            })}
                          </Chip>
                          {pr.moderationStatus && pr.moderationStatus !== 'visible' && (
                            <Chip tone="red">{pr.moderationStatus}</Chip>
                          )}
                        </div>
                      </div>
                      <div className="text-xs text-[#526050]">
                        {pr.parcelName} ·{' '}
                        {t(`enum.arrangement.${pr.arrangementType}`, {
                          defaultValue: pr.arrangementType.replace(/_/g, ' '),
                        })}{' '}
                        · {pr.proposedDurationMonths} {t('common.months')}
                        {pr.isGroupApplication
                          ? ` · ${t('landowner.groupBadge', { size: pr.groupSize })}`
                          : ''}
                      </div>
                      <p className="text-xs text-[#1A2419]">{pr.note}</p>
                      <div className="flex flex-wrap gap-1.5">
                        {pr.status !== 'accepted_in_principle' && (
                          <Button size="compact" onClick={() => acceptLandProposal(pr.id)}>
                            <CheckCircle2 className="w-4 h-4 shrink-0" />
                            <span>{t('landowner.acceptAssignBtn')}</span>
                          </Button>
                        )}
                        <Button
                          size="compact"
                          variant="ghost"
                          onClick={() =>
                            submitContentReport(
                              'land_interest',
                              pr.id,
                              'Suspicious or advance-fee proposal'
                            )
                          }
                        >
                          <Flag className="w-3.5 h-3.5 shrink-0" />
                          <span>{t('landowner.reportBtn')}</span>
                        </Button>
                        <Button
                          size="compact"
                          variant="ghost"
                          onClick={() =>
                            setWhyTarget({
                              targetType: 'land_interest',
                              targetId: pr.id,
                              targetLabel: pr.seekerName,
                            })
                          }
                        >
                          {t('guardian.whyDecidedShort')}
                        </Button>
                      </div>
                    </Card>
                  ))}
                </div>
              )}
            </Card>
          )}

          {offersTab === 'deals' && (
            <div className="space-y-4">
              <Card variant="warning" padding="sm" className="flex items-start gap-3 text-sm">
                <AlertTriangle className="w-5 h-5 text-[#9A6700] shrink-0 mt-0.5" />
                <div>
                  <strong className="text-[#1A2419]">{t('landowner.stateLawNoticeTitle')}</strong>{' '}
                  <span className="text-[#526050]">{t('stateLawBanner')}</span>
                </div>
              </Card>

              {deals.map((deal) => {
                const isFrozen = Boolean(deal.frozen || deal.status === 'disputed');
                return (
                  <Card key={deal.id} className="space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold uppercase text-[#1B5E20]">
                          <span>
                            {t('landowner.dealStatePrefix')}{' '}
                            {t(`enum.dealState.${deal.status}`, {
                              defaultValue: deal.status.replace(/_/g, ' '),
                            })}{' '}
                            ·{' '}
                            {t(`enum.arrangement.${deal.arrangementType}`, {
                              defaultValue: deal.arrangementType.replace(/_/g, ' '),
                            })}
                          </span>
                          {isFrozen && <Chip tone="red">{t('landowner.frozenDisputedChip')}</Chip>}
                          <Chip tone="amber">{t('landowner.notIndependentlyVerified')}</Chip>
                        </div>
                        <h2 className="text-lg font-bold">
                          {deal.parcelName} ({deal.areaAcres} {t('common.acShort')}) —{' '}
                          {deal.partnerLabel}
                        </h2>
                        <div className="text-xs text-[#526050] tabular-nums">
                          {formatINR(deal.amountPerAcreInr)} {t('common.perAcreYr')} ·{' '}
                          {formatINR(deal.totalValueInr)} · {deal.durationMonths} {t('common.months')}
                        </div>
                      </div>
                      <div className="text-xs text-[#526050]">
                        {t('landowner.ownerSigned')}{' '}
                        <strong>
                          {deal.ownerSignedOfflineConfirmed ? t('common.yesWord') : t('common.pending')}
                        </strong>{' '}
                        · {t('landowner.partnerSigned')}{' '}
                        <strong>
                          {deal.partnerSignedOfflineConfirmed ? t('common.yesWord') : t('common.pending')}
                        </strong>
                      </div>
                    </div>

                    <Card variant="tint" padding="sm" className="text-sm space-y-1.5">
                      <div>{deal.summaryText}</div>
                      {deal.summaryTranslated?.en && deal.summaryOriginalLang !== 'en' && (
                        <div className="text-xs text-[#526050] border-t border-[#E2DFD5] pt-1.5">
                          {t('landowner.englishSummaryPrefix')} {deal.summaryTranslated.en}
                        </div>
                      )}
                    </Card>

                    {/* L09 Deal Milestones Tracker */}
                    {Array.isArray(deal.milestones) && deal.milestones.length > 0 && (
                      <div className="rounded-xl border border-[#E2DFD5] bg-[#FAF6EC] p-3 space-y-2">
                        <div className="text-xs font-bold text-[#1A2419]">
                          {t('landowner.milestonesTitle')}
                        </div>
                        <div className="flex flex-wrap gap-3">
                          {deal.milestones.map((ms) => (
                            <label
                              key={ms.id}
                              className="inline-flex min-h-[40px] items-center gap-2 text-xs font-medium cursor-pointer"
                            >
                              <input
                                type="checkbox"
                                checked={ms.done}
                                onChange={() => toggleDealMilestone(deal.id, ms.id)}
                                className="h-4 w-4 accent-[#1B5E20]"
                              />
                              <span className={ms.done ? 'line-through text-[#526050]' : ''}>
                                {ms.title}
                              </span>
                            </label>
                          ))}
                        </div>
                      </div>
                    )}

                    {isFrozen && (
                      <Card variant="danger" padding="sm" className="space-y-2.5 text-xs">
                        <div className="font-bold text-sm text-[#C62828]">
                          {t('landowner.frozenBodyTitle')}
                        </div>
                        <p className="text-[#1A2419]">{t('landowner.frozenBodyDesc')}</p>
                        {deal.disputeEvidencePack?.guidanceAuthorities && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {deal.disputeEvidencePack.guidanceAuthorities.map((authItem, idx) => (
                              <Card key={idx} padding="sm" className="bg-white/90 text-xs space-y-0.5">
                                <div className="font-bold text-[#1A2419]">{authItem.title}</div>
                                <div className="text-[#526050]">{authItem.description}</div>
                                <div className="font-semibold text-[#1B5E20]">{authItem.contactHint}</div>
                              </Card>
                            ))}
                          </div>
                        )}
                        <div className="flex flex-wrap gap-2">
                          {deal.disputeEvidencePack && (
                            <Button
                              size="compact"
                              variant="secondary"
                              onClick={() =>
                                downloadEvidencePack(deal.id, deal.disputeEvidencePack!.summaryText)
                              }
                            >
                              <Download className="w-4 h-4 shrink-0" />
                              <span>{t('landowner.downloadEvidenceBtn')}</span>
                            </Button>
                          )}
                          <Button
                            size="compact"
                            variant="ghost"
                            onClick={() =>
                              setWhyTarget({
                                targetType: 'deal',
                                targetId: deal.id,
                                targetLabel: deal.parcelName,
                              })
                            }
                          >
                            <Scale className="w-4 h-4 shrink-0" />
                            <span>{t('guardian.askForReview')}</span>
                          </Button>
                        </div>
                      </Card>
                    )}

                    <div className="flex flex-wrap gap-2">
                      <Button
                        size="compact"
                        variant="secondary"
                        disabled={isFrozen || draftBusy === deal.id}
                        onClick={async () => {
                          setDraftBusy(deal.id);
                          try {
                            const draft = await apiClient.generateAgreementDraft({
                              parcelName: deal.parcelName,
                              areaAcres: deal.areaAcres,
                              district: activeParcel?.district || 'Dharwad',
                              state: activeParcel?.state || 'Karnataka',
                              arrangementType: deal.arrangementType,
                              amountPerAcreInr: deal.amountPerAcreInr,
                              durationMonths: deal.durationMonths,
                              localLang: language,
                            });
                            const nextState =
                              deal.status === 'accepted_in_principle'
                                ? 'agreement_draft'
                                : deal.status;
                            await transitionDeal(
                              deal.id,
                              nextState,
                              'Generated bilingual English + local agreement draft.',
                              {
                                agreementDraftEn: draft.englishDraft,
                                agreementDraftLocal: draft.localDraft,
                              }
                            );
                          } finally {
                            setDraftBusy(null);
                          }
                        }}
                      >
                        <FileText className="w-4 h-4 shrink-0" />
                        <span>
                          {draftBusy === deal.id
                            ? t('landowner.draftingBtn')
                            : t('landowner.generateDraftBtn')}
                        </span>
                      </Button>

                      {deal.status === 'agreement_draft' && (
                        <Button
                          size="compact"
                          variant="ghost"
                          disabled={isFrozen}
                          onClick={() =>
                            transitionDeal(
                              deal.id,
                              'under_review',
                              'Submitted for local revenue/lawyer legal review.',
                              { legalReviewRecorded: true }
                            )
                          }
                        >
                          {t('landowner.markLegalBtn')}
                        </Button>
                      )}


                      <Button
                        size="compact"
                        data-voice-target="owner-confirm-agreement-btn"
                        disabled={isFrozen}
                        onClick={() => confirmOfflineSign(deal.id, 'owner')}
                      >
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                        <span>{t('landowner.confirmOfflineBtn')}</span>
                      </Button>

                      {!isFrozen && (
                        <Button
                          size="compact"
                          variant="danger"
                          onClick={() => disputeDeal(deal.id)}
                        >
                          {t('landowner.freezeDisputeBtn')}
                        </Button>
                      )}
                      <Button
                        size="compact"
                        variant="ghost"
                        onClick={() =>
                          setWhyTarget({
                            targetType: 'deal',
                            targetId: deal.id,
                            targetLabel: deal.parcelName,
                          })
                        }
                      >
                        {t('guardian.whyDecidedShort')}
                      </Button>
                    </div>

                    {(deal.agreementDraftEn || deal.agreementDraftLocal) && (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                        <pre className="whitespace-pre-wrap rounded-xl border border-[#E2DFD5] bg-[#FAF6EC] p-3">
                          {deal.agreementDraftEn}
                        </pre>
                        <pre className="whitespace-pre-wrap rounded-xl border border-[#E2DFD5] bg-[#FAF6EC] p-3">
                          {deal.agreementDraftLocal}
                        </pre>
                      </div>
                    )}

                    <div className="text-xs text-[#526050] border-t border-[#E2DFD5] pt-3 space-y-1">
                      <div className="font-bold text-[#1A2419]">{t('landowner.auditTrailTitle')}</div>
                      {deal.events.map((ev) => (
                        <div key={ev.id}>
                          {new Date(ev.timestamp).toLocaleString('en-IN')} · {ev.fromState} →{' '}
                          <strong>{ev.toState}</strong> · {ev.note}
                        </div>
                      ))}
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
          {offersTab === 'messages' && (
            <Card className="space-y-4">
              <div className="flex items-center gap-2 font-bold text-xl">
                <Languages className="w-5 h-5 text-[#0F5C5C] shrink-0" />
                <span>{t('landowner.messagesTitle')}</span>
              </div>
              <p className="text-sm text-[#526050]">{t('landowner.messagesDesc')}</p>

          <div className="space-y-3">
            {messages.map((m) => {
              const showOrig = Boolean(showOriginalMap[m.id]);
              const displayText =
                m.moderationStatus === 'auto_hidden'
                  ? t('landowner.autoHiddenText')
                  : m.originalLang === language || showOrig
                    ? m.originalText
                    : m.translations[language] || m.translations.en || m.originalText;
              return (
                <Card key={m.id} variant="tint" padding="sm" className="space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#526050]">
                    <span className="font-bold text-[#1A2419]">{m.senderName}</span>
                    <div className="flex flex-wrap items-center gap-2">
                      {m.piiMaskedCount ? (
                        <Chip tone="amber">{t('landowner.piiMaskedChip')}</Chip>
                      ) : null}
                      {m.moderationStatus === 'auto_hidden' && (
                        <Chip tone="red">{t('landowner.autoHiddenChip')}</Chip>
                      )}
                      {m.aiTranslated && m.originalLang !== language && (
                        <Chip tone="green">
                          {t('landowner.aiTranslatedTag', {
                            from: m.originalLang.toUpperCase(),
                            to: language.toUpperCase(),
                          })}
                        </Chip>
                      )}
                      {m.originalLang !== language && m.moderationStatus !== 'auto_hidden' && (
                        <button
                          type="button"
                          onClick={() =>
                            setShowOriginalMap((prev) => ({ ...prev, [m.id]: !prev[m.id] }))
                          }
                          className="underline font-semibold text-[#1A2419] cursor-pointer"
                        >
                          {showOrig ? t('common.viewTranslated') : t('common.viewOriginal')}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          setWhyTarget({
                            targetType: 'message',
                            targetId: m.id,
                            targetLabel: m.senderName,
                          })
                        }
                        className="underline text-[#526050] cursor-pointer"
                      >
                        {t('guardian.whyDecidedShort')}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          submitContentReport('message', m.id, 'Suspicious or off-platform payment request')
                        }
                        className="underline text-[#C62828] cursor-pointer"
                      >
                        {t('landowner.reportBtn')}
                      </button>
                    </div>
                  </div>
                  <div className="text-sm text-[#1A2419]">{displayText}</div>
                  {m.containsFinancialTerms && (
                    <div className="text-[11px] text-[#6D4C41]">{t('landowner.financialWarning')}</div>
                  )}
                </Card>
              );
            })}
          </div>

          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              value={chatText}
              onChange={(e) => setChatText(e.target.value)}
              placeholder={t('landowner.replyPlaceholder', { lang: language.toUpperCase() })}
              className={`${INPUT_CLASS} flex-1 min-w-[12rem]`}
            />
            <Button
              data-voice-target="chat-send-btn"
              onClick={async () => {
                if (!chatText.trim()) return;
                await sendTranslatedMessage('conv_demo_01', chatText);
                setChatText('');
              }}
            >
              {t('common.send')}
            </Button>
          </div>
        </Card>
          )}
        </div>
      )}

      {/* Explicit Risk Warning Sheet for Unverified / System-Checked Company Bids */}
      <Sheet
        open={Boolean(riskModalBid)}
        onClose={() => setRiskModalBid(null)}
        title={t('guardian.riskWarningTitle')}
        subtitle={riskModalBid?.maskedBidderLabel}
      >
        {riskModalBid && (
          <div className="space-y-4">
            <Card variant="warning" padding="sm" className="text-sm space-y-2">
              <div className="flex items-start gap-2">
                <ShieldAlert className="w-5 h-5 text-[#9A6700] shrink-0 mt-0.5" />
                <div>
                  <strong>{t('guardian.tierSystemChecked')}</strong>
                  <p className="text-xs text-[#526050] mt-1">{t('guardian.registryDisclaimer')}</p>
                </div>
              </div>
            </Card>

            <label className="flex items-start gap-2.5 text-sm font-medium cursor-pointer rounded-xl border border-[#E2DFD5] p-3 bg-[#FAF6EC]">
              <input
                type="checkbox"
                checked={riskAckChecked}
                onChange={(e) => setRiskAckChecked(e.target.checked)}
                className="h-5 w-5 accent-[#1B5E20] mt-0.5 shrink-0"
              />
              <span>{t('guardian.riskAckCheckbox')}</span>
            </label>

            <div className="flex flex-wrap gap-2">
              <Button
                disabled={!riskAckChecked}
                onClick={async () => {
                  const targetBid = riskModalBid;
                  setRiskModalBid(null);
                  await acceptCompanyRiskForDeal(targetBid.id);
                  await acceptBidToDeal(targetBid.id);
                }}
              >
                {t('landowner.acceptRiskMoveBtn')}
              </Button>
              <Button variant="secondary" onClick={() => setRiskModalBid(null)}>
                {t('common.cancel')}
              </Button>
            </div>
          </div>
        )}
      </Sheet>

      {whyTarget && (
        <TransparencyAppealSheet
          open={Boolean(whyTarget)}
          onClose={() => setWhyTarget(null)}
          targetType={whyTarget.targetType}
          targetId={whyTarget.targetId}
          targetLabel={whyTarget.targetLabel}
        />
      )}

      <LandOfferWizard
        open={wizardOpen}
        onClose={() => setWizardOpen(false)}
        ownerId={user?.uid || 'demo-owner'}
        ownerUid={user?.uid || 'demo-owner'}
        defaultState={activeParcel?.state || 'Karnataka'}
        defaultDistrict={activeParcel?.district || 'Mandya'}
        onPublish={(parcel, photos, surveyNum) => {
          void addParcel({
            id: parcel.id,
            name: parcel.name,
            state: parcel.state,
            district: parcel.district,
            taluk: parcel.taluk || parcel.district,
            village: parcel.village || parcel.taluk || parcel.district,
            areaAcres: parcel.areaAcres,
            lat: parcel.approxLat,
            lng: parcel.approxLng,
            soilType: parcel.soilType,
            waterSource: parcel.waterSource,
            irrigationType: parcel.irrigationType,
            ownershipStatus: 'owned',
            currentCrop: parcel.currentCrop,
            roadAccess: parcel.roadAccess,
            surveyNumber: surveyNum || 'Protected',
            visibility: parcel.visibility,
            usage: parcel.usage,
            permittedArrangements: parcel.permittedArrangements,
            minLeaseInrPerAcreYr: parcel.minLeaseInrPerAcreYr,
            listingHeadline: parcel.listingHeadline,
          });
          if (photos.length > 0) {
            setParcelPhotos((prev) => ({ ...prev, [parcel.id]: photos }));
          }
        }}
      />
    </div>
  );
};

