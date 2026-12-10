import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileCheck2,
  Flag,
  HelpCircle,
  Languages,
  Lock,
  Mail,
  Plus,
  Scale,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Upload,
  Users,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ArrangementType } from '../../domain/types';
import { calculatePriceSpread, formatINR } from '../../domain/calculators';
import {
  evaluateCompanyPermissions,
  REGISTRY_DISCLAIMER_TEXT,
} from '../../domain/guardianEngine';
import { apiClient, compressImageUnder300KB } from '../../services/apiClient';
import { useApp } from '../../context/AppContext';
import { useRegisterAction } from '../../voice/VoiceContext';
import { LeafletParcelMap } from '../common/LeafletParcelMap';
import { TransparencyAppealSheet } from '../common/TransparencyAppealSheet';
import { DataBadge } from '../../shared/DataBadge';
import { Button, Card, Chip, Field, INPUT_CLASS, Stat } from '../ui';

export const CompanyPortal: React.FC = () => {
  const { t } = useTranslation();
  const {
    user,
    language,
    parsedRoute,
    currentPath,
    navigate,
    companyVerification,
    parcels,
    submitCompanyVerification,
    bids,
    submitBid,
    deals,
    confirmOfflineSign,
    disputeDeal,
    submitContentReport,
    procurementRates,
    publishProcurementRate,
    procurementRequests,
    publishProcurementRequest,
    mandiPrices,
    produceListings,
    submitBuyerOffer,
    orders,
    createProduceOrder,
    advanceProduceOrder,
    companyTeamMembers,
    inviteTeamMember,
    trustSignals,
    messages,
    sendTranslatedMessage,
    showToast,
  } = useApp();

  const section: 'home' | 'find-land' | 'offers' | 'orders' | 'profile' =
    parsedRoute.section === 'find-land' || parsedRoute.section === 'discover'
      ? 'find-land'
      : parsedRoute.section === 'offers' ||
          parsedRoute.section === 'deals' ||
          parsedRoute.section === 'messages'
        ? 'offers'
        : parsedRoute.section === 'orders' || parsedRoute.section === 'procurement'
          ? 'orders'
          : parsedRoute.section === 'profile' ||
              parsedRoute.section === 'verification' ||
              parsedRoute.section === 'me'
            ? 'profile'
            : 'home';

  const [offersTab, setOffersTab] = useState<'bids' | 'deals' | 'messages'>('bids');
  const [inboxSubject, setInboxSubject] = useState('');
  const [inboxMessage, setInboxMessage] = useState('');
  const [inboxBusy, setInboxBusy] = useState(false);
  const [myInboxThreads, setMyInboxThreads] = useState<
    Array<{
      id: string;
      subject: string;
      message: string;
      status: string;
      replyText?: string;
      createdAt: string;
    }>
  >([]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const tabParam = params.get('tab');
    if (tabParam === 'bids' || tabParam === 'deals' || tabParam === 'messages') {
      setOffersTab(tabParam);
    }
  }, [currentPath]);

  useEffect(() => {
    if (section !== 'profile' || user?.isDemo) return;
    apiClient
      .fetchMyOwnerInboxMessages()
      .then((res) => {
        if (Array.isArray(res?.items)) setMyInboxThreads(res.items);
      })
      .catch(() => {});
  }, [section, user?.isDemo]);

  const myCompany = companyVerification.company;
  const trustTier = myCompany?.trustTier || 'registered';
  const isVerified = companyVerification.verified;

  // Automated Company Verification Form (Gmail accepted without penalty!)
  const [legalName, setLegalName] = useState(myCompany?.legalName || '');
  const [entityType, setEntityType] = useState(myCompany?.entityType || 'Private Limited');
  const [gstin, setGstin] = useState(myCompany?.gstin || '');
  const [cin, setCin] = useState(myCompany?.cinOrLlpin || '');
  const [pan, setPan] = useState(myCompany?.pan || '');
  const [businessEmail, setBusinessEmail] = useState(myCompany?.businessEmail || '');
  const [signatoryPhone, setSignatoryPhone] = useState(
    myCompany?.signatoryPhone || user?.phoneE164 || ''
  );
  const [registeredAddress, setRegisteredAddress] = useState(myCompany?.registeredAddress || '');
  const [docExtractText, setDocExtractText] = useState('');
  const [docImageData, setDocImageData] = useState<{
    base64: string;
    mimeType: string;
    fileName: string;
  } | null>(null);
  const [kybErrors, setKybErrors] = useState<string[]>([]);
  const [checkingBusy, setCheckingBusy] = useState(false);

  // Why / Appeal Sheet
  const [whyTarget, setWhyTarget] = useState<{
    targetType:
      | 'company'
      | 'parcel'
      | 'produce_listing'
      | 'land_interest'
      | 'message'
      | 'crop_knowledge'
      | 'expert_ticket'
      | 'deal'
      | 'user';
    targetId: string;
    targetLabel?: string;
  } | null>(null);

  // AI Land Matching
  const [nlQuery, setNlQuery] = useState(
    'Need 10+ acres black cotton soil in Dharwad for Tur plantation'
  );
  const [aiMatches, setAiMatches] = useState<
    Array<{
      parcelId: string;
      name: string;
      district: string;
      state: string;
      areaAcres: number;
      visibility: string;
      matchScore: number;
      reasons: string[];
    }>
  >([]);

  // Silent Bid Inline Form
  const [bidParcelId, setBidParcelId] = useState<string | null>(null);
  const [bidAmountPerAcre, setBidAmountPerAcre] = useState('22000');
  const [bidMonths, setBidMonths] = useState('36');
  const [bidArrangement, setBidArrangement] = useState<ArrangementType>('contract_farming');
  const [bidUse, setBidUse] = useState('Tur & Millet seed multiplication');

  // Procurement Rate Form
  const [rateCrop, setRateCrop] = useState('Finger Millet (Ragi)');
  const [rateVariety, setRateVariety] = useState('GPU-28');
  const [ratePrice, setRatePrice] = useState('4420');
  const [rateCentre, setRateCentre] = useState('Tumakuru Collection Hub');
  const [rateDistrict] = useState('Tumakuru');

  // C05 Open Procurement Request Form
  const [reqCrop, setReqCrop] = useState('Finger Millet (Ragi)');
  const [reqQty, setReqQty] = useState('120');
  const [reqRate, setReqRate] = useState('4350');
  const [reqDistrict, setReqDistrict] = useState('Mandya');
  const [reqWindow, setReqWindow] = useState('Dec 2026');

  // C07 Team Member Invite Form
  const [memberName, setMemberName] = useState('');
  const [memberRole, setMemberRole] = useState('Procurement Officer');
  const [memberContact, setMemberContact] = useState('');

  const [chatText, setChatText] = useState('');
  const [showOriginalMap, setShowOriginalMap] = useState<Record<string, boolean>>({});

  // Company ONLY sees owner-permitted parcels (public or confidential; NEVER private)
  const discoverableParcels = useMemo(
    () => parcels.filter((p) => p.visibility === 'public' || p.visibility === 'confidential'),
    [parcels]
  );

  const myBids = useMemo(
    () =>
      bids.filter(
        (b) =>
          b.bidderUserId === user?.uid || (myCompany?.id && b.bidderCompanyId === myCompany.id)
      ),
    [bids, myCompany?.id, user?.uid]
  );

  const myActiveBidCount = useMemo(
    () => myBids.filter((b) => b.status !== 'rejected' && b.status !== 'expired').length,
    [myBids]
  );

  const permissions = useMemo(
    () => evaluateCompanyPermissions(myCompany, myActiveBidCount, false),
    [myActiveBidCount, myCompany]
  );

  const myTrust = myCompany ? trustSignals[myCompany.id] : undefined;

  const tierLabel =
    trustTier === 'system_checked'
      ? t('guardian.tierSystemChecked')
      : t('guardian.tierRegistered');

  const tierChipTone: 'green' | 'amber' | 'neutral' =
    trustTier === 'system_checked' ? 'green' : 'amber';

  const downloadEvidencePack = (dealId: string, text: string) => {
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vanamitra-dispute-${dealId}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  useRegisterAction('company.submit_verification', {
    run: async () => {
      if (section !== 'profile') navigate('/company/profile');
      setKybErrors([]);
      setCheckingBusy(true);
      try {
        const res = await submitCompanyVerification({
          id: myCompany?.id,
          legalName: legalName || myCompany?.legalName || 'New Agro Enterprise',
          entityType,
          gstin,
          cinOrLlpin: cin,
          pan,
          businessEmail,
          signatoryPhone,
          registeredAddress,
          documentTextExtract: docExtractText || undefined,
          documentBase64: docImageData?.base64,
          documentMimeType: docImageData?.mimeType,
          documents: docImageData
            ? [
                {
                  label: 'GST / Registration Certificate',
                  fileName: docImageData.fileName,
                  uploadedAt: new Date().toISOString(),
                },
              ]
            : undefined,
        });
        if (!res.ok && res.errors) {
          setKybErrors(res.errors);
          return { ok: false, status: 'error', message: res.errors[0] };
        }
        return { ok: true, status: 'executed', message: t('company.runCheckSubmitBtn') };
      } finally {
        setCheckingBusy(false);
      }
    },
  });

  useRegisterAction('company.send_bid', {
    availability: () => ({
      available: Boolean(permissions.canSubmitBids && discoverableParcels.length > 0),
    }),
    run: async () => {
      const target = discoverableParcels.find(
        (p) => p.moderationStatus !== 'suspended' && p.moderationStatus !== 'auto_hidden'
      );
      if (!target) {
        return { ok: false, status: 'unavailable', message: t('company.discoverTitle') };
      }
      if (section !== 'find-land') navigate('/company/find-land');
      const perAcre = Number(bidAmountPerAcre) || 18000;
      const ok = await submitBid({
        opportunityId: `opp_${target.id}`,
        parcelId: target.id,
        parcelOwnerId: target.ownerId,
        bidderUserId: user?.uid || 'demo_company_user',
        bidderCompanyId: myCompany?.id,
        bidderTrustTier: trustTier,
        maskedBidderLabel: `${myCompany?.tradeName || 'Agro Enterprise'} · ${
          isVerified ? t('guardian.tierSystemChecked') : t('guardian.tierRegistered')
        }`,
        amountPerAcreInr: perAcre,
        totalValueInr: Math.round(perAcre * target.areaAcres),
        durationMonths: Number(bidMonths) || 24,
        arrangementType: bidArrangement,
        intendedUse: bidUse,
        operatingPlan: 'Inputs + soil test support + local harvest procurement.',
        paymentSchedule: '50% advance + 50% post-harvest.',
        depositInr: Math.round(perAcre * target.areaAcres * 0.2),
        conditions: 'Standard stamped agreement subject to field visit.',
        riskIndicator: isVerified ? 'amber' : 'amber',
        riskPlainText: t('guardian.registryDisclaimer'),
        status: 'submitted',
        expiresAt: '2026-12-31T23:59:59Z',
      });
      return {
        ok,
        status: ok ? 'executed' : 'error',
        message: `${target.district} · ${formatINR(perAcre)}`,
      };
    },
  });

  useRegisterAction('company.place_produce_order', {
    availability: () => ({ available: Boolean(produceListings.length > 0) }),
    run: async () => {
      const lot = produceListings.find(
        (l) => l.moderationStatus !== 'suspended' && l.moderationStatus !== 'auto_hidden'
      );
      if (!lot) {
        return { ok: false, status: 'unavailable', message: t('company.farmerListingsTitle') };
      }
      if (section !== 'orders') navigate('/company/orders');
      const qty = Math.min(10, lot.quantityQuintals);
      await createProduceOrder(lot.id, qty, lot.askPriceInrPerQuintal);
      return { ok: true, status: 'executed', message: `${lot.crop} (${qty} ${t('common.qtl')})` };
    },
  });

  useRegisterAction('owner.send_message', {
    availability: () => ({ available: true }),
    run: async (params) => {
      setOffersTab('messages');
      if (section !== 'offers') navigate('/company/offers?tab=messages');
      const txt = typeof params.messageText === 'string' ? params.messageText.trim() : '';
      if (txt) {
        await sendTranslatedMessage('conv_demo_01', txt);
        return { ok: true, status: 'executed', message: txt };
      }
      return { ok: true, status: 'executed', message: t('landowner.messagesTitle') };
    },
  });

  const verificationBanner = !isVerified && section !== 'profile' && (
    <Card variant="warning" className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-start gap-2.5 min-w-0">
        <AlertTriangle className="w-5 h-5 text-[#9A6700] shrink-0 mt-0.5" />
        <div className="text-sm text-[#1A2419]">
          <strong>
            {t('company.unverifiedBadge', {
              defaultValue: 'Unverified · Documents not checked',
            })}
          </strong>{' '}
          <span className="text-[#526050]">
            {t('company.optionalCheckHint', {
              defaultValue:
                'You can browse approximate land blocks, send bids, and place produce orders immediately. Add optional GSTIN / PAN / Certificate anytime to earn the System-Checked badge.',
            })}
          </span>
        </div>
      </div>
      <Button size="compact" onClick={() => navigate('/company/profile')}>
        <ShieldCheck className="w-4 h-4 shrink-0" />
        <span>{t('company.openCheckBtn')}</span>
      </Button>
    </Card>
  );

  return (
    <div className="space-y-5 min-w-0">
      {verificationBanner}

      {/* HOME */}
      {section === 'home' && (
        <div className="space-y-5 min-w-0">
          <Card className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Chip tone={tierChipTone}>{tierLabel}</Chip>
                  <Chip tone="neutral">
                    {myCompany?.domainEmailVerified
                      ? t('company.domainEmailBadge')
                      : t('company.gmailAcceptedBadge')}
                  </Chip>
                </div>
                <h1 className="text-2xl font-bold text-[#1A2419]">
                  {myCompany?.legalName || t('shell.companyWorkspace')}
                </h1>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  size="compact"
                  variant="ghost"
                  onClick={() =>
                    setWhyTarget({
                      targetType: 'company',
                      targetId: myCompany?.id || 'comp_demo',
                      targetLabel: myCompany?.legalName || t('company.kybTitle'),
                    })
                  }
                >
                  <HelpCircle className="w-4 h-4 shrink-0" />
                  <span>{t('guardian.whyDecidedShort')}</span>
                </Button>
                <Button
                  size="compact"
                  variant="secondary"
                  onClick={() => navigate('/company/profile')}
                >
                  {t('company.runCheckBtn')}
                </Button>
              </div>
            </div>

            <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,10rem),1fr))] gap-3">
              <Stat label={t('company.statDiscovered')} value={discoverableParcels.length} />
              <Stat
                label={t('company.statBidCap')}
                value={`${myActiveBidCount}/${permissions.maxActiveBids}`}
              />
              <Stat label={t('company.ordersTitle')} value={orders.length} />
              <Stat
                label={t('company.trustHistoryLabel')}
                tone="green"
                value={
                  myTrust && !myTrust.insufficientHistory
                    ? `${myTrust.completedDeals} · ${myTrust.contractCompletionRate}%`
                    : t('company.insufficientHistory')
                }
              />
            </div>

            <Card variant="tint" padding="sm" className="text-xs text-[#526050] flex items-start gap-2">
              <ShieldAlert className="w-4 h-4 text-[#9A6700] shrink-0 mt-0.5" />
              <span>{t('guardian.registryDisclaimer', { defaultValue: REGISTRY_DISCLAIMER_TEXT })}</span>
            </Card>
          </Card>

          <Card className="text-sm space-y-2">
            <h2 className="font-bold text-base">{t('company.trustRulesTitle')}</h2>
            <p className="text-[#526050]">{t('company.trustRulesDesc')}</p>
          </Card>
        </div>
      )}

      {/* FIND LAND & AI NATURAL LANGUAGE MATCHING */}
      {section === 'find-land' && (
        <Card className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h1 className="text-xl font-bold">{t('company.discoverTitle')}</h1>
            <Chip tone={isVerified ? 'green' : 'amber'}>
              {isVerified
                ? t('guardian.tierSystemCheckedShort')
                : t('guardian.tierRegistered')}
            </Chip>
          </div>

          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              value={nlQuery}
              onChange={(e) => setNlQuery(e.target.value)}
              placeholder={t('company.requirementPlaceholder')}
              className={`${INPUT_CLASS} flex-1 min-w-[12rem]`}
            />
            <Button
              size="compact"
              onClick={async () => {
                const res = await apiClient.matchLand(nlQuery, discoverableParcels);
                if (Array.isArray(res?.matches)) setAiMatches(res.matches);
              }}
            >
              <Sparkles className="w-4 h-4 shrink-0" />
              <span>{t('company.aiMatchBtn')}</span>
            </Button>
          </div>

          {aiMatches.length > 0 && (
            <Card variant="tint" padding="sm" className="space-y-2 border-[#1B5E20]/30">
              <div className="text-xs font-bold uppercase text-[#1B5E20]">
                {t('company.aiRankedTitle')}
              </div>
              {aiMatches.map((m) => (
                <Card
                  key={m.parcelId}
                  padding="sm"
                  className="flex flex-wrap items-center justify-between gap-2 text-sm"
                >
                  <div>
                    <strong>
                      {m.district}, {m.state}
                    </strong>{' '}
                    · {m.areaAcres} {t('common.acShort')} (
                    {t(`enum.visibility.${m.visibility}`, { defaultValue: m.visibility })})
                    <div className="text-xs text-[#526050]">{m.reasons.join(' · ')}</div>
                  </div>
                  <span className="tabular-nums font-bold text-[#1B5E20]">
                    {t('seeker.fitMatch', { score: m.matchScore })}
                  </span>
                </Card>
              ))}
            </Card>
          )}

          <LeafletParcelMap
            centerLat={discoverableParcels[0]?.approxLat || 14.4}
            centerLng={discoverableParcels[0]?.approxLng || 76.1}
            zoom={7}
            markers={discoverableParcels
              .filter((p) => p.moderationStatus !== 'suspended' && p.moderationStatus !== 'auto_hidden')
              .map((p) => ({
                id: p.id,
                lat: p.approxLat,
                lng: p.approxLng,
                label: `${p.district} · ${p.areaAcres} ${t('common.acShort')}`,
                subtitle: `${t(`enum.soilType.${p.soilType}`, { defaultValue: p.soilType })} · ${t(`enum.waterSource.${p.waterSource}`, { defaultValue: p.waterSource })}`,
              }))}
            heightClass="h-64"
          />

          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,17rem),1fr))] gap-4">
            {discoverableParcels.map((p) => {
              const isBlockedParcel =
                p.moderationStatus === 'suspended' || p.moderationStatus === 'auto_hidden';
              const canBidThis =
                !isBlockedParcel && permissions.remainingBids > 0 && Boolean(user);
              return (
                <Card key={p.id} variant="tint" padding="sm" className="space-y-3">
                  <div className="flex flex-wrap justify-between items-start gap-2">
                    <div className="min-w-0">
                      <h2 className="font-bold text-base">
                        {p.district} · {p.areaAcres} {t('common.acres')}
                      </h2>
                      <div className="text-xs text-[#526050]">
                        {p.taluk}, {p.state} ·{' '}
                        {t(`enum.soilType.${p.soilType}`, { defaultValue: p.soilType })} ·{' '}
                        {t(`enum.waterSource.${p.waterSource}`, { defaultValue: p.waterSource })} ·{' '}
                        {t(`enum.visibility.${p.visibility}`, { defaultValue: p.visibility })}
                      </div>
                      {isBlockedParcel && (
                        <Chip tone="red" className="mt-1">
                          {t('company.suspendedChip', { status: p.moderationStatus })}
                        </Chip>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <Button
                        size="compact"
                        data-voice-target="company-submit-bid-btn"
                        disabled={!canBidThis}
                        onClick={() => setBidParcelId(p.id)}
                      >
                        {isBlockedParcel
                          ? t('company.listingSuspendedBtn')
                          : permissions.remainingBids === 0
                            ? t('company.bidCapBtn')
                            : t('company.submitBidBtn')}
                      </Button>
                      <Button
                        size="compact"
                        variant="ghost"
                        onClick={() => submitContentReport('parcel', p.id, 'Suspicious listing details')}
                        title={t('landowner.reportBtn')}
                        aria-label={t('landowner.reportBtn')}
                      >
                        <Flag className="w-3.5 h-3.5 shrink-0" />
                      </Button>
                      <Button
                        size="compact"
                        variant="ghost"
                        onClick={() =>
                          setWhyTarget({
                            targetType: 'parcel',
                            targetId: p.id,
                            targetLabel: `${p.district}`,
                          })
                        }
                      >
                        {t('guardian.whyDecidedShort')}
                      </Button>
                    </div>
                  </div>

                  {bidParcelId === p.id && canBidThis && (
                    <Card padding="sm" className="space-y-2.5 border-[#1B5E20]/40">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="text-xs font-bold text-[#1B5E20]">
                          {t('company.submitBidTitle')}
                        </div>
                        <Chip tone="amber">{t('landowner.notIndependentlyVerified')}</Chip>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <Field label={t('company.amountPerAcreLabel')} htmlFor={`bid-amt-${p.id}`}>
                          <input
                            id={`bid-amt-${p.id}`}
                            type="number"
                            value={bidAmountPerAcre}
                            onChange={(e) => setBidAmountPerAcre(e.target.value)}
                            className={`${INPUT_CLASS} tabular-nums`}
                          />
                        </Field>
                        <Field label={t('company.durationLabel')} htmlFor={`bid-months-${p.id}`}>
                          <input
                            id={`bid-months-${p.id}`}
                            type="number"
                            value={bidMonths}
                            onChange={(e) => setBidMonths(e.target.value)}
                            className={`${INPUT_CLASS} tabular-nums`}
                          />
                        </Field>
                      </div>
                      <Field label={t('company.arrangementLabel')} htmlFor={`bid-arr-${p.id}`}>
                        <select
                          id={`bid-arr-${p.id}`}
                          value={bidArrangement}
                          onChange={(e) => setBidArrangement(e.target.value as ArrangementType)}
                          className={INPUT_CLASS}
                        >
                          <option value="contract_farming">
                            {t('enum.arrangement.contract_farming')}
                          </option>
                          <option value="plantation">{t('enum.arrangement.plantation')}</option>
                          <option value="cash_lease">{t('enum.arrangement.cash_lease')}</option>
                          <option value="crop_share">{t('enum.arrangement.crop_share')}</option>
                        </select>
                      </Field>
                      <Field label={t('company.intendedUseLabel')} htmlFor={`bid-use-${p.id}`}>
                        <input
                          id={`bid-use-${p.id}`}
                          type="text"
                          value={bidUse}
                          onChange={(e) => setBidUse(e.target.value)}
                          className={INPUT_CLASS}
                        />
                      </Field>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          size="compact"
                          onClick={async () => {
                            const perAcre = Number(bidAmountPerAcre) || 18000;
                            const ok = await submitBid({
                              opportunityId: `opp_${p.id}`,
                              parcelId: p.id,
                              parcelOwnerId: p.ownerId,
                              bidderUserId: user?.uid || 'demo_company_user',
                              bidderCompanyId: myCompany?.id,
                              bidderTrustTier: trustTier,
                              maskedBidderLabel: `${myCompany?.tradeName || 'Agro Enterprise'} · ${t('guardian.tierSystemChecked')}`,
                              amountPerAcreInr: perAcre,
                              totalValueInr: Math.round(perAcre * p.areaAcres),
                              durationMonths: Number(bidMonths) || 24,
                              arrangementType: bidArrangement,
                              intendedUse: bidUse,
                              operatingPlan: 'Inputs + soil test support + local harvest procurement.',
                              paymentSchedule: '50% advance + 50% post-harvest.',
                              depositInr: Math.round(perAcre * p.areaAcres * 0.2),
                              conditions: 'Standard stamped agreement subject to field visit.',
                              riskIndicator: 'amber',
                              riskPlainText: t('guardian.registryDisclaimer'),
                              status: 'submitted',
                              expiresAt: '2026-12-31T23:59:59Z',
                            });
                            if (ok) setBidParcelId(null);
                          }}
                        >
                          {t('company.sendBidBtn')}
                        </Button>
                        <Button
                          size="compact"
                          variant="secondary"
                          onClick={() => setBidParcelId(null)}
                        >
                          {t('common.cancel')}
                        </Button>
                      </div>
                    </Card>
                  )}
                </Card>
              );
            })}
          </div>
        </Card>
      )}

      {/* MY OFFERS (BIDS · DEALS · MESSAGES) */}
      {section === 'offers' && (
        <div className="space-y-5 min-w-0">
          <div className="flex flex-wrap gap-2">
            <Chip
              interactive
              active={offersTab === 'bids'}
              onClick={() => setOffersTab('bids')}
            >
              {t('company.dealsTitle')} ({myBids.length})
            </Chip>
            <Chip
              interactive
              active={offersTab === 'deals'}
              onClick={() => setOffersTab('deals')}
            >
              {t('company.partnershipDealsTitle')} ({deals.length})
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
            <Card className="space-y-3">
              <h1 className="text-xl font-bold">{t('company.dealsTitle')}</h1>
            {myBids.length === 0 ? (
              <p className="text-sm text-[#526050]">{t('company.noBids')}</p>
            ) : (
              myBids.map((b) => (
                <Card
                  key={b.id}
                  variant="tint"
                  padding="sm"
                  className="text-sm flex flex-wrap justify-between items-center gap-2"
                >
                  <div>
                    <div className="font-bold">
                      {formatINR(b.amountPerAcreInr)} {t('common.perAcreYr')} ·{' '}
                      {t(`enum.arrangement.${b.arrangementType}`, {
                        defaultValue: b.arrangementType.replace(/_/g, ' '),
                      })}{' '}
                      ({b.durationMonths}m)
                    </div>
                    <div className="text-xs text-[#526050]">{b.intendedUse}</div>
                    <div className="text-[11px] text-[#9A6700] mt-0.5">
                      {t('landowner.notIndependentlyVerified')}
                    </div>
                  </div>
                  <Chip tone="green">
                    {t(`enum.dealState.${b.status}`, {
                      defaultValue: b.status.replace(/_/g, ' '),
                    })}
                  </Chip>
                </Card>
              ))
            )}
            </Card>
          )}

          {offersTab === 'deals' && (
            <Card className="space-y-3">
              <h2 className="text-xl font-bold">{t('company.partnershipDealsTitle')}</h2>
            {deals.map((d) => {
              const isFrozen = Boolean(d.frozen || d.status === 'disputed');
              return (
                <Card key={d.id} variant="tint" padding="sm" className="space-y-3 text-sm">
                  <div className="flex flex-wrap justify-between items-center gap-2 font-bold">
                    <span>
                      {d.parcelName} ({d.areaAcres} {t('common.acShort')})
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Chip tone={isFrozen ? 'red' : 'green'}>
                        {isFrozen
                          ? t('landowner.frozenDisputedChip')
                          : t(`enum.dealState.${d.status}`, {
                              defaultValue: d.status.replace(/_/g, ' '),
                            })}
                      </Chip>
                      <Chip tone="amber">{t('landowner.notIndependentlyVerified')}</Chip>
                    </div>
                  </div>
                  <p className="text-xs text-[#526050]">{d.summaryText}</p>

                  {isFrozen && (
                    <Card variant="danger" padding="sm" className="space-y-2 text-xs">
                      <div className="font-bold text-[#C62828]">{t('landowner.frozenBodyTitle')}</div>
                      <p className="text-[#1A2419]">{t('landowner.frozenBodyDesc')}</p>
                      {d.disputeEvidencePack && (
                        <div className="space-y-1 bg-white/80 rounded-lg p-2 border border-[#E2DFD5]">
                          <div className="font-semibold">
                            {t('company.timelineEvents', {
                              count: d.disputeEvidencePack.timeline.length,
                            })}
                          </div>
                          {d.disputeEvidencePack.timeline.slice(-5).map((ev) => (
                            <div key={ev.id} className="text-[11px] text-[#526050]">
                              {new Date(ev.timestamp).toLocaleString('en-IN')} · {ev.fromState} →{' '}
                              <strong>{ev.toState}</strong> · {ev.note}
                            </div>
                          ))}
                        </div>
                      )}
                      <div className="flex flex-wrap gap-2">
                        {d.disputeEvidencePack && (
                          <Button
                            size="compact"
                            variant="secondary"
                            onClick={() =>
                              downloadEvidencePack(d.id, d.disputeEvidencePack!.summaryText)
                            }
                          >
                            <Download className="w-3.5 h-3.5 shrink-0" />
                            <span>{t('landowner.downloadEvidenceBtn')}</span>
                          </Button>
                        )}
                        <Button
                          size="compact"
                          variant="ghost"
                          onClick={() =>
                            setWhyTarget({
                              targetType: 'deal',
                              targetId: d.id,
                              targetLabel: d.parcelName,
                            })
                          }
                        >
                          <Scale className="w-3.5 h-3.5 shrink-0" />
                          <span>{t('guardian.askForReview')}</span>
                        </Button>
                      </div>
                    </Card>
                  )}

                  <div className="flex flex-wrap gap-2">
                    {!d.partnerSignedOfflineConfirmed && (
                      <Button
                        size="compact"
                        disabled={isFrozen}
                        onClick={() => confirmOfflineSign(d.id, 'partner')}
                      >
                        {t('company.confirmPartnerSignBtn')}
                      </Button>
                    )}
                    {!isFrozen && (
                      <Button
                        size="compact"
                        variant="danger"
                        onClick={() => disputeDeal(d.id)}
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
                          targetId: d.id,
                          targetLabel: d.parcelName,
                        })
                      }
                    >
                      {t('guardian.whyDecidedShort')}
                    </Button>
                  </div>
                </Card>
              );
            })}
            </Card>
          )}

          {offersTab === 'messages' && (
            <Card className="space-y-4">
              <div className="flex items-center gap-2 font-bold text-xl">
                <Languages className="w-5 h-5 text-[#1E3A5F] shrink-0" />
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
                              submitContentReport(
                                'message',
                                m.id,
                                'Suspicious or off-platform payment request'
                              )
                            }
                            className="underline text-[#C62828] cursor-pointer"
                          >
                            {t('landowner.reportBtn')}
                          </button>
                        </div>
                      </div>
                      <div className="text-sm text-[#1A2419]">{displayText}</div>
                      {m.containsFinancialTerms && (
                        <div className="text-[11px] text-[#6D4C41]">
                          {t('landowner.financialWarning')}
                        </div>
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

      {/* PROCUREMENT, REQUESTS, PRODUCE & ORDERS */}
      {section === 'orders' && (
        <div className="space-y-5 min-w-0">
          <Card className="space-y-4">
            <h1 className="text-xl font-bold">{t('company.publishRateHeading')}</h1>
            <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,11rem),1fr))] gap-3 items-end">
              <Field label={t('company.cropLabel')} htmlFor="rate-crop">
                <input
                  id="rate-crop"
                  value={rateCrop}
                  onChange={(e) => setRateCrop(e.target.value)}
                  className={INPUT_CLASS}
                />
              </Field>
              <Field label={t('market.varietyLabel')} htmlFor="rate-variety">
                <input
                  id="rate-variety"
                  value={rateVariety}
                  onChange={(e) => setRateVariety(e.target.value)}
                  className={INPUT_CLASS}
                />
              </Field>
              <Field label={t('company.ratePerQtlLabel')} htmlFor="rate-price">
                <input
                  id="rate-price"
                  type="number"
                  value={ratePrice}
                  onChange={(e) => setRatePrice(e.target.value)}
                  className={`${INPUT_CLASS} tabular-nums`}
                />
              </Field>
              <Field label={t('company.centreLabel')} htmlFor="rate-centre">
                <input
                  id="rate-centre"
                  value={rateCentre}
                  onChange={(e) => setRateCentre(e.target.value)}
                  className={INPUT_CLASS}
                />
              </Field>
              <Button
                onClick={() =>
                  publishProcurementRate({
                    companyId: myCompany?.id || 'comp_sahyadri_millet',
                    companyName: `${myCompany?.tradeName || myCompany?.legalName || 'Company'}`,
                    crop: rateCrop,
                    variety: rateVariety,
                    ratePerQuintalInr: Number(ratePrice) || 4300,
                    collectionCentre: rateCentre,
                    district: rateDistrict,
                    validUntil: '2026-12-31',
                    active: true,
                  })
                }
              >
                {t('company.publishRateBtn')}
              </Button>
            </div>

            <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,16rem),1fr))] gap-3">
              {procurementRates.map((r) => {
                const mandi = mandiPrices.find((m) =>
                  m.commodity.toLowerCase().includes(r.crop.split(' ')[0].toLowerCase())
                );
                const spread = mandi
                  ? calculatePriceSpread(mandi.modalPrice, r.ratePerQuintalInr)
                  : null;
                return (
                  <Card key={r.id} variant="tint" padding="sm" className="text-sm space-y-1">
                    <div className="flex flex-wrap justify-between gap-2 font-bold">
                      <span>
                        {r.crop} ({r.variety})
                      </span>
                      <span className="tabular-nums text-[#1B5E20]">
                        {formatINR(r.ratePerQuintalInr)} {t('common.perQtl')}
                      </span>
                    </div>
                    <div className="text-xs text-[#526050]">
                      {r.companyName} · {r.collectionCentre}
                    </div>
                    {spread && (
                      <div className="text-xs text-[#6D4C41]">
                        {t('market.grossSpread')} ({mandi?.market}):{' '}
                        <strong className="tabular-nums">
                          {spread.priceSpreadInrPerQuintal! >= 0 ? '+' : ''}
                          {formatINR(spread.priceSpreadInrPerQuintal!)} {t('common.perQtl')}
                        </strong>
                      </div>
                    )}
                  </Card>
                );
              })}
            </div>
          </Card>

          {/* C05 Open Procurement Requests */}
          <Card className="space-y-4">
            <h2 className="text-lg font-bold">{t('company.openReqTitle')}</h2>
            <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,10.5rem),1fr))] gap-3 items-end">
              <Field label={t('company.cropLabel')} htmlFor="req-crop">
                <input
                  id="req-crop"
                  value={reqCrop}
                  onChange={(e) => setReqCrop(e.target.value)}
                  className={INPUT_CLASS}
                />
              </Field>
              <Field label={t('market.qtyLabel')} htmlFor="req-qty">
                <input
                  id="req-qty"
                  type="number"
                  value={reqQty}
                  onChange={(e) => setReqQty(e.target.value)}
                  className={`${INPUT_CLASS} tabular-nums`}
                />
              </Field>
              <Field label={t('company.ratePerQtlLabel')} htmlFor="req-rate">
                <input
                  id="req-rate"
                  type="number"
                  value={reqRate}
                  onChange={(e) => setReqRate(e.target.value)}
                  className={`${INPUT_CLASS} tabular-nums`}
                />
              </Field>
              <Field label={t('onboarding.districtLabel')} htmlFor="req-dist">
                <input
                  id="req-dist"
                  value={reqDistrict}
                  onChange={(e) => setReqDistrict(e.target.value)}
                  className={INPUT_CLASS}
                />
              </Field>
              <Field label={t('market.deliveryWindow')} htmlFor="req-win">
                <input
                  id="req-win"
                  value={reqWindow}
                  onChange={(e) => setReqWindow(e.target.value)}
                  className={INPUT_CLASS}
                />
              </Field>
              <Button
                onClick={() =>
                  publishProcurementRequest({
                    companyId: myCompany?.id || 'comp_sahyadri_millet',
                    companyName: myCompany?.tradeName || myCompany?.legalName || 'Company',
                    crop: reqCrop,
                    quantityQuintals: Number(reqQty) || 50,
                    targetRateInrPerQuintal: Number(reqRate) || 4300,
                    district: reqDistrict,
                    deliveryWindow: reqWindow,
                  })
                }
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span>{t('company.publishReqBtn')}</span>
              </Button>
            </div>
            <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,15rem),1fr))] gap-3">
              {procurementRequests.map((req) => (
                <Card key={req.id} variant="tint" padding="sm" className="text-xs space-y-1">
                  <div className="flex flex-wrap justify-between gap-2 font-bold text-sm">
                    <span>
                      {req.crop} · {req.quantityQuintals} {t('common.qtl')}
                    </span>
                    <span className="tabular-nums text-[#1B5E20]">
                      {formatINR(req.targetRateInrPerQuintal)} {t('common.perQtl')}
                    </span>
                  </div>
                  <div className="text-[#526050]">
                    {req.companyName} · {req.district} · {t('market.deliveryWindow')}:{' '}
                    {req.deliveryWindow}
                  </div>
                </Card>
              ))}
            </div>
          </Card>

          <Card className="space-y-3">
            <h2 className="text-lg font-bold">{t('company.farmerListingsTitle')}</h2>
            <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,16rem),1fr))] gap-3">
              {produceListings.map((lot) => {
                const isSuspendedLot =
                  lot.moderationStatus === 'suspended' || lot.moderationStatus === 'auto_hidden';
                const offerQty = Math.min(10, lot.quantityQuintals);
                return (
                  <Card key={lot.id} variant="tint" padding="sm" className="space-y-2 text-sm">
                    <div className="flex flex-wrap justify-between gap-2 font-bold">
                      <span>
                        {lot.crop} · {lot.quantityQuintals} {t('common.qtl')}
                      </span>
                      <span className="tabular-nums text-[#1B5E20]">
                        {formatINR(lot.askPriceInrPerQuintal)} {t('common.perQtl')}
                      </span>
                    </div>
                    <div className="text-xs text-[#526050]">
                      {lot.sellerName} · {lot.district}, {lot.state} · {t('common.grade')} {lot.grade}
                    </div>
                    {isSuspendedLot && (
                      <Chip tone="red">{t('company.suspendedChip', { status: lot.moderationStatus })}</Chip>
                    )}
                    <div className="flex flex-wrap gap-1.5">
                      <Button
                        size="compact"
                        data-voice-target="company-place-order-btn"
                        disabled={isSuspendedLot}
                        onClick={() =>
                          createProduceOrder(lot.id, offerQty, lot.askPriceInrPerQuintal)
                        }
                      >
                        {t('company.orderLotBtn')} ({offerQty} {t('common.qtl')})
                      </Button>
                      <Button
                        size="compact"
                        variant="secondary"
                        disabled={isSuspendedLot}
                        onClick={() =>
                          submitBuyerOffer(
                            lot.id,
                            offerQty,
                            Math.round(lot.askPriceInrPerQuintal * 0.96),
                            t('company.defaultOfferNote')
                          )
                        }
                      >
                        {t('company.makeOfferBtn')}
                      </Button>
                      <Button
                        size="compact"
                        variant="ghost"
                        aria-label={t('landowner.reportBtn')}
                        onClick={() =>
                          submitContentReport('produce_listing', lot.id, 'Suspicious produce listing')
                        }
                      >
                        <Flag className="w-3.5 h-3.5 shrink-0" />
                      </Button>
                      <Button
                        size="compact"
                        variant="ghost"
                        onClick={() =>
                          setWhyTarget({
                            targetType: 'produce_listing',
                            targetId: lot.id,
                            targetLabel: lot.crop,
                          })
                        }
                      >
                        {t('guardian.whyDecidedShort')}
                      </Button>
                    </div>
                  </Card>
                );
              })}
            </div>
          </Card>

          <Card className="space-y-4">
            <h2 className="text-xl font-bold">{t('company.ordersTitle')}</h2>
            <p className="text-sm text-[#526050]">{t('company.ordersSandboxNote')}</p>
            {orders.map((ord) => (
              <Card key={ord.id} variant="tint" padding="sm" className="space-y-3 text-sm">
                <div className="flex flex-wrap justify-between gap-2 font-bold">
                  <span>
                    {ord.crop} · {ord.quantityQuintals} {t('common.qtl')} ·{' '}
                    {formatINR(ord.totalAmountInr)}
                  </span>
                  <Chip tone="green">
                    {t(`enum.orderState.${ord.status}`, {
                      defaultValue: ord.status.replace(/_/g, ' '),
                    })}
                  </Chip>
                </div>
                <div className="text-xs text-[#526050]">
                  {ord.sellerLabel} · {t('market.refLabel')}: {ord.paymentReference || '—'} ·{' '}
                  {t('market.buyerConfirmed')}:{' '}
                  {ord.buyerPaymentConfirmed ? t('common.yesWord') : t('common.noWord')} ·{' '}
                  {t('market.sellerConfirmed')}:{' '}
                  {ord.sellerPaymentConfirmed ? t('common.yesWord') : t('common.noWord')}
                </div>
                <div className="flex flex-wrap gap-2">
                  {!ord.buyerPaymentConfirmed && (
                    <Button
                      size="compact"
                      data-voice-target="company-confirm-payment-btn"
                      onClick={() =>
                        advanceProduceOrder(ord.id, 'payment_confirmed', {
                          buyerPaymentConfirmed: true,
                        })
                      }
                    >
                      {t('company.confirmPaymentSentBtn')}
                    </Button>
                  )}
                </div>
              </Card>
            ))}
          </Card>
        </div>
      )}

      {/* COMPANY PROFILE, OPTIONAL VERIFICATION, TEAM & CONTACT VANAMITRA */}
      {section === 'profile' && (
        <div className="space-y-5 min-w-0">
          <Card variant={isVerified ? 'highlight' : 'warning'} className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-bold text-lg text-[#1A2419]">
                <ShieldCheck className="w-5 h-5 text-[#1B5E20] shrink-0" />
                <span>{t('company.trackerTitle')}</span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Chip tone={tierChipTone}>{tierLabel}</Chip>
                <Button
                  size="compact"
                  variant="ghost"
                  onClick={() =>
                    setWhyTarget({
                      targetType: 'company',
                      targetId: myCompany?.id || 'comp_demo',
                      targetLabel: myCompany?.legalName || t('company.kybTitle'),
                    })
                  }
                >
                  {t('guardian.whyDecidedTitle')}
                </Button>
              </div>
            </div>

            <p className="text-sm text-[#526050]">
              {trustTier === 'system_checked'
                ? t('company.trackerPassedDesc')
                : t('company.trackerPendingDesc')}
            </p>

            <Card variant="tint" padding="sm" className="text-xs text-[#1A2419] flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-[#9A6700] shrink-0 mt-0.5" />
              <span>{t('guardian.registryDisclaimer', { defaultValue: REGISTRY_DISCLAIMER_TEXT })}</span>
            </Card>
          </Card>

          <Card className="space-y-4">
            <div>
              <h1 className="text-xl font-bold">{t('company.formTitle')}</h1>
              <p className="text-sm text-[#526050]">{t('company.gmailNote')}</p>
            </div>

            <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,15rem),1fr))] gap-3">
              <Field label={t('company.legalNameLabel')} htmlFor="kyb-name">
                <input
                  id="kyb-name"
                  value={legalName}
                  onChange={(e) => setLegalName(e.target.value)}
                  className={INPUT_CLASS}
                />
              </Field>
              <Field label={t('company.entityTypeLabel')} htmlFor="kyb-type">
                <select
                  id="kyb-type"
                  value={entityType}
                  onChange={(e) => setEntityType(e.target.value)}
                  className={INPUT_CLASS}
                >
                  <option value="Private Limited">{t('enum.entityType.Private Limited')}</option>
                  <option value="LLP">{t('enum.entityType.LLP')}</option>
                  <option value="FPO">{t('enum.entityType.FPO')}</option>
                  <option value="Proprietorship">{t('enum.entityType.Proprietorship')}</option>
                </select>
              </Field>
              <Field label={t('company.gstinLabel')} htmlFor="kyb-gstin">
                <input
                  id="kyb-gstin"
                  value={gstin}
                  onChange={(e) => setGstin(e.target.value.toUpperCase())}
                  placeholder="29AABCU9603R1ZJ"
                  className={`${INPUT_CLASS} tabular-nums`}
                />
              </Field>
              <Field label={t('company.cinLabel')} htmlFor="kyb-cin">
                <input
                  id="kyb-cin"
                  value={cin}
                  onChange={(e) => setCin(e.target.value.toUpperCase())}
                  placeholder="U15100KA2021PTC148201"
                  className={`${INPUT_CLASS} tabular-nums`}
                />
              </Field>
              <Field label={t('company.panLabel')} htmlFor="kyb-pan">
                <input
                  id="kyb-pan"
                  value={pan}
                  onChange={(e) => setPan(e.target.value.toUpperCase())}
                  placeholder="AABCS1429B"
                  className={`${INPUT_CLASS} tabular-nums`}
                />
              </Field>
              <Field label={t('company.businessEmailLabel')} htmlFor="kyb-email">
                <input
                  id="kyb-email"
                  type="email"
                  value={businessEmail}
                  onChange={(e) => setBusinessEmail(e.target.value)}
                  placeholder="founder@gmail.com"
                  className={INPUT_CLASS}
                />
              </Field>
              <Field label={t('company.signatoryPhoneLabel')} htmlFor="kyb-phone">
                <input
                  id="kyb-phone"
                  value={signatoryPhone}
                  onChange={(e) => setSignatoryPhone(e.target.value)}
                  placeholder="+919876543210"
                  className={`${INPUT_CLASS} tabular-nums`}
                />
              </Field>
              <Field label={t('company.addressLabel')} htmlFor="kyb-address">
                <input
                  id="kyb-address"
                  value={registeredAddress}
                  onChange={(e) => setRegisteredAddress(e.target.value)}
                  placeholder="Plot 14, Dharwad, Karnataka"
                  className={INPUT_CLASS}
                />
              </Field>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <label className="rounded-xl border border-dashed border-[#1B5E20] bg-[#FAF6EC] p-3.5 text-sm cursor-pointer space-y-1">
                <div className="flex items-center gap-2 font-bold text-[#1B5E20]">
                  <Upload className="w-4 h-4 shrink-0" />
                  <span>{t('company.uploadCertLabel')}</span>
                </div>
                <div className="text-xs text-[#526050]">
                  {docImageData
                    ? `${docImageData.fileName}`
                    : t('company.uploadCertHint')}
                </div>
                <input
                  type="file"
                  accept="image/*"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const compressed = await compressImageUnder300KB(file);
                    setDocImageData({
                      base64: compressed.base64,
                      mimeType: compressed.mimeType,
                      fileName: file.name,
                    });
                  }}
                  className="text-xs block w-full pt-1"
                />
              </label>

              <Field label={t('company.docExtractLabel')} htmlFor="kyb-doc-text">
                <textarea
                  id="kyb-doc-text"
                  rows={2}
                  value={docExtractText}
                  onChange={(e) => setDocExtractText(e.target.value)}
                  placeholder={t('company.docExtractPlaceholder')}
                  className={INPUT_CLASS}
                />
              </Field>
            </div>

            {kybErrors.length > 0 && (
              <Card variant="danger" padding="sm" className="text-xs text-[#C62828] space-y-1">
                {kybErrors.map((err, i) => (
                  <div key={i}>{err}</div>
                ))}
              </Card>
            )}

            <Button
              data-voice-target="company-submit-kyb-btn"
              disabled={checkingBusy}
              onClick={async () => {
                setKybErrors([]);
                setCheckingBusy(true);
                try {
                  const res = await submitCompanyVerification({
                    id: myCompany?.id,
                    legalName: legalName || 'New Agro Enterprise',
                    entityType,
                    gstin,
                    cinOrLlpin: cin,
                    pan,
                    businessEmail,
                    signatoryPhone,
                    registeredAddress,
                    documentTextExtract: docExtractText || undefined,
                    documentBase64: docImageData?.base64,
                    documentMimeType: docImageData?.mimeType,
                    documents: docImageData
                      ? [
                          {
                            label: 'GST / Registration Certificate',
                            fileName: docImageData.fileName,
                            uploadedAt: new Date().toISOString(),
                          },
                        ]
                      : undefined,
                  });
                  if (!res.ok && res.errors) setKybErrors(res.errors);
                } finally {
                  setCheckingBusy(false);
                }
              }}
            >
              <FileCheck2 className="w-4 h-4 shrink-0" />
              <span>
                {checkingBusy ? t('company.runningCheckBtn') : t('company.runCheckSubmitBtn')}
              </span>
            </Button>
          </Card>

          {/* Itemized Automated Checks */}
          {myCompany?.checks && myCompany.checks.length > 0 && (
            <Card className="space-y-3">
              <h2 className="text-lg font-bold">{t('company.itemizedTitle')}</h2>
              <div className="space-y-2">
                {myCompany.checks.map((chk, idx) => (
                  <Card
                    key={`${chk.id}_${idx}`}
                    variant={
                      chk.status === 'fail'
                        ? 'danger'
                        : chk.status === 'warn'
                          ? 'warning'
                          : 'tint'
                    }
                    padding="sm"
                    className="text-xs space-y-1"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-sm text-[#1A2419]">
                        {chk.ruleId.replace(/_/g, ' ')}
                      </span>
                      <Chip
                        tone={
                          chk.status === 'pass'
                            ? 'green'
                            : chk.status === 'warn'
                              ? 'amber'
                              : 'red'
                        }
                      >
                        {chk.status.toUpperCase()}
                      </Chip>
                    </div>
                    <div className="text-[#1A2419]">{chk.reasonText}</div>
                    {chk.fixHintText && chk.status !== 'pass' && (
                      <div className="font-semibold text-[#C62828]">
                        {chk.fixHintText}
                      </div>
                    )}
                  </Card>
                ))}
              </div>
            </Card>
          )}

          {/* C07 Team Members */}
          <Card className="space-y-4">
            <div className="flex items-center gap-2 font-bold text-lg text-[#1A2419]">
              <Users className="w-5 h-5 text-[#1B5E20] shrink-0" />
              <span>{t('company.teamTitle')}</span>
            </div>
            <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,11rem),1fr))] gap-3 items-end">
              <Field label={t('company.memberNameLabel')} htmlFor="team-name">
                <input
                  id="team-name"
                  value={memberName}
                  onChange={(e) => setMemberName(e.target.value)}
                  placeholder={t('company.memberNameLabel')}
                  className={INPUT_CLASS}
                />
              </Field>
              <Field label={t('company.memberRoleLabel')} htmlFor="team-role">
                <input
                  id="team-role"
                  value={memberRole}
                  onChange={(e) => setMemberRole(e.target.value)}
                  className={INPUT_CLASS}
                />
              </Field>
              <Field label={t('company.memberContactLabel')} htmlFor="team-contact">
                <input
                  id="team-contact"
                  value={memberContact}
                  onChange={(e) => setMemberContact(e.target.value)}
                  placeholder="ops@company.in"
                  className={INPUT_CLASS}
                />
              </Field>
              <Button
                size="compact"
                disabled={!memberName.trim() || !memberContact.trim()}
                onClick={() => {
                  inviteTeamMember({
                    companyId: myCompany?.id || 'comp_sahyadri_millet',
                    name: memberName.trim(),
                    role: memberRole.trim() || 'Buyer',
                    contact: memberContact.trim(),
                  });
                  setMemberName('');
                  setMemberContact('');
                }}
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span>{t('company.inviteMemberBtn')}</span>
              </Button>
            </div>
            <div className="divide-y divide-[#E2DFD5] text-xs">
              {companyTeamMembers.map((tm) => (
                <div key={tm.id} className="py-2 flex flex-wrap justify-between gap-2">
                  <span>
                    <strong className="text-sm text-[#1A2419]">{tm.name}</strong> · {tm.role} (
                    {tm.contact})
                  </span>
                  <Chip tone={tm.status === 'active' ? 'green' : 'amber'}>{tm.status}</Chip>
                </div>
              ))}
            </div>
          </Card>

          {/* Future Upgrade Path: Independently Verified */}
          <Card variant="tint" className="space-y-2 border-[#E2DFD5]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-bold text-sm text-[#1A2419]">
                <Lock className="w-4 h-4 text-[#526050] shrink-0" />
                <span>{t('guardian.tierIndependentlyVerified')}</span>
              </div>
              <Chip tone="neutral">{t('company.futureVerifierBadge')}</Chip>
            </div>
            <p className="text-xs text-[#526050]">{t('company.teamNote')}</p>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <CheckCircle2 className="w-4 h-4 text-[#1B5E20] shrink-0" />
              <span className="text-xs text-[#1A2419]">{t('company.needExceptionLabel')}</span>
              <Button
                size="compact"
                variant="secondary"
                onClick={() =>
                  setWhyTarget({
                    targetType: 'company',
                    targetId: myCompany?.id || 'comp_demo',
                    targetLabel: myCompany?.legalName || t('company.kybTitle'),
                  })
                }
              >
                {t('guardian.askForReview')}
              </Button>
            </div>
          </Card>

          {/* Contact VanaMitra (Owner Inbox) */}
          <Card className="space-y-4">
            <div className="flex items-center gap-2 font-bold text-lg text-[#1A2419]">
              <Mail className="w-5 h-5 text-[#1E3A5F] shrink-0" />
              <span>{t('company.contactVanaMitraTitle', { defaultValue: 'Contact VanaMitra Team' })}</span>
            </div>
            <p className="text-xs text-[#526050]">
              {t('company.contactVanaMitraDesc', {
                defaultValue:
                  'Send questions, document clarifications, or partnership requests directly to the VanaMitra system owner.',
              })}
            </p>
            <div className="grid grid-cols-1 gap-3">
              <Field
                label={t('company.contactSubjectLabel', { defaultValue: 'Subject' })}
                htmlFor="inbox-subject"
              >
                <input
                  id="inbox-subject"
                  value={inboxSubject}
                  onChange={(e) => setInboxSubject(e.target.value)}
                  placeholder={t('company.contactSubjectPlaceholder', {
                    defaultValue: 'e.g. Bulk procurement partnership in Tumakuru',
                  })}
                  className={INPUT_CLASS}
                />
              </Field>
              <Field
                label={t('company.contactMessageLabel', { defaultValue: 'Message' })}
                htmlFor="inbox-message"
              >
                <textarea
                  id="inbox-message"
                  rows={3}
                  value={inboxMessage}
                  onChange={(e) => setInboxMessage(e.target.value)}
                  placeholder={t('company.contactMessagePlaceholder', {
                    defaultValue: 'Write your question or request here…',
                  })}
                  className={INPUT_CLASS}
                />
              </Field>
              <div>
                <Button
                  size="compact"
                  disabled={inboxBusy || !inboxSubject.trim() || !inboxMessage.trim()}
                  onClick={async () => {
                    setInboxBusy(true);
                    try {
                      if (user?.isDemo) {
                        setMyInboxThreads((prev) => [
                          {
                            id: `demo_msg_${Date.now()}`,
                            subject: inboxSubject.trim(),
                            message: inboxMessage.trim(),
                            status: 'demo_saved',
                            createdAt: new Date().toISOString(),
                          },
                          ...prev,
                        ]);
                        showToast(t('company.contactSentToast', { defaultValue: 'Message saved in Demo sandbox.' }));
                      } else {
                        const res = await apiClient.sendOwnerInboxMessage({
                          senderName: user?.name || myCompany?.legalName,
                          companyId: myCompany?.id,
                          companyName: myCompany?.legalName,
                          contactEmail: myCompany?.businessEmail,
                          subject: inboxSubject.trim(),
                          message: inboxMessage.trim(),
                          preferredLanguage: language,
                        });
                        if (res?.ok && res.item) {
                          setMyInboxThreads((prev) => [res.item, ...prev]);
                        }
                        showToast(t('company.contactSentToast', { defaultValue: 'Sent to VanaMitra owner inbox.' }));
                      }
                      setInboxSubject('');
                      setInboxMessage('');
                    } finally {
                      setInboxBusy(false);
                    }
                  }}
                >
                  <Mail className="w-4 h-4 shrink-0" />
                  <span>
                    {inboxBusy
                      ? t('common.updating')
                      : t('company.contactSendBtn', { defaultValue: 'Send Message' })}
                  </span>
                </Button>
              </div>
            </div>
            {myInboxThreads.length > 0 && (
              <div className="space-y-2 border-t border-[#E2DFD5] pt-3">
                {myInboxThreads.map((th) => (
                  <Card key={th.id} variant="tint" padding="sm" className="text-xs space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2 font-bold text-[#1A2419]">
                      <span>{th.subject}</span>
                      <Chip tone={th.status === 'replied' ? 'green' : 'amber'}>{th.status}</Chip>
                    </div>
                    <div className="text-[#526050]">{th.message}</div>
                    {th.replyText && (
                      <div className="rounded-lg bg-white p-2 border border-[#E2DFD5] text-[#1B5E20]">
                        <strong>{t('company.ownerReplyPrefix', { defaultValue: 'VanaMitra reply:' })}</strong>{' '}
                        {th.replyText}
                      </div>
                    )}
                  </Card>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {whyTarget && (
        <TransparencyAppealSheet
          open={Boolean(whyTarget)}
          onClose={() => setWhyTarget(null)}
          targetType={whyTarget.targetType}
          targetId={whyTarget.targetId}
          targetLabel={whyTarget.targetLabel}
        />
      )}
    </div>
  );
};

