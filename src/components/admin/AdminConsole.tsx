import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertOctagon,
  BookOpen,
  ClipboardCheck,
  Database,
  Mail,
  RefreshCw,
  Scale,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { apiClient } from '../../services/apiClient';
import { auth } from '../../services/firebaseClient';
import manifestData from '../../../data/manifest.json';
import { useApp } from '../../context/AppContext';
import { REGISTRY_DISCLAIMER_TEXT } from '../../domain/guardianEngine';
import { ProfilePrivacyPanel } from '../common/ProfilePrivacyPanel';
import { TransparencyAppealSheet } from '../common/TransparencyAppealSheet';
import { Button, Card, Chip, Field, INPUT_CLASS, Stat } from '../ui';

export const AdminConsole: React.FC = () => {
  const { t } = useTranslation();
  const {
    companies,
    crops,
    parcels,
    produceListings,
    deals,
    auditLogs,
    guardianDecisions,
    jobRuns,
    dataSources: contextDataSources,
    ownerInbox,
    systemTelemetry,
    suspendedTargets,
    emergencySuspendRestore,
    refreshGovernanceSummary,
  } = useApp();

  const [tab, setTab] = useState<
    | 'decisions'
    | 'tiers'
    | 'moderation'
    | 'jobs'
    | 'telemetry'
    | 'emergency'
    | 'profile'
  >('decisions');

  const [decisionFilter, setDecisionFilter] = useState<string>('all');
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
    label: string;
  } | null>(null);

  const [emgAction, setEmgAction] = useState<'suspend' | 'restore'>('suspend');
  const [aiKillSwitch, setAiKillSwitch] = useState(false);
  const [killSwitchBusy, setKillSwitchBusy] = useState(false);

  const activeVoiceTransport =
    typeof sessionStorage !== 'undefined'
      ? sessionStorage.getItem('vanamitra_voice_transport') || 'live'
      : 'live';

  const toggleAiKillSwitch = async () => {
    setKillSwitchBusy(true);
    try {
      const token = auth?.currentUser ? await auth.currentUser.getIdToken() : '';
      const res = await fetch('/api/governance/ai-kill-switch', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ disabled: !aiKillSwitch }),
      });
      if (res.ok) {
        const data = (await res.json()) as { aiDisabled?: boolean };
        setAiKillSwitch(Boolean(data.aiDisabled));
      }
    } catch {
      // ignore network error in demo
    } finally {
      setKillSwitchBusy(false);
    }
  };
  const [emgTargetType, setEmgTargetType] = useState<'user' | 'parcel' | 'produce_listing'>('parcel');
  const [emgTargetId, setEmgTargetId] = useState('parcel_sira_03');
  const [emgReason, setEmgReason] = useState('');
  const [emgTypedConfirm, setEmgTypedConfirm] = useState('');
  const [emgResult, setEmgResult] = useState<string | null>(null);

  const [serverSources, setServerSources] = useState<
    Array<{ id: string; name: string; status?: string; mode?: string; purpose?: string; note?: string }>
  >([]);
  const [serverModeAudit, setServerModeAudit] = useState<
    Array<{ id: string; actorUid: string; action: string; mode: string; createdAt: string }>
  >([]);

  useEffect(() => {
    refreshGovernanceSummary();
    apiClient
      .fetchDataSources()
      .then((res) => {
        if (Array.isArray(res?.sources)) setServerSources(res.sources);
      })
      .catch(() => {});
    apiClient
      .fetchModeAuditLogs()
      .then((res) => {
        if (Array.isArray(res?.logs)) setServerModeAudit(res.logs);
      })
      .catch(() => {});
  }, [refreshGovernanceSummary]);

  const effectiveSources =
    serverSources.length > 0
      ? serverSources
      : (contextDataSources as Array<{
          id: string;
          name: string;
          status?: string;
          mode?: string;
          purpose?: string;
          note?: string;
        }>);

  const filteredDecisions = guardianDecisions.filter(
    (d) => decisionFilter === 'all' || d.targetType === decisionFilter
  );

  const expectedConfirmPhrase = `${emgAction.toUpperCase()} ${emgTargetId.trim()}`;

  const registeredCount = companies.filter((c) => c.trustTier === 'registered').length;
  const systemCheckedCount = companies.filter((c) => c.trustTier === 'system_checked').length;
  const autoCheckedCrops = crops.filter(
    (c) => (c.trustTier || c.verificationStatus) === 'auto_checked'
  ).length;
  const needsReviewCrops = crops.length - autoCheckedCrops;
  const disputedDeals = deals.filter((d) => d.status === 'disputed' || d.frozen);
  const flaggedParcels = parcels.filter((p) => p.moderationStatus && p.moderationStatus !== 'visible');
  const flaggedListings = produceListings.filter(
    (l) => l.moderationStatus && l.moderationStatus !== 'visible'
  );
  const openInboxCount = ownerInbox.filter((m) => m.status === 'unread').length;

  return (
    <div className="space-y-5 min-w-0">
      <Card className="space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Chip tone="green">{t('admin.systemConsoleBadge')}</Chip>
              <Chip tone="green">{t('common.automated') || 'Automated Guardian'}</Chip>
            </div>
            <h1 className="text-2xl font-bold text-[#1A2419]">
              {t('guardian.systemConsoleTitle')}
            </h1>
            <p className="text-xs text-[#526050]">{t('admin.consoleOverviewDesc')}</p>
          </div>
          <div className="flex flex-col items-end gap-2">
            <Button size="compact" variant="secondary" onClick={refreshGovernanceSummary}>
              <RefreshCw className="w-3.5 h-3.5 shrink-0" />
              <span>{t('admin.refreshTelemetryBtn')}</span>
            </Button>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              <Stat label={t('admin.statDecisions')} value={guardianDecisions.length} />
              <Stat label={t('admin.statSystemChecked')} value={systemCheckedCount} />
              <Stat label={t('admin.statAutoCrops')} value={autoCheckedCrops} />
              <Stat label={t('admin.statReviewQueue')} value={openInboxCount + disputedDeals.length} />
            </div>
          </div>
        </div>
      </Card>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            ['decisions', `${t('admin.tabDecisions')} (${guardianDecisions.length})`],
            ['tiers', t('admin.tabTiers')],
            ['moderation', `${t('admin.tabModeration')} (${flaggedParcels.length + flaggedListings.length + disputedDeals.length})`],
            ['jobs', `${t('admin.tabJobs')} (${jobRuns.length})`],
            ['telemetry', `AI & Inbox (${openInboxCount})`],
            ['emergency', t('admin.tabEmergency')],
            ['profile', t('admin.tabProfile')],
          ] as const
        ).map(([k, label]) => (
          <Chip key={k} interactive active={tab === k} onClick={() => setTab(k)}>
            {label}
          </Chip>
        ))}
      </div>

      {/* 1. Overview & Append-only Decisions */}
      {tab === 'decisions' && (
        <div className="space-y-4">
          <Card className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-bold text-lg text-[#1A2419]">
                <ClipboardCheck className="w-5 h-5 text-[#1B5E20] shrink-0" />
                <span>{t('admin.decisionsLogTitle')}</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {['all', 'company', 'crop_knowledge', 'produce_listing', 'message', 'deal', 'expert_ticket'].map(
                  (f) => (
                    <Chip
                      key={f}
                      interactive
                      active={decisionFilter === f}
                      onClick={() => setDecisionFilter(f)}
                    >
                      {t(`admin.filter_${f}`)}
                    </Chip>
                  )
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
              <Card variant="tint" padding="sm">
                <div className="text-[#526050]">{t('admin.companiesRegisteredLabel')}</div>
                <div className="text-lg font-bold text-[#1A2419]">{registeredCount}</div>
              </Card>
              <Card variant="tint" padding="sm">
                <div className="text-[#526050]">{t('admin.companiesSystemCheckedLabel')}</div>
                <div className="text-lg font-bold text-[#1B5E20]">{systemCheckedCount}</div>
              </Card>
              <Card variant="tint" padding="sm">
                <div className="text-[#526050]">{t('admin.companiesIndepLabel')}</div>
                <div className="text-lg font-bold text-[#526050]">{t('admin.zeroNotAvailable')}</div>
              </Card>
              <Card variant="tint" padding="sm">
                <div className="text-[#526050]">{t('admin.cropsAutoReviewLabel')}</div>
                <div className="text-lg font-bold text-[#1A2419]">
                  {autoCheckedCrops} / {needsReviewCrops}
                </div>
              </Card>
            </div>

            <div className="space-y-2.5 max-h-[32rem] overflow-y-auto pr-1">
              {filteredDecisions.map((d) => (
                <Card key={d.id} variant="tint" padding="sm" className="space-y-1 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Chip
                        tone={
                          d.decision === 'system_checked' ||
                          d.decision === 'auto_checked' ||
                          d.decision === 'allowed' ||
                          d.decision === 'restored'
                            ? 'green'
                            : d.decision === 'auto_hidden' ||
                                d.decision === 'suspended' ||
                                d.decision === 'dispute_frozen' ||
                                d.decision === 'downgraded'
                              ? 'red'
                              : 'amber'
                        }
                      >
                        {d.decision}
                      </Chip>
                      <span className="font-bold text-[#1A2419]">
                        {d.targetType}:{d.targetId}
                      </span>
                    </div>
                    <span className="font-mono-num text-[#526050]">
                      {new Date(d.timestamp).toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div className="text-[#1A2419]">{d.reason}</div>
                  <div className="flex flex-wrap gap-x-4 gap-y-0.5 text-[11px] text-[#526050]">
                    <span>{t('admin.rulePrefix')}: <code>{d.ruleId}</code></span>
                    <span>{t('admin.modelPrefix')}: <code>{d.modelId}</code></span>
                    <span>{t('admin.actorPrefix')}: <code>{d.actorId}</code></span>
                  </div>
                  {d.inputSummary && (
                    <div className="rounded bg-white px-2 py-1 text-[11px] text-[#526050]">
                      {d.inputSummary}
                    </div>
                  )}
                </Card>
              ))}
            </div>
          </Card>

          <Card className="space-y-2 text-xs text-[#526050]">
            <div className="font-bold text-sm text-[#1A2419]">{t('admin.auditTitle')}</div>
            <div className="divide-y divide-[#E2DFD5]">
              {auditLogs.map((log) => (
                <div key={log.id} className="py-2">
                  <strong>{log.action}</strong> · {log.targetId} · {log.note} ·{' '}
                  <span>{new Date(log.createdAt).toLocaleString('en-IN')}</span>
                </div>
              ))}
              {serverModeAudit.map((log) => (
                <div key={log.id} className="py-2">
                  <strong>{log.action}</strong> · {log.actorUid} · {log.mode} ·{' '}
                  <span>{new Date(log.createdAt).toLocaleString('en-IN')}</span>
                </div>
              ))}
              {auditLogs.length === 0 && serverModeAudit.length === 0 && (
                <p className="py-2">{t('guardian.noDecisionsYet')}</p>
              )}
            </div>
          </Card>
        </div>
      )}

      {/* 2. Trust Tiers */}
      {tab === 'tiers' && (
        <div className="space-y-4">
          <Card className="space-y-3">
            <div className="flex items-center gap-2 font-bold text-lg">
              <ShieldCheck className="w-5 h-5 text-[#1B5E20] shrink-0" />
              <span>{t('admin.companyTiersTitle')}</span>
            </div>
            <Card variant="warning" padding="sm" className="text-xs text-[#1A2419]">
              {t('guardian.registryDisclaimer', { defaultValue: REGISTRY_DISCLAIMER_TEXT })}
            </Card>
            <div className="space-y-3">
              {companies.map((c) => (
                <Card key={c.id} variant="tint" padding="sm" className="space-y-2 text-xs">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="font-bold text-sm text-[#1A2419]">{c.legalName}</div>
                      <div className="text-[#526050]">
                        {c.entityType} · GSTIN: <span className="font-mono-num">{c.gstin || '—'}</span> ·{' '}
                        {c.businessEmail || '—'}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Chip tone={c.trustTier === 'system_checked' ? 'green' : 'amber'}>
                        {c.trustTier === 'system_checked'
                          ? t('guardian.tierSystemChecked')
                          : t('guardian.tierRegistered')}
                      </Chip>
                      <Button
                        size="compact"
                        variant="ghost"
                        onClick={() =>
                          setWhyTarget({
                            targetType: 'company',
                            targetId: c.id,
                            label: c.legalName,
                          })
                        }
                      >
                        {t('guardian.whyDecidedShort')}
                      </Button>
                    </div>
                  </div>
                  {Array.isArray(c.checks) && c.checks.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {c.checks.map((chk) => (
                        <div
                          key={chk.id}
                          className="rounded-lg border border-[#E2DFD5] bg-white px-2.5 py-1.5 flex items-start justify-between gap-2"
                        >
                          <span className="text-[#1A2419]">{chk.reasonText}</span>
                          <Chip
                            tone={
                              chk.status === 'pass' ? 'green' : chk.status === 'fail' ? 'red' : 'amber'
                            }
                          >
                            {chk.status}
                          </Chip>
                        </div>
                      ))}
                    </div>
                  )}
                </Card>
              ))}
            </div>
          </Card>

          <Card className="space-y-3">
            <div className="flex items-center gap-2 font-bold text-lg">
              <BookOpen className="w-5 h-5 text-[#1B5E20] shrink-0" />
              <span>{t('admin.cropTiersTitle', { count: crops.length })}</span>
            </div>
            <div className="divide-y divide-[#E2DFD5] text-xs">
              {crops.map((crop) => {
                const tier = crop.trustTier || crop.verificationStatus;
                return (
                  <div key={crop.id} className="py-2 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <strong className="text-sm text-[#1A2419]">{crop.nameEn}</strong> ·{' '}
                      <span className="text-[#526050]">{crop.source}</span>
                      {crop.lastCheckedAt && (
                        <span className="text-[#526050]"> · {crop.lastCheckedAt}</span>
                      )}
                    </div>
                    <Chip tone={tier === 'auto_checked' ? 'green' : 'amber'}>
                      {tier === 'auto_checked'
                        ? t('guardian.cropAutoChecked')
                        : t('guardian.cropNeedsReview')}
                    </Chip>
                  </div>
                );
              })}
            </div>
          </Card>
        </div>
      )}

      {/* 3. Flagged Content & Disputed Deals */}
      {tab === 'moderation' && (
        <div className="space-y-4">
          <Card className="space-y-2.5">
            <div className="flex items-center gap-2 font-bold text-lg">
              <Scale className="w-5 h-5 text-[#1B5E20] shrink-0" />
              <span>{t('admin.flaggedTitle')}</span>
            </div>
            <div className="space-y-2 text-xs">
              {flaggedParcels.map((p) => (
                <Card key={p.id} variant="danger" padding="sm" className="flex flex-wrap justify-between gap-2">
                  <span>
                    <strong>{p.name}</strong> ({p.id}) · {t('admin.reportsCount', { count: p.reportCount || 0 })}
                  </span>
                  <Chip tone="red">{p.moderationStatus}</Chip>
                </Card>
              ))}
              {flaggedListings.map((l) => (
                <Card key={l.id} variant="danger" padding="sm" className="flex flex-wrap justify-between gap-2">
                  <span>
                    <strong>{l.crop}</strong> ({l.id}) · {t('admin.reportsCount', { count: l.reportCount || 0 })}
                  </span>
                  <Chip tone="red">{l.moderationStatus}</Chip>
                </Card>
              ))}
              {disputedDeals.map((d) => (
                <Card key={d.id} variant="danger" padding="sm" className="flex flex-wrap justify-between gap-2">
                  <span>
                    <strong>{d.id}</strong> · {d.arrangementType} · {d.frozen ? t('guardian.disputeFrozenTitle') : d.status}
                  </span>
                  <Chip tone="red">{d.status}</Chip>
                </Card>
              ))}
              {flaggedParcels.length === 0 && flaggedListings.length === 0 && disputedDeals.length === 0 && (
                <p className="text-xs text-[#526050]">{t('admin.noFlaggedItems')}</p>
              )}
            </div>
          </Card>
        </div>
      )}

      {/* 4. Scheduled Jobs & Data Source Health */}
      {tab === 'jobs' && (
        <div className="space-y-4">
          <Card className="space-y-3">
            <div className="flex items-center gap-2 font-bold text-lg">
              <Activity className="w-5 h-5 text-[#1B5E20] shrink-0" />
              <span>{t('admin.jobsTitle')}</span>
            </div>
            <p className="text-xs text-[#526050]">{t('admin.jobsDesc')}</p>
            <div className="space-y-2">
              {jobRuns.map((jr) => (
                <Card key={jr.id} variant="tint" padding="sm" className="space-y-1 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-sm text-[#1A2419]">{jr.jobName}</span>
                    <Chip tone={jr.status === 'completed' ? 'green' : 'amber'}>
                      {jr.status} · {jr.triggeredBy}
                    </Chip>
                  </div>
                  <div className="text-[#1A2419]">{jr.summary}</div>
                  <div className="text-[11px] text-[#526050]">
                    {jr.itemsProcessed} · <code>{jr.modelId}</code> ·{' '}
                    {new Date(jr.completedAt).toLocaleString('en-IN')}
                  </div>
                </Card>
              ))}
            </div>
          </Card>

          <Card className="space-y-3">
            <div className="flex items-center gap-2 font-bold text-lg">
              <Database className="w-5 h-5 text-[#1B5E20] shrink-0" />
              <span>{t('admin.connectorsTitle')}</span>
            </div>
            <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,15rem),1fr))] gap-3">
              {effectiveSources.map((ds) => {
                const stateLabel = ds.status || ds.mode || 'ok';
                const ok = stateLabel === 'ok' || stateLabel === 'live';
                return (
                  <Card key={ds.id} variant="tint" padding="sm" className="text-sm space-y-1">
                    <div className="flex flex-wrap justify-between gap-2 font-bold">
                      <span>{ds.name}</span>
                      <Chip tone={ok ? 'green' : 'amber'}>{stateLabel}</Chip>
                    </div>
                    <div className="text-xs text-[#526050]">{ds.purpose || ds.note}</div>
                  </Card>
                );
              })}
            </div>
          </Card>
        </div>
      )}

      {/* 5. AI Discovery, Voice Usage & Owner Inbox */}
      {tab === 'telemetry' && (
        <div className="space-y-4">
          <Card className="space-y-3 text-xs">
            <div className="flex items-center gap-2 font-bold text-base text-[#1A2419]">
              <Database className="w-4 h-4 text-[#1B5E20] shrink-0" />
              <span>AI Models & Voice Quota Telemetry</span>
            </div>
            {systemTelemetry.aiModels ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <Card variant="tint" padding="sm">
                  <div className="text-[#526050]">Gemini Discovery</div>
                  <div className="font-bold text-[#1A2419]">
                    {systemTelemetry.aiModels.configured ? 'Configured' : 'Fallback'}
                    {systemTelemetry.aiModels.lastCheckedAt
                      ? ` · ${new Date(systemTelemetry.aiModels.lastCheckedAt).toLocaleTimeString('en-IN')}`
                      : ''}
                  </div>
                </Card>
                <Card variant="tint" padding="sm">
                  <div className="text-[#526050]">Active Models</div>
                  <div className="font-mono-num text-[#1A2419]">
                    text: {systemTelemetry.aiModels.textModel || '—'} | tts: {systemTelemetry.aiModels.ttsModel || '—'} | live: {systemTelemetry.aiModels.liveModel || '—'}
                  </div>
                </Card>
              </div>
            ) : (
              <p className="text-[#526050]">Refresh telemetry when signed in as System Owner.</p>
            )}
            {systemTelemetry.sharedStore && (
              <div className="text-[#526050]">
                Store Backend: <code>{systemTelemetry.sharedStore.mode}</code> (
                {systemTelemetry.sharedStore.persistent ? 'persistent' : 'memory'}) | Voice Today:{' '}
                {systemTelemetry.voiceUsage?.totalMinutesToday ?? 0} /{' '}
                {systemTelemetry.voiceUsage?.dailyCapMinutes ?? 0} mins | Active Voice Transport:{' '}
                <code>{activeVoiceTransport}</code>
              </div>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E2DFD5]">
              <span className="text-[#526050]">
                AI Kill-Switch: <strong>{aiKillSwitch ? 'DISABLED (Kill-switch ON)' : 'ENABLED (Normal)'}</strong>
              </span>
              <Button
                size="compact"
                variant={aiKillSwitch ? 'primary' : 'danger'}
                disabled={killSwitchBusy}
                onClick={() => void toggleAiKillSwitch()}
              >
                {aiKillSwitch ? 'Re-enable Gemini AI' : 'Trip AI Kill-Switch'}
              </Button>
            </div>
          </Card>

          <Card className="space-y-3 text-xs">
            <div className="flex items-center gap-2 font-bold text-base text-[#1A2419]">
              <Activity className="w-4 h-4 text-[#1B5E20] shrink-0" />
              <span>Data-Source Fallback Levels & Dataset Manifest</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {contextDataSources.map((ds) => (
                <Card key={ds.id} variant="tint" padding="sm" className="flex items-center justify-between gap-2">
                  <div>
                    <div className="font-bold text-[#1A2419]">{ds.name}</div>
                    <div className="text-[11px] text-[#526050]">{ds.purpose}</div>
                  </div>
                  <Chip tone={ds.status === 'ok' ? 'green' : ds.status === 'demo_fallback' ? 'amber' : 'red'}>
                    {ds.status}
                  </Chip>
                </Card>
              ))}
            </div>
            <div className="border-t border-[#E2DFD5] pt-2 space-y-1">
              <div className="font-bold text-[#1A2419]">
                Kaggle Manifest ({Array.isArray((manifestData as { datasets?: unknown[] }).datasets) ? (manifestData as { datasets: unknown[] }).datasets.length : 0} datasets) · Local ML: <code>NOT_TRAINED</code>
              </div>
              {(Array.isArray((manifestData as { datasets?: Array<{ id: string; license?: string; status?: string }> }).datasets)
                ? (manifestData as { datasets: Array<{ id: string; license?: string; status?: string }> }).datasets
                : []
              ).map((d) => (
                <div key={d.id} className="text-[11px] text-[#526050]">
                  <code>{d.id}</code> — {d.license || '—'} · <strong>{d.status}</strong>
                </div>
              ))}
            </div>
          </Card>

          <Card className="space-y-3 text-xs">
            <div className="flex items-center gap-2 font-bold text-base text-[#1A2419]">
              <Mail className="w-4 h-4 text-[#1B5E20] shrink-0" />
              <span>Owner Inbox ({ownerInbox.length})</span>
            </div>
            {ownerInbox.length === 0 ? (
              <p className="text-[#526050]">No messages yet.</p>
            ) : (
              <div className="space-y-2">
                {ownerInbox.map((msg) => (
                  <Card key={msg.id} variant="tint" padding="sm" className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <strong>
                        {msg.senderName}
                        {msg.companyName ? ` (${msg.companyName})` : ''}
                      </strong>
                      <Chip tone={msg.status === 'replied' ? 'green' : 'amber'}>{msg.status}</Chip>
                    </div>
                    <p>{msg.subject || msg.message}</p>
                  </Card>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {/* 6. Owner Emergency Override */}
      {tab === 'emergency' && (
        <Card className="space-y-4">
          <div className="flex items-center gap-2 font-bold text-lg text-[#C62828]">
            <AlertOctagon className="w-5 h-5 shrink-0" />
            <span>{t('admin.emergencyTitle')}</span>
          </div>
          <p className="text-xs text-[#526050]">{t('admin.emergencyDesc')}</p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Field label={t('admin.emgActionLabel')} htmlFor="emg-action">
              <select
                id="emg-action"
                value={emgAction}
                onChange={(e) => setEmgAction(e.target.value as 'suspend' | 'restore')}
                className={INPUT_CLASS}
              >
                <option value="suspend">{t('admin.emgSuspendOption')}</option>
                <option value="restore">{t('admin.emgRestoreOption')}</option>
              </select>
            </Field>
            <Field label={t('admin.emgTargetTypeLabel')} htmlFor="emg-type">
              <select
                id="emg-type"
                value={emgTargetType}
                onChange={(e) =>
                  setEmgTargetType(e.target.value as 'user' | 'parcel' | 'produce_listing')
                }
                className={INPUT_CLASS}
              >
                <option value="parcel">{t('admin.emgTargetParcel')}</option>
                <option value="produce_listing">{t('admin.emgTargetListing')}</option>
                <option value="user">{t('admin.emgTargetUser')}</option>
              </select>
            </Field>
            <Field label={t('admin.emgTargetIdLabel')} htmlFor="emg-id">
              <input
                id="emg-id"
                value={emgTargetId}
                onChange={(e) => setEmgTargetId(e.target.value)}
                className={INPUT_CLASS}
              />
            </Field>
          </div>

          <Field label={t('admin.emgReasonLabel')} htmlFor="emg-reason">
            <input
              id="emg-reason"
              value={emgReason}
              onChange={(e) => setEmgReason(e.target.value)}
              placeholder={t('admin.emgReasonPlaceholder')}
              className={INPUT_CLASS}
            />
          </Field>

          <Field
            label={t('admin.emgConfirmLabel', { phrase: expectedConfirmPhrase })}
            htmlFor="emg-confirm"
          >
            <input
              id="emg-confirm"
              value={emgTypedConfirm}
              onChange={(e) => setEmgTypedConfirm(e.target.value)}
              placeholder={expectedConfirmPhrase}
              className={`${INPUT_CLASS} font-mono-num`}
            />
          </Field>

          <div className="flex flex-wrap items-center gap-3">
            <Button
              variant={emgAction === 'suspend' ? 'danger' : 'primary'}
              disabled={
                !emgTargetId.trim() ||
                !emgReason.trim() ||
                emgTypedConfirm.trim() !== expectedConfirmPhrase
              }
              onClick={async () => {
                const res = await emergencySuspendRestore(
                  emgAction,
                  emgTargetType,
                  emgTargetId.trim(),
                  emgReason.trim(),
                  emgTypedConfirm.trim()
                );
                setEmgResult(
                  res.ok
                    ? t('admin.emgExecutedResult', { action: emgAction, target: emgTargetId })
                    : res.error || t('common.no')
                );
                if (res.ok) setEmgTypedConfirm('');
              }}
            >
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>
                {emgAction === 'suspend' ? t('admin.emgExecuteSuspend') : t('admin.emgExecuteRestore')}
              </span>
            </Button>
            {emgResult && <span className="text-xs font-semibold text-[#1A2419]">{emgResult}</span>}
          </div>

          {Object.entries(suspendedTargets).some(([, v]) => v) && (
            <Card variant="danger" padding="sm" className="text-xs space-y-1">
              <div className="font-bold">{t('admin.emgSuspendedSessionTitle')}</div>
              {Object.entries(suspendedTargets)
                .filter(([, v]) => v)
                .map(([k]) => (
                  <div key={k} className="font-mono-num">{k}</div>
                ))}
            </Card>
          )}
        </Card>
      )}

      {tab === 'profile' && <ProfilePrivacyPanel />}

      {whyTarget && (
        <TransparencyAppealSheet
          open={true}
          onClose={() => setWhyTarget(null)}
          targetType={whyTarget.targetType}
          targetId={whyTarget.targetId}
          targetLabel={whyTarget.label}
        />
      )}
    </div>
  );
};
