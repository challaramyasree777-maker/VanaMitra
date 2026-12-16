import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useTranslation } from 'react-i18next';
import { AppMode, LanguageCode } from '../domain/types';
import { SUPPORTED_LANGUAGES } from '../i18n';
import { useApp } from '../context/AppContext';
import { apiClient, LocalizedApiError } from '../services/apiClient';
import { ACTION_CATALOGUE, getActionById } from './actions';
import { detectUtteranceLanguage } from './languageDetect';
import {
  assessVoiceFieldSafety,
  evaluateConfirmGate,
  evaluateStaticAvailability,
  getLikelyHelpTasks,
  matchesSpokenConfirmation,
  searchActions,
} from './search';
import {
  ActionExecutionResult,
  ActionScopeMode,
  AssistantActionLogEntry,
  CopilotContextSnapshot,
  CopilotOptionChip,
  PendingConfirmationState,
  SpotlightTargetState,
  VoiceActionRuntime,
  VoiceCopilotState,
  VoiceFieldSpec,
  VoiceRuntimeMode,
} from './types';

const LS_VOICE_LOG_KEY = 'vanamitra_voice_log_v1';
const LS_VOICE_SAVE_TX_KEY = 'vanamitra_voice_save_tx_v1';
const LS_MIC_CONSENT_KEY = 'vanamitra_voice_mic_consent_v1';

const AGRONOMY_KEYWORDS =
  /\b(crop|soil|urea|dap|npk|fertiliser|fertilizer|pest|disease|leaf|blight|rust|rain|weather|irrigat|water|sow|harvest|yield|msp|scheme|pm.?kisan|ragi|paddy|maize|tur|groundnut|tomato|onion|sugarcane|cotton)\b/i;

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function downsampleFloat32To16kPcmBase64(input: Float32Array, inputSampleRate: number): string {
  const targetRate = 16000;
  let samples: Float32Array;
  if (inputSampleRate === targetRate || !inputSampleRate) {
    samples = input;
  } else {
    const ratio = inputSampleRate / targetRate;
    const outLength = Math.max(1, Math.floor(input.length / ratio));
    samples = new Float32Array(outLength);
    let offsetResult = 0;
    let offsetBuffer = 0;
    while (offsetResult < outLength) {
      const nextOffsetBuffer = Math.min(input.length, Math.round((offsetResult + 1) * ratio));
      let accum = 0;
      let count = 0;
      for (let i = offsetBuffer; i < nextOffsetBuffer; i += 1) {
        accum += input[i];
        count += 1;
      }
      samples[offsetResult] = count > 0 ? accum / count : 0;
      offsetResult += 1;
      offsetBuffer = nextOffsetBuffer;
    }
  }
  const pcm16 = new Int16Array(samples.length);
  for (let i = 0; i < samples.length; i += 1) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    pcm16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  return arrayBufferToBase64(pcm16.buffer);
}

export interface BlockedNoticeState {
  kind: 'otp' | 'agreement' | 'payment';
  title: string;
  description: string;
  selector?: string;
}

interface VoiceContextValue {
  drawerOpen: boolean;
  setDrawerOpen: (open: boolean) => void;
  copilotState: VoiceCopilotState;
  runtimeMode: VoiceRuntimeMode;
  setRuntimeMode: (mode: VoiceRuntimeMode) => void;
  micConsentGranted: boolean;
  grantMicConsentAndStart: () => Promise<void>;
  micConsentPromptOpen: boolean;
  dismissMicConsentPrompt: () => void;
  requestStartVoice: () => void;
  stopLiveSession: () => void;
  pttListening: boolean;
  startPushToTalk: () => void;
  stopPushToTalk: () => void;
  heardText: string;
  setHeardText: (text: string) => void;
  lowConfidenceText: string | null;
  clearLowConfidence: () => void;
  assistantReply: string;
  optionChips: CopilotOptionChip[];
  optionsPrompt: string;
  pendingConfirmation: PendingConfirmationState | null;
  confirmPendingAction: () => Promise<void>;
  cancelPendingAction: () => void;
  blockedNotice: BlockedNoticeState | null;
  dismissBlockedNotice: () => void;
  spotlight: SpotlightTargetState | null;
  dismissSpotlight: () => void;
  errorBanner: string | null;
  clearErrorBanner: () => void;
  submitTypedCommand: (text: string) => Promise<void>;
  runOptionChip: (chip: CopilotOptionChip) => Promise<void>;
  triggerHelpTasks: () => void;
  assistantLogs: AssistantActionLogEntry[];
  clearAssistantLogs: () => void;
  saveTranscriptExcerpts: boolean;
  setSaveTranscriptExcerpts: (v: boolean) => void;
  registerActionRuntime: (actionId: string, runtime: VoiceActionRuntime) => () => void;
  registerVoiceField: (spec: VoiceFieldSpec) => () => void;
  getContextSnapshot: () => CopilotContextSnapshot;
  executeActionById: (
    actionId: string,
    params?: Record<string, unknown>,
    options?: {
      mode?: 'do' | 'show';
      userTapConfirmed?: boolean;
      userTranscript?: string;
    }
  ) => Promise<ActionExecutionResult>;
}

const VoiceContext = createContext<VoiceContextValue | null>(null);

export const VoiceProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { t } = useTranslation();
  const app = useApp();

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [copilotState, setCopilotState] = useState<VoiceCopilotState>('idle');
  const [runtimeMode, setRuntimeMode] = useState<VoiceRuntimeMode>(() =>
    typeof navigator !== 'undefined' && !navigator.onLine ? 'offline_grid' : 'live'
  );
  useEffect(() => {
    try {
      sessionStorage.setItem('vanamitra_voice_transport', runtimeMode);
    } catch {
      // ignore storage errors
    }
  }, [runtimeMode]);
  const [micConsentGranted, setMicConsentGranted] = useState<boolean>(
    () => typeof localStorage !== 'undefined' && localStorage.getItem(LS_MIC_CONSENT_KEY) === '1'
  );
  const [micConsentPromptOpen, setMicConsentPromptOpen] = useState(false);

  const [heardText, setHeardText] = useState('');
  const [lowConfidenceText, setLowConfidenceText] = useState<string | null>(null);
  const [assistantReply, setAssistantReply] = useState('');
  const [optionsPrompt, setOptionsPrompt] = useState('');
  const [optionChips, setOptionChips] = useState<CopilotOptionChip[]>([]);
  const [pendingConfirmation, setPendingConfirmation] = useState<PendingConfirmationState | null>(null);
  const [blockedNotice, setBlockedNotice] = useState<BlockedNoticeState | null>(null);
  const [spotlight, setSpotlight] = useState<SpotlightTargetState | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [pttListening, setPttListening] = useState(false);

  const [saveTranscriptExcerpts, setSaveTranscriptExcerptsState] = useState<boolean>(() => {
    try {
      return localStorage.getItem(LS_VOICE_SAVE_TX_KEY) === '1';
    } catch {
      return false;
    }
  });

  const [assistantLogs, setAssistantLogs] = useState<AssistantActionLogEntry[]>(() => {
    try {
      const raw = localStorage.getItem(LS_VOICE_LOG_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as AssistantActionLogEntry[]) : [];
    } catch {
      return [];
    }
  });

  // Refs for runtime callbacks & audio pipelines (prevent stale closures)
  const actionRuntimesRef = useRef<Map<string, VoiceActionRuntime>>(new Map());
  const voiceFieldsRef = useRef<Map<string, VoiceFieldSpec>>(new Map());
  const pendingRouteActionRef = useRef<{
    actionId: string;
    params: Record<string, unknown>;
    mode: 'do' | 'show';
    expiresAt: number;
  } | null>(null);

  const liveSessionRef = useRef<WebSocket | null>(null);
  const captureCtxRef = useRef<AudioContext | null>(null);
  const playbackCtxRef = useRef<AudioContext | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const gainNodeRef = useRef<GainNode | null>(null);
  const replyAudioRef = useRef<HTMLAudioElement | null>(null);
  const liveOutBufRef = useRef<string>('');
  const liveInBufRef = useRef<string>('');
  const nextPlayTimeRef = useRef<number>(0);
  const activeAudioSourcesRef = useRef<AudioBufferSourceNode[]>([]);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const pttChunksRef = useRef<Blob[]>([]);
  const turnHistoryRef = useRef<Array<{ role: 'user' | 'model'; text: string }>>([]);
  const lastTranscriptRef = useRef<string>('');
  const pendingConfRef = useRef<PendingConfirmationState | null>(null);

  useEffect(() => {
    pendingConfRef.current = pendingConfirmation;
  }, [pendingConfirmation]);

  useEffect(() => {
    if (!app.isOnline) {
      setRuntimeMode('offline_grid');
    } else if (runtimeMode === 'offline_grid') {
      setRuntimeMode('live');
    }
  }, [app.isOnline, runtimeMode]);

  const setSaveTranscriptExcerpts = useCallback((v: boolean) => {
    setSaveTranscriptExcerptsState(v);
    try {
      localStorage.setItem(LS_VOICE_SAVE_TX_KEY, v ? '1' : '0');
    } catch {
      // Ignore storage failure
    }
  }, []);

  const appendLog = useCallback(
    (entry: Omit<AssistantActionLogEntry, 'id' | 'timestamp'>) => {
      const item: AssistantActionLogEntry = {
        ...entry,
        id: `vlog_${Date.now()}_${typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function' ? crypto.randomUUID().slice(0, 6) : Date.now().toString(36)}`,
        timestamp: new Date().toISOString(),
        transcriptExcerpt:
          saveTranscriptExcerpts && lastTranscriptRef.current
            ? lastTranscriptRef.current.slice(0, 120)
            : undefined,
      };
      setAssistantLogs((prev) => {
        const next = [item, ...prev].slice(0, 50);
        try {
          localStorage.setItem(LS_VOICE_LOG_KEY, JSON.stringify(next));
        } catch {
          // Ignore quota issues
        }
        return next;
      });
    },
    [saveTranscriptExcerpts]
  );

  const clearAssistantLogs = useCallback(() => {
    setAssistantLogs([]);
    try {
      localStorage.removeItem(LS_VOICE_LOG_KEY);
    } catch {
      // Ignore
    }
  }, []);

  const currentScopeMode: ActionScopeMode = useMemo(() => {
    if (!app.user) return 'onboarding';
    if (app.parsedRoute.mode === 'admin') return 'admin';
    return app.activeMode;
  }, [app.activeMode, app.parsedRoute.mode, app.user]);

  const getContextSnapshot = useCallback((): CopilotContextSnapshot => {
    const activeParcel =
      app.parcels.find((p) => p.id === app.selectedParcelId) ||
      app.farmerOperatedParcels[0] ||
      app.landownerOwnedParcels[0];

    const availableActionsHere = ACTION_CATALOGUE.filter((a) =>
      a.modes.includes(currentScopeMode)
    ).map((a) => {
      const staticAvail = evaluateStaticAvailability(a, {
        mode: currentScopeMode,
        ownedModes: app.user?.modes || [],
        hasParcels: app.farmerHasParcels,
        companyVerified: app.companyVerification.verified,
        isAdmin: Boolean(app.user?.isAdmin),
        online: app.isOnline,
      });
      const runtime = actionRuntimesRef.current.get(a.id);
      const runtimeAvail = runtime?.availability?.();
      const avail = runtimeAvail && !runtimeAvail.available ? runtimeAvail : staticAvail;
      return {
        id: a.id,
        label: t(a.labelKey, { defaultValue: a.defaultLabel }),
        available: avail.available,
        reason: avail.reasonKey ? t(avail.reasonKey) : avail.reason,
        risk: a.risk,
      };
    });

    const registeredFieldsHere = Array.from(voiceFieldsRef.current.values()).map((f) => {
      const safety = assessVoiceFieldSafety(f.fieldId, f.kind);
      return {
        fieldId: f.fieldId,
        label: f.labelKey ? t(f.labelKey, { defaultValue: f.label }) : f.label,
        kind: f.kind,
        readBackRequired: safety.requiresReadBack || Boolean(f.readBackRequired),
        blocked: !safety.allowed || Boolean(f.blocked),
      };
    });

    return {
      isAuthenticated: Boolean(app.user),
      isDemo: Boolean(app.user?.isDemo),
      mode: currentScopeMode,
      route: app.currentPath,
      screen: app.activeScreenLabel,
      language: app.language,
      dialect: app.dialect,
      ownedModes: app.user?.modes || [],
      hasParcels: app.farmerHasParcels,
      activeParcelId: activeParcel?.id,
      activeParcelName: activeParcel?.name,
      companyVerified: app.companyVerification.verified,
      isAdmin: Boolean(app.user?.isAdmin),
      online: app.isOnline,
      activeTransport: runtimeMode,
      dataProvenance: {
        mandi: app.mandiPrices.length > 0
          ? {
              count: app.mandiPrices.length,
              latestSource: app.mandiPrices[0].source,
              latestDate: app.mandiPrices[0].arrivalDate,
              badge:
                app.mandiPrices[0].freshnessStatus ||
                (app.mandiPrices[0].isDemo ? 'SAMPLE' : 'LIVE'),
            }
          : undefined,
        ndvi: (() => {
          const obs = activeParcel ? app.satelliteObs[activeParcel.id] : undefined;
          return obs
            ? {
                parcelId: activeParcel!.id,
                source: obs.source || 'Copernicus Sentinel-2',
                asOfDate: obs.observedAt || '',
                badge: obs.freshnessStatus || (obs.isDemo ? 'SAMPLE' : 'LIVE'),
              }
            : undefined;
        })(),
      },
      availableActionsHere,
      registeredFieldsHere,
    };
  }, [
    app.activeScreenLabel,
    app.companyVerification.verified,
    app.currentPath,
    app.dialect,
    app.farmerHasParcels,
    app.farmerOperatedParcels,
    app.isOnline,
    app.landownerOwnedParcels,
    app.language,
    app.parcels,
    app.selectedParcelId,
    app.user,
    currentScopeMode,
    t,
  ]);

  const buildReadBackText = useCallback(
    (actionId: string, params: Record<string, unknown>, label: string): string => {
      if (actionId === 'owner.send_message' && typeof params.messageText === 'string') {
        return `${t('voice.readbackMessageLabel')} "${params.messageText}"`;
      }
      const pairs = Object.entries(params)
        .filter(([, v]) => v !== undefined && v !== null && String(v).trim() !== '')
        .map(([k, v]) => `${k}: ${String(v)}`);
      return pairs.length > 0 ? `${label} (${pairs.join(', ')})` : label;
    },
    [t]
  );

  const showSpotlightForAction = useCallback(
    (actionId: string, label: string, instruction: string) => {
      const spec = getActionById(actionId);
      if (!spec || !spec.highlightSelector) return;
      setSpotlight({
        actionId,
        selector: spec.highlightSelector,
        label,
        instruction,
      });
    },
    []
  );

  const executeActionById = useCallback(
    async (
      actionId: string,
      params: Record<string, unknown> = {},
      options?: {
        mode?: 'do' | 'show';
        userTapConfirmed?: boolean;
        userTranscript?: string;
      }
    ): Promise<ActionExecutionResult> => {
      const spec = getActionById(actionId);
      if (!spec) {
        return {
          ok: false,
          status: 'error',
          message: `Unknown action: ${actionId}`,
        };
      }

      const label = t(spec.labelKey, { defaultValue: spec.defaultLabel });
      const execMode = options?.mode || 'do';
      const paramsSummary = Object.keys(params).length > 0 ? JSON.stringify(params) : '—';

      // Handle Show Me guidance directly
      if (execMode === 'show') {
        if (spec.route && app.currentPath !== spec.route) {
          app.navigate(spec.route);
        }
        setTimeout(() => {
          showSpotlightForAction(actionId, label, spec.description);
        }, 120);
        appendLog({
          actionId,
          label,
          paramsSummary,
          result: 'executed',
          detail: 'Show-me spotlight displayed.',
        });
        return {
          ok: true,
          status: 'executed',
          message: label,
          route: spec.route || app.currentPath,
        };
      }

      // 1. Check voice-blocked and static availability first
      const staticAvail = evaluateStaticAvailability(spec, {
        mode: currentScopeMode,
        ownedModes: app.user?.modes || [],
        hasParcels: app.farmerHasParcels,
        companyVerified: app.companyVerification.verified,
        isAdmin: Boolean(app.user?.isAdmin),
        online: app.isOnline,
      });

      if (!staticAvail.available) {
        if (spec.risk === 'voice_blocked') {
          const blockKind: BlockedNoticeState['kind'] = actionId.includes('otp')
            ? 'otp'
            : actionId.includes('agreement')
              ? 'agreement'
              : 'payment';
          setBlockedNotice({
            kind: blockKind,
            title: t('voice.voiceBlockedTitle'),
            description:
              blockKind === 'otp'
                ? t('voice.voiceBlockedOtpDesc')
                : blockKind === 'agreement'
                  ? t('voice.voiceBlockedAgreementDesc')
                  : t('voice.voiceBlockedPaymentDesc'),
            selector: spec.highlightSelector,
          });
          appendLog({
            actionId,
            label,
            paramsSummary,
            result: 'voice_blocked',
            detail: t('voice.voiceBlockedReason'),
          });
          return {
            ok: false,
            status: 'voice_blocked',
            message: t('voice.voiceBlockedReason'),
          };
        }

        const reason = staticAvail.reasonKey ? t(staticAvail.reasonKey) : staticAvail.reason || '';
        if (staticAvail.fixActionId) {
          const fixSpec = getActionById(staticAvail.fixActionId);
          setOptionsPrompt(t('voice.unavailableTitle'));
          setOptionChips([
            {
              id: `fix_${staticAvail.fixActionId}`,
              label: fixSpec
                ? t(fixSpec.labelKey, { defaultValue: fixSpec.defaultLabel })
                : staticAvail.fixActionId,
              actionId: staticAvail.fixActionId,
              mode: 'do',
            },
          ]);
        }
        appendLog({
          actionId,
          label,
          paramsSummary,
          result: 'unavailable',
          detail: reason,
        });
        return {
          ok: false,
          status: 'unavailable',
          message: reason,
          fixActionId: staticAvail.fixActionId,
        };
      }

      // 2. Check whether action belongs to another workspace mode
      const inMode = spec.modes.includes(currentScopeMode);
      if (!inMode && spec.modes.some((m) => m === 'farmer' || m === 'landowner' || m === 'company')) {
        const targetMode = spec.modes.find(
          (m): m is AppMode => m === 'farmer' || m === 'landowner' || m === 'company'
        );
        if (targetMode) {
          const modeName = t(
            targetMode === 'farmer'
              ? 'modeFarmer'
              : targetMode === 'landowner'
                ? 'modeLandowner'
                : 'modeCompany'
          );
          const msg = t('voice.modeMismatchOffer', { mode: modeName });
          setOptionsPrompt(msg);
          setOptionChips([
            {
              id: `switch_run_${actionId}`,
              label: t('voice.switchAndOpenBtn', { mode: modeName }),
              actionId: 'app.switch_mode',
              params: { mode: targetMode, thenRoute: spec.route },
              mode: 'do',
            },
          ]);
          return {
            ok: false,
            status: 'wrong_mode',
            message: msg,
            missingMode: targetMode,
          };
        }
      }

      // 3. Check mounted runtime availability if mounted
      const mountedRuntime = actionRuntimesRef.current.get(actionId);
      if (mountedRuntime?.availability) {
        const rtAvail = mountedRuntime.availability();
        if (!rtAvail.available) {
          const reason = rtAvail.reasonKey ? t(rtAvail.reasonKey) : rtAvail.reason || t('voice.unavailableTitle');
          appendLog({
            actionId,
            label,
            paramsSummary,
            result: 'unavailable',
            detail: reason,
          });
          return {
            ok: false,
            status: 'unavailable',
            message: reason,
            fixActionId: rtAvail.fixActionId,
          };
        }
      }

      // 4. Client-enforced confirmation gate (Model can NEVER self-confirm!)
      const readBackText = buildReadBackText(actionId, params, label);
      const gate = evaluateConfirmGate({
        action: spec,
        userTapConfirmed: options?.userTapConfirmed,
        userTranscript: options?.userTranscript,
        userTranscriptLang: app.language,
        readBackText,
      });

      if (gate.status === 'needs_confirmation') {
        setPendingConfirmation({
          id: `conf_${Date.now()}`,
          actionId,
          actionLabel: label,
          description: spec.description,
          readBackText,
          params,
          language: app.language,
          kind: 'action',
        });
        appendLog({
          actionId,
          label,
          paramsSummary,
          result: 'needs_confirmation',
          detail: t('voice.confirmTitle'),
        });
        return gate;
      }

      if (gate.status === 'cancelled') {
        setPendingConfirmation(null);
        appendLog({
          actionId,
          label,
          paramsSummary,
          result: 'cancelled',
          detail: gate.message,
        });
        return gate;
      }

      // 5. Execute runtime or navigate and queue replay
      const pathBefore = app.currentPath;
      if (mountedRuntime) {
        try {
          const res = await mountedRuntime.run(params);
          if (spec.supportsShowMe) {
            setTimeout(() => {
              showSpotlightForAction(actionId, label, '');
            }, 150);
          }
          if (res.ok && spec.route && spec.route !== pathBefore) {
            setDrawerOpen(false);
          }
          appendLog({
            actionId,
            label,
            paramsSummary,
            result: options?.userTapConfirmed || options?.userTranscript ? 'confirmed' : 'executed',
            detail: res.message || label,
          });
          return res;
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          appendLog({
            actionId,
            label,
            paramsSummary,
            result: 'error',
            detail: msg,
          });
          return { ok: false, status: 'error', message: msg };
        }
      }

      if (actionId === 'app.call_helpline') {
        app.showToast('Kisan Call Centre: 1800-180-1551');
        appendLog({
          actionId,
          label,
          paramsSummary,
          result: 'executed',
          detail: '1800-180-1551',
        });
        return {
          ok: true,
          status: 'executed',
          message: '1800-180-1551',
        };
      }

      // If route exists and handler not mounted yet, navigate and queue pending action
      if (spec.route) {
        pendingRouteActionRef.current = {
          actionId,
          params,
          mode: execMode,
          expiresAt: Date.now() + 8000,
        };
        app.navigate(spec.route);
        if (spec.route !== pathBefore) {
          setDrawerOpen(false);
        }
        appendLog({
          actionId,
          label,
          paramsSummary,
          result: 'executed',
          detail: label,
        });
        return {
          ok: true,
          status: 'executed',
          message: label,
          route: spec.route,
        };
      }

      return {
        ok: false,
        status: 'unavailable',
        message: t('voice.unavailableTitle'),
      };
    },
    [
      app,
      appendLog,
      buildReadBackText,
      currentScopeMode,
      showSpotlightForAction,
      t,
    ]
  );

  const registerActionRuntime = useCallback(
    (actionId: string, runtime: VoiceActionRuntime) => {
      actionRuntimesRef.current.set(actionId, runtime);
      const pending = pendingRouteActionRef.current;
      if (pending && pending.actionId === actionId && Date.now() < pending.expiresAt) {
        pendingRouteActionRef.current = null;
        setTimeout(() => {
          void runtime.run(pending.params);
        }, 60);
      }
      return () => {
        if (actionRuntimesRef.current.get(actionId) === runtime) {
          actionRuntimesRef.current.delete(actionId);
        }
      };
    },
    []
  );

  const registerVoiceField = useCallback((spec: VoiceFieldSpec) => {
    voiceFieldsRef.current.set(spec.fieldId, spec);
    return () => {
      if (voiceFieldsRef.current.get(spec.fieldId) === spec) {
        voiceFieldsRef.current.delete(spec.fieldId);
      }
    };
  }, []);

  const confirmPendingAction = useCallback(async () => {
    const conf = pendingConfRef.current;
    if (!conf) return;
    setPendingConfirmation(null);

    if (conf.kind === 'document_field' && conf.fieldId && conf.fieldValue !== undefined) {
      const field = voiceFieldsRef.current.get(conf.fieldId);
      if (field) {
        field.setValue(conf.fieldValue);
        appendLog({
          actionId: `field.${conf.fieldId}`,
          label: field.label,
          paramsSummary: conf.fieldValue,
          result: 'confirmed',
          detail: `${field.label}: ${conf.fieldValue}`,
        });
        setAssistantReply(`${field.label}: ${conf.fieldValue}`);
      }
      return;
    }

    const res = await executeActionById(conf.actionId, conf.params, {
      userTapConfirmed: true,
    });
    if (res.message) setAssistantReply(res.message);
  }, [appendLog, executeActionById]);

  const cancelPendingAction = useCallback(() => {
    const conf = pendingConfRef.current;
    if (!conf) return;
    setPendingConfirmation(null);
    appendLog({
      actionId: conf.actionId,
      label: conf.actionLabel,
      paramsSummary: JSON.stringify(conf.params),
      result: 'cancelled',
      detail: t('common.cancel'),
    });
    setAssistantReply(t('common.cancel'));
  }, [appendLog, t]);

  const explainCurrentScreenText = useCallback((): string => {
    const ctx = getContextSnapshot();
    const topNames = ctx.availableActionsHere
      .filter((a) => a.available)
      .slice(0, 3)
      .map((a) => a.label)
      .join(', ');
    return `${ctx.screen}${ctx.activeParcelName ? ` (${ctx.activeParcelName})` : ''}: ${topNames}`;
  }, [getContextSnapshot]);

  // Execute a single tool invocation coming from either Gemini Live or /api/voice/turn
  const runToolCall = useCallback(
    async (
      name: string,
      args: Record<string, unknown>,
      userTranscript?: string
    ): Promise<Record<string, unknown>> => {
      if (name === 'get_context') {
        return getContextSnapshot() as unknown as Record<string, unknown>;
      }

      if (name === 'search_actions') {
        const query = String(args.query || '');
        const matches = searchActions({
          query,
          mode: currentScopeMode,
          ownedModes: app.user?.modes || [],
          hasParcels: app.farmerHasParcels,
          companyVerified: app.companyVerification.verified,
          isAdmin: Boolean(app.user?.isAdmin),
          online: app.isOnline,
          limit: 5,
        });
        return {
          matches: matches.map((m) => ({
            actionId: m.action.id,
            label: t(m.action.labelKey, { defaultValue: m.action.defaultLabel }),
            score: m.score,
            available: m.availability.available,
            reason: m.availability.reasonKey ? t(m.availability.reasonKey) : m.availability.reason,
            fixActionId: m.availability.fixActionId,
            belongsToOtherMode: m.belongsToOtherMode,
            suggestedMode: m.suggestedMode,
            risk: m.action.risk,
            route: m.action.route,
          })),
        };
      }

      if (name === 'perform_action') {
        const actionId = String(args.actionId || '');
        const params =
          args.params && typeof args.params === 'object'
            ? (args.params as Record<string, unknown>)
            : {};
        const modeArg = args.mode === 'show' ? 'show' : 'do';
        const res = await executeActionById(actionId, params, {
          mode: modeArg,
          userTranscript,
        });
        return res as unknown as Record<string, unknown>;
      }

      if (name === 'fill_field') {
        const fieldId = String(args.fieldId || '');
        const value = String(args.value || '');
        const field = voiceFieldsRef.current.get(fieldId);
        if (!field) {
          return {
            ok: false,
            message: `Field ${fieldId} is not mounted on this screen.`,
          };
        }
        const safety = assessVoiceFieldSafety(fieldId, field.kind);
        if (!safety.allowed) {
          setBlockedNotice({
            kind: 'otp',
            title: t('voice.voiceBlockedTitle'),
            description: t('voice.voiceBlockedOtpDesc'),
            selector: field.focusSelector,
          });
          appendLog({
            actionId: `field.${fieldId}`,
            label: field.label,
            paramsSummary: '[REDACTED]',
            result: 'voice_blocked',
            detail: t('errors.VOICE_OTP_BLOCKED'),
          });
          return { ok: false, blocked: true, reason: t('errors.VOICE_OTP_BLOCKED') };
        }
        if (field.validate) {
          const check = field.validate(value);
          if (!check.valid) {
            return { ok: false, reason: check.reason || 'Validation failed.' };
          }
        }
        if (safety.requiresReadBack || field.readBackRequired) {
          setPendingConfirmation({
            id: `field_conf_${Date.now()}`,
            actionId: `field.${fieldId}`,
            actionLabel: field.label,
            description: t('voice.readbackDocumentLabel'),
            readBackText: `${field.label}: ${value}`,
            params: { fieldId, value },
            language: app.language,
            kind: 'document_field',
            fieldId,
            fieldValue: value,
          });
          return {
            ok: false,
            status: 'needs_confirmation',
            readBackText: value,
            message: `${t('voice.readbackDocumentLabel')} ${value}`,
          };
        }
        field.setValue(value);
        appendLog({
          actionId: `field.${fieldId}`,
          label: field.label,
          paramsSummary: value,
          result: 'executed',
          detail: `${field.label}: ${value}`,
        });
        return { ok: true, fieldId, value };
      }

      if (name === 'show_options') {
        const prompt = typeof args.prompt === 'string' ? args.prompt : '';
        const rawOpts = Array.isArray(args.options) ? args.options : [];
        const chips: CopilotOptionChip[] = rawOpts.slice(0, 4).map((o, idx) => {
          const obj = (o && typeof o === 'object' ? o : {}) as Record<string, unknown>;
          return {
            id: `opt_${Date.now()}_${idx}`,
            label: String(obj.label || ''),
            actionId: typeof obj.actionId === 'string' ? obj.actionId : undefined,
            utterance: typeof obj.utterance === 'string' ? obj.utterance : undefined,
            mode: obj.mode === 'show' ? 'show' : 'do',
          };
        });
        setOptionsPrompt(prompt);
        setOptionChips(chips);
        return { ok: true, shown: chips.length };
      }

      if (name === 'switch_mode') {
        const target = String(args.mode || '') as AppMode;
        if (target !== 'farmer' && target !== 'landowner' && target !== 'company') {
          return { ok: false, message: t('errors.INVALID_MODE') };
        }
        if (!app.user?.modes.includes(target)) {
          const added = await executeActionById('app.add_mode', { mode: target }, { userTranscript });
          return added as unknown as Record<string, unknown>;
        }
        const ok = await app.switchMode(target);
        appendLog({
          actionId: 'app.switch_mode',
          label: t('actions.switchMode'),
          paramsSummary: target,
          result: ok ? 'executed' : 'error',
          detail: target,
        });
        return { ok, mode: target };
      }

      if (name === 'set_ui_language') {
        const lang = String(args.lang || 'en') as LanguageCode;
        const valid = SUPPORTED_LANGUAGES.some((l) => l.code === lang);
        if (!valid) return { ok: false, message: 'Unsupported language' };
        app.setLanguage(lang);
        appendLog({
          actionId: 'app.set_language',
          label: t('actions.setLanguage'),
          paramsSummary: lang,
          result: 'executed',
          detail: lang,
        });
        return { ok: true, language: lang };
      }

      if (name === 'explain_screen') {
        const summary = explainCurrentScreenText();
        return { summary };
      }

      if (name === 'escalate_help') {
        const topic = String(args.topic || 'Kisan Helpline Assistance');
        const details = String(args.details || 'Requested human advisor via Voice Copilot.');
        if (app.user) {
          await app.createExpertTicket(topic, details, app.selectedParcelId);
        }
        setAssistantReply(`1800-180-1551 · ${topic}`);
        return { ok: true, helpline: '1800-180-1551' };
      }

      return { ok: false, message: `Unknown tool: ${name}` };
    },
    [
      app,
      appendLog,
      currentScopeMode,
      executeActionById,
      explainCurrentScreenText,
      getContextSnapshot,
      t,
    ]
  );

  const stopAudioPipelines = useCallback(() => {
    for (const src of activeAudioSourcesRef.current) {
      try {
        src.stop();
      } catch {
        // Ignore
      }
    }
    activeAudioSourcesRef.current = [];
    nextPlayTimeRef.current = 0;

    if (gainNodeRef.current) {
      try {
        gainNodeRef.current.disconnect();
      } catch {
        // Ignore
      }
      gainNodeRef.current = null;
    }
    if (processorRef.current) {
      try {
        processorRef.current.disconnect();
      } catch {
        // Ignore
      }
      processorRef.current = null;
    }
    if (mediaStreamRef.current) {
      for (const tr of mediaStreamRef.current.getTracks()) {
        tr.stop();
      }
      mediaStreamRef.current = null;
    }
    if (captureCtxRef.current) {
      captureCtxRef.current.close().catch(() => {});
      captureCtxRef.current = null;
    }
    if (playbackCtxRef.current) {
      playbackCtxRef.current.close().catch(() => {});
      playbackCtxRef.current = null;
    }
  }, []);

  const stopLiveSession = useCallback(() => {
    if (liveSessionRef.current) {
      try {
        liveSessionRef.current.close();
      } catch {
        // Ignore
      }
      liveSessionRef.current = null;
    }
    liveOutBufRef.current = '';
    liveInBufRef.current = '';
    stopAudioPipelines();
    setCopilotState('idle');
  }, [stopAudioPipelines]);

  useEffect(() => {
    return () => {
      stopLiveSession();
    };
  }, [stopLiveSession]);

  const speakShortReply = useCallback(
    async (text: string) => {
      const cleaned = (text || '').trim();
      if (!cleaned || typeof window === 'undefined') return;
      try {
        if (replyAudioRef.current) {
          replyAudioRef.current.pause();
          replyAudioRef.current = null;
        }
        if ('speechSynthesis' in window) {
          window.speechSynthesis.cancel();
        }
        const detectReplyLang = (sample: string, fallback: LanguageCode): LanguageCode => {
          if (/[\u0C80-\u0CFF]/.test(sample)) return 'kn';
          if (/[\u0C00-\u0C7F]/.test(sample)) return 'te';
          if (/[\u0B80-\u0BFF]/.test(sample)) return 'ta';
          if (/[\u0D00-\u0D7F]/.test(sample)) return 'ml';
          if (/[\u0980-\u09FF]/.test(sample)) return 'bn';
          if (/[\u0900-\u097F]/.test(sample)) return fallback === 'mr' ? 'mr' : 'hi';
          if (/[A-Za-z]/.test(sample) && !/[^\x00-\x7F]/.test(sample)) return 'en';
          return fallback;
        };
        const detectedCode = detectReplyLang(cleaned, app.language);
        const langInfo = SUPPORTED_LANGUAGES.find((l) => l.code === detectedCode) || SUPPORTED_LANGUAGES[0];
        try {
          const tts = await apiClient.fetchTtsAudio(cleaned, langInfo.englishName);
          if (tts?.audioBase64) {
            const audio = new Audio(`data:${tts.mimeType || 'audio/wav'};base64,${tts.audioBase64}`);
            replyAudioRef.current = audio;
            setCopilotState('speaking');
            audio.onended = () => setCopilotState((prev) => (prev === 'speaking' ? 'idle' : prev));
            audio.onerror = () => setCopilotState((prev) => (prev === 'speaking' ? 'idle' : prev));
            await audio.play();
            return;
          }
        } catch {
          // fall through to Web Speech API
        }
        if ('speechSynthesis' in window) {
          const utter = new SpeechSynthesisUtterance(cleaned);
          utter.lang = langInfo.speechLocale;
          utter.rate = 0.94;
          setCopilotState('speaking');
          utter.onend = () => setCopilotState((prev) => (prev === 'speaking' ? 'idle' : prev));
          utter.onerror = () => setCopilotState((prev) => (prev === 'speaking' ? 'idle' : prev));
          window.speechSynthesis.speak(utter);
        }
      } catch {
        // ignore audio playback failure
      }
    },
    [app.language]
  );

  const schedulePcmAudioChunk = useCallback((base64Data: string) => {
    if (typeof window === 'undefined') return;
    try {
      if (!playbackCtxRef.current || playbackCtxRef.current.state === 'closed') {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        playbackCtxRef.current = new AudioCtx({ sampleRate: 24000 });
      }
      const ctx = playbackCtxRef.current;
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }

      const bytes = base64ToUint8Array(base64Data);
      const int16 = new Int16Array(bytes.buffer, bytes.byteOffset, Math.floor(bytes.byteLength / 2));
      const float32 = new Float32Array(int16.length);
      for (let i = 0; i < int16.length; i += 1) {
        float32[i] = int16[i] / 32768;
      }

      const audioBuffer = ctx.createBuffer(1, float32.length, 24000);
      audioBuffer.copyToChannel(float32, 0);

      const src = ctx.createBufferSource();
      src.buffer = audioBuffer;
      src.connect(ctx.destination);

      const now = ctx.currentTime;
      const startAt = Math.max(now, nextPlayTimeRef.current);
      src.start(startAt);
      nextPlayTimeRef.current = startAt + audioBuffer.duration;
      activeAudioSourcesRef.current.push(src);
      src.onended = () => {
        activeAudioSourcesRef.current = activeAudioSourcesRef.current.filter((s) => s !== src);
      };
    } catch {
      // Ignore playback decoding glitch
    }
  }, []);

  const triggerHelpTasks = useCallback(() => {
    const activeParcel = app.parcels.find((p) => p.id === app.selectedParcelId);
    const hasParcel = app.farmerHasParcels || Boolean(activeParcel);
    const tasks = getLikelyHelpTasks(
      currentScopeMode,
      app.currentPath,
      hasParcel,
      app.companyVerification.verified
    );
    setOptionsPrompt(t('voice.quickHelpTitle'));
    setOptionChips(
      tasks.map((task) => ({
        id: `help_${task.id}`,
        label: t(task.labelKey, { defaultValue: task.defaultLabel }),
        actionId: task.id,
        mode: task.supportsShowMe ? 'show' : 'do',
      }))
    );
    setAssistantReply(t('voice.quickHelpTitle'));
  }, [app.companyVerification.verified, app.currentPath, app.farmerHasParcels, app.parcels, app.selectedParcelId, currentScopeMode, t]);

  // Deterministic client-side NLU fallback (offline OR when API fallback unavailable)
  const runDeterministicFallback = useCallback(
    async (text: string) => {
      const cleaned = text.trim();
      if (!cleaned) return;
      lastTranscriptRef.current = cleaned;

      const langDetection = detectUtteranceLanguage(cleaned, app.language);
      const effectiveLang =
        langDetection.detectedLang && langDetection.confidence !== 'low'
          ? langDetection.detectedLang
          : app.language;

      // 1. Check spoken confirmation if dialog is active
      if (pendingConfRef.current) {
        const verdict = matchesSpokenConfirmation(cleaned, effectiveLang);
        if (verdict === 'yes') {
          await confirmPendingAction();
          return;
        }
        if (verdict === 'no') {
          cancelPendingAction();
          return;
        }
      }

      // 2. Help intent
      if (/\b(help|menu|options|what can i do|guide)\b|ಗೊತ್ತಿಲ್ಲ|ಸಹಾಯ|मदद|क्या करूं|సహాయం/i.test(cleaned)) {
        triggerHelpTasks();
        return;
      }

      // 3. Language switch intent
      const langHits: Array<[RegExp, LanguageCode]> = [
        [/\bkannada\b|ಕನ್ನಡ|कन्नड़/i, 'kn'],
        [/\bhindi\b|हिन्दी|हिंदी/i, 'hi'],
        [/\btelugu\b|తెలుగు|तेलुगु/i, 'te'],
        [/\btamil\b|தமிழ்/i, 'ta'],
        [/\bmarathi\b|मराठी/i, 'mr'],
        [/\bbengali\b|বাংলা/i, 'bn'],
        [/\bmalayalam\b|മലയാളം/i, 'ml'],
        [/\benglish\b|ಇಂಗ್ಲಿಷ್|इंग्लिश/i, 'en'],
      ];
      for (const [rx, code] of langHits) {
        if (rx.test(cleaned)) {
          app.setLanguage(code);
          const langEntry = SUPPORTED_LANGUAGES.find((l) => l.code === code);
          setAssistantReply(langEntry ? `${langEntry.nativeName}` : code);
          appendLog({
            actionId: 'app.set_language',
            label: t('actions.setLanguage'),
            paramsSummary: code,
            result: 'executed',
            detail: code,
          });
          return;
        }
      }

      const wantShowMe = /\b(show me|how do i|how to|where is)\b|ತೋರಿಸಿ|दिखाओ|कैसे|చూపించు/i.test(cleaned);

      // 4. Search action registry
      const matches = searchActions({
        query: cleaned,
        mode: currentScopeMode,
        ownedModes: app.user?.modes || [],
        hasParcels: app.farmerHasParcels,
        companyVerified: app.companyVerification.verified,
        isAdmin: Boolean(app.user?.isAdmin),
        online: app.isOnline,
        limit: 5,
      });

      const top = matches[0];
      if (!top) {
        // Agronomy / price / scheme question -> Ask Mitra
        if (AGRONOMY_KEYWORDS.test(cleaned)) {
          app.openAskMitra(cleaned);
          setAssistantReply(t('voice.askMitraRouted'));
          return;
        }
        // Honest "VanaMitra doesn't have that" + 3 closest real options
        const closest = getLikelyHelpTasks(
          currentScopeMode,
          app.currentPath,
          app.farmerHasParcels,
          app.companyVerification.verified
        ).slice(0, 3);
        setAssistantReply(t('voice.noMatchTitle'));
        setOptionsPrompt(t('voice.didYouMeanTitle'));
        setOptionChips(
          closest.map((c) => ({
            id: `closest_${c.id}`,
            label: t(c.labelKey, { defaultValue: c.defaultLabel }),
            actionId: c.id,
            mode: 'do',
          }))
        );
        return;
      }

      // Check ambiguity between top 2 close matches
      const second = matches[1];
      if (second && Math.abs(top.score - second.score) < 0.04 && top.score < 0.9) {
        setOptionsPrompt(t('voice.didYouMeanTitle'));
        setOptionChips(
          matches.slice(0, 3).map((m) => ({
            id: `clarify_${m.action.id}`,
            label: t(m.action.labelKey, { defaultValue: m.action.defaultLabel }),
            actionId: m.action.id,
            mode: wantShowMe ? 'show' : 'do',
          }))
        );
        return;
      }

      const res = await executeActionById(
        top.action.id,
        {},
        {
          mode: wantShowMe ? 'show' : 'do',
          userTranscript: cleaned,
        }
      );
      setAssistantReply(res.message);
    },
    [
      app,
      appendLog,
      cancelPendingAction,
      confirmPendingAction,
      currentScopeMode,
      executeActionById,
      t,
      triggerHelpTasks,
    ]
  );

  const submitTypedCommand = useCallback(
    async (text: string) => {
      const cleaned = text.trim();
      if (!cleaned) return;
      setErrorBanner(null);
      setLowConfidenceText(null);
      setHeardText(cleaned);
      lastTranscriptRef.current = cleaned;

      const langDetection = detectUtteranceLanguage(cleaned, app.language);
      const effectiveLang =
        langDetection.detectedLang && langDetection.confidence !== 'low'
          ? langDetection.detectedLang
          : app.language;

      // Client-side spoken confirmation check first if waiting on a confirmation
      if (pendingConfRef.current) {
        const verdict = matchesSpokenConfirmation(cleaned, effectiveLang);
        if (verdict === 'yes') {
          await confirmPendingAction();
          return;
        }
        if (verdict === 'no') {
          cancelPendingAction();
          return;
        }
      }

      // Check local exact/high-confidence safety block (OTP / agreement / payment)
      const safetyMatches = searchActions({
        query: cleaned,
        mode: currentScopeMode,
        ownedModes: app.user?.modes || [],
        hasParcels: app.farmerHasParcels,
        companyVerified: app.companyVerification.verified,
        isAdmin: Boolean(app.user?.isAdmin),
        online: app.isOnline,
        limit: 2,
      });
      if (safetyMatches[0]?.action.risk === 'voice_blocked' && safetyMatches[0].score >= 0.72) {
        const res = await executeActionById(safetyMatches[0].action.id, {}, { userTranscript: cleaned });
        setAssistantReply(res.message);
        return;
      }

      if (!app.isOnline || runtimeMode === 'offline_grid' || !app.user) {
        await runDeterministicFallback(cleaned);
        return;
      }

      setCopilotState('thinking');
      try {
        const ctx = getContextSnapshot();
        const turn = await apiClient.sendVoiceTurn({
          text: cleaned,
          language: effectiveLang,
          dialectStyle: app.dialect,
          contextSnapshot: ctx as unknown as Record<string, unknown>,
          history: turnHistoryRef.current.slice(-6),
        });

        turnHistoryRef.current = [
          ...turnHistoryRef.current,
          { role: 'user' as const, text: cleaned },
          ...(turn.replyText ? [{ role: 'model' as const, text: turn.replyText }] : []),
        ].slice(-10);

        let lastActionMessage = '';
        let anyExecuted = false;
        for (const fc of turn.functionCalls || []) {
          const res = await runToolCall(fc.name, fc.args, cleaned);
          if (res && typeof res.message === 'string' && res.message.trim()) {
            lastActionMessage = res.message;
          }
          if (res && (res.ok === true || res.status === 'needs_confirmation' || res.status === 'blocked' || res.status === 'voice_blocked')) {
            anyExecuted = true;
          }
        }

        if (turn.replyText) {
          setAssistantReply(turn.replyText);
        } else if (lastActionMessage) {
          setAssistantReply(lastActionMessage);
        } else if (!anyExecuted) {
          await runDeterministicFallback(cleaned);
        }
      } catch (err) {
        if (err instanceof LocalizedApiError && err.errorCode === 'VOICE_DAILY_CAP_REACHED') {
          setErrorBanner(t('errors.VOICE_DAILY_CAP_REACHED'));
          setRuntimeMode('offline_grid');
        }
        await runDeterministicFallback(cleaned);
      } finally {
        setCopilotState('idle');
      }
    },
    [
      app,
      cancelPendingAction,
      confirmPendingAction,
      currentScopeMode,
      executeActionById,
      getContextSnapshot,
      runDeterministicFallback,
      runToolCall,
      runtimeMode,
      t,
    ]
  );

  // Sync runtime UI language / route / parcel changes into active Live WebSocket session
  useEffect(() => {
    const ws = liveSessionRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      try {
        ws.send(
          JSON.stringify({
            type: 'contextUpdate',
            language: app.language,
            contextSnapshot: getContextSnapshot(),
          })
        );
      } catch {
        // Ignore
      }
    }
  }, [app.currentPath, app.language, app.selectedParcelId, currentScopeMode, getContextSnapshot]);

  const startLiveSessionInternal = useCallback(async () => {
    if (!app.isOnline) {
      setRuntimeMode('offline_grid');
      return;
    }
    if (!app.user) {
      setRuntimeMode('typed');
      return;
    }

    stopLiveSession();
    setErrorBanner(null);
    setCopilotState('connecting');

    try {
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        setErrorBanner(t('errors.VOICE_TOKEN_FAILED'));
        setRuntimeMode('typed');
        setCopilotState('idle');
        return;
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
        },
      });
      mediaStreamRef.current = stream;

      const wsProto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = new URL(`${wsProto}//${window.location.host}/api/voice/live`);
      wsUrl.searchParams.set('language', app.language);
      if (app.dialect) wsUrl.searchParams.set('dialectStyle', app.dialect);
      wsUrl.searchParams.set('mode', currentScopeMode);
      wsUrl.searchParams.set('screen', app.activeScreenLabel);
      if (app.user?.uid) wsUrl.searchParams.set('uid', app.user.uid);

      const ws = new WebSocket(wsUrl.toString());
      liveSessionRef.current = ws;

      // Capture microphone at hardware rate, mute feedback with zero-gain node, downsample to 16kHz PCM
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const captureCtx = new AudioCtx();
      captureCtxRef.current = captureCtx;
      if (captureCtx.state === 'suspended') {
        await captureCtx.resume();
      }
      const source = captureCtx.createMediaStreamSource(stream);
      const processor = captureCtx.createScriptProcessor(4096, 1, 1);
      const zeroGain = captureCtx.createGain();
      zeroGain.gain.value = 0;
      processorRef.current = processor;
      gainNodeRef.current = zeroGain;

      processor.onaudioprocess = (ev) => {
        if (!liveSessionRef.current || liveSessionRef.current.readyState !== WebSocket.OPEN) return;
        const input = ev.inputBuffer.getChannelData(0);
        const pcmBase64 = downsampleFloat32To16kPcmBase64(input, captureCtx.sampleRate);
        liveSessionRef.current.send(JSON.stringify({ type: 'audio', data: pcmBase64 }));
      };

      source.connect(processor);
      processor.connect(zeroGain);
      zeroGain.connect(captureCtx.destination);

      ws.onopen = () => {
        try {
          ws.send(
            JSON.stringify({
              type: 'contextUpdate',
              language: app.language,
              contextSnapshot: getContextSnapshot(),
            })
          );
        } catch {
          // ignore
        }
      };

      ws.onmessage = async (ev) => {
        let msg: {
          type?: string;
          state?: string;
          data?: string;
          text?: string;
          errorCode?: string;
          functionCalls?: Array<{ id?: string; name: string; args: Record<string, unknown> }>;
        };
        try {
          msg = JSON.parse(String(ev.data || '{}'));
        } catch {
          return;
        }

        if (msg.type === 'state') {
          if (msg.state === 'connected') {
            setRuntimeMode('live');
            setCopilotState('listening');
          } else if (msg.state === 'closed') {
            stopAudioPipelines();
            setCopilotState('idle');
          }
          return;
        }

        if (msg.type === 'interrupted') {
          for (const src of activeAudioSourcesRef.current) {
            try {
              src.stop();
            } catch {
              // Ignore
            }
          }
          activeAudioSourcesRef.current = [];
          nextPlayTimeRef.current = 0;
          liveOutBufRef.current = '';
          return;
        }

        if (msg.type === 'inputTranscript' && msg.text) {
          liveInBufRef.current = `${liveInBufRef.current}${msg.text}`;
          const combined = liveInBufRef.current.trim();
          setHeardText(combined);
          lastTranscriptRef.current = combined;
          if (combined.length > 0 && combined.length < 3) {
            setLowConfidenceText(combined);
          } else {
            setLowConfidenceText(null);
          }
          if (pendingConfRef.current) {
            const verdict = matchesSpokenConfirmation(combined, app.language);
            if (verdict === 'yes') {
              await confirmPendingAction();
            } else if (verdict === 'no') {
              cancelPendingAction();
            }
          }
          return;
        }

        if (msg.type === 'outputTranscript' && msg.text) {
          liveOutBufRef.current = `${liveOutBufRef.current}${msg.text}`;
          setAssistantReply(liveOutBufRef.current.trim());
          return;
        }

        if (msg.type === 'audio' && msg.data) {
          setCopilotState('speaking');
          schedulePcmAudioChunk(msg.data);
          return;
        }

        if (msg.type === 'turnComplete') {
          liveOutBufRef.current = '';
          liveInBufRef.current = '';
          setCopilotState('listening');
          return;
        }

        if (msg.type === 'toolCall' && msg.functionCalls && msg.functionCalls.length > 0) {
          const responses = [];
          let lastMsg = '';
          for (const fc of msg.functionCalls) {
            const output = await runToolCall(
              fc.name || '',
              fc.args || {},
              lastTranscriptRef.current
            );
            if (output && typeof output.message === 'string' && output.message.trim()) {
              lastMsg = output.message;
            }
            responses.push({
              id: fc.id,
              name: fc.name,
              response: { output },
            });
          }
          if (lastMsg && !liveOutBufRef.current.trim()) {
            setAssistantReply(lastMsg);
          }
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'toolResponse', functionResponses: responses }));
          }
          return;
        }

        if (msg.type === 'error') {
          if (msg.errorCode === 'VOICE_DAILY_CAP_REACHED') {
            setErrorBanner(t('errors.VOICE_DAILY_CAP_REACHED'));
            setRuntimeMode('offline_grid');
          } else {
            setErrorBanner(t('errors.VOICE_TOKEN_FAILED'));
            setRuntimeMode('push_to_talk');
          }
          stopLiveSession();
        }
      };

      ws.onerror = () => {
        setErrorBanner(t('errors.VOICE_TOKEN_FAILED'));
        setRuntimeMode('push_to_talk');
        stopLiveSession();
      };

      ws.onclose = () => {
        if (liveSessionRef.current === ws) {
          liveSessionRef.current = null;
        }
        stopAudioPipelines();
        setCopilotState('idle');
      };
    } catch (err) {
      stopAudioPipelines();
      const errName = err instanceof DOMException ? err.name : '';
      const isMicPermissionOrMissing =
        errName === 'NotAllowedError' ||
        errName === 'NotFoundError' ||
        errName === 'NotReadableError' ||
        errName === 'SecurityError';
      setErrorBanner(
        isMicPermissionOrMissing ? t('voice.micPermissionDesc') : t('errors.VOICE_TOKEN_FAILED')
      );
      setRuntimeMode(isMicPermissionOrMissing ? 'typed' : 'push_to_talk');
      setCopilotState('idle');
    }
  }, [
    app.activeScreenLabel,
    app.dialect,
    app.isOnline,
    app.language,
    app.user,
    cancelPendingAction,
    confirmPendingAction,
    currentScopeMode,
    getContextSnapshot,
    runToolCall,
    schedulePcmAudioChunk,
    stopAudioPipelines,
    stopLiveSession,
    t,
  ]);

  const grantMicConsentAndStart = useCallback(async () => {
    setMicConsentGranted(true);
    setMicConsentPromptOpen(false);
    try {
      localStorage.setItem(LS_MIC_CONSENT_KEY, '1');
    } catch {
      // Ignore
    }
    await startLiveSessionInternal();
  }, [startLiveSessionInternal]);

  const requestStartVoice = useCallback(() => {
    setDrawerOpen(true);
    if (!app.isOnline) {
      setRuntimeMode('offline_grid');
      return;
    }
    if (!micConsentGranted) {
      setMicConsentPromptOpen(true);
      return;
    }
    void startLiveSessionInternal();
  }, [app.isOnline, micConsentGranted, startLiveSessionInternal]);

  const startBrowserSpeechRecognition = useCallback((): boolean => {
    if (typeof window === 'undefined') return false;
    const SpeechRecCtor =
      (window as unknown as { SpeechRecognition?: new () => unknown; webkitSpeechRecognition?: new () => unknown })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => unknown }).webkitSpeechRecognition;
    if (!SpeechRecCtor) return false;
    try {
      const rec = new SpeechRecCtor() as {
        lang: string;
        interimResults: boolean;
        maxAlternatives: number;
        onresult: ((ev: { results?: ArrayLike<ArrayLike<{ transcript?: string }>> }) => void) | null;
        onerror: (() => void) | null;
        onend: (() => void) | null;
        start: () => void;
      };
      const langEntry = SUPPORTED_LANGUAGES.find((l) => l.code === app.language);
      rec.lang = langEntry?.speechLocale || 'en-IN';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      setPttListening(true);
      setCopilotState('listening');
      rec.onresult = (ev) => {
        const transcript = ev.results?.[0]?.[0]?.transcript?.trim() || '';
        setPttListening(false);
        setCopilotState('idle');
        if (transcript) {
          setHeardText(transcript);
          void runDeterministicFallback(transcript);
        }
      };
      rec.onerror = () => {
        setPttListening(false);
        setCopilotState('idle');
        setRuntimeMode('offline_grid');
      };
      rec.onend = () => {
        setPttListening(false);
        setCopilotState('idle');
      };
      rec.start();
      return true;
    } catch {
      return false;
    }
  }, [app.language, runDeterministicFallback]);

  const startPushToTalk = useCallback(() => {
    if (!app.isOnline || !app.user) {
      if (!startBrowserSpeechRecognition()) {
        setRuntimeMode('offline_grid');
      }
      return;
    }
    setErrorBanner(null);
    navigator.mediaDevices
      .getUserMedia({ audio: true })
      .then((stream) => {
        mediaStreamRef.current = stream;
        pttChunksRef.current = [];
        const recorder = new MediaRecorder(stream);
        mediaRecorderRef.current = recorder;
        recorder.ondataavailable = (ev) => {
          if (ev.data.size > 0) pttChunksRef.current.push(ev.data);
        };
        recorder.onstop = async () => {
          setPttListening(false);
          for (const tr of stream.getTracks()) tr.stop();
          const blob = new Blob(pttChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
          if (blob.size < 400) return;
          const buf = await blob.arrayBuffer();
          const audioBase64 = arrayBufferToBase64(buf);
          setCopilotState('thinking');
          try {
            const ctx = getContextSnapshot();
            const turn = await apiClient.sendVoiceTurn({
              audioBase64,
              mimeType: blob.type || 'audio/webm',
              language: app.language,
              dialectStyle: app.dialect,
              contextSnapshot: ctx as unknown as Record<string, unknown>,
              history: turnHistoryRef.current.slice(-6),
            });
            const heard = (turn.transcript || '').trim();
            if (heard) {
              setHeardText(heard);
              lastTranscriptRef.current = heard;
            }

            let lastActionMsg = '';
            let anyRan = false;
            for (const fc of turn.functionCalls || []) {
              const res = await runToolCall(fc.name, fc.args, heard || lastTranscriptRef.current);
              if (res && typeof res.message === 'string' && res.message.trim()) {
                lastActionMsg = res.message;
              }
              if (res && (res.ok === true || res.status === 'needs_confirmation' || res.status === 'blocked' || res.status === 'voice_blocked')) {
                anyRan = true;
              }
            }

            const finalReply = turn.replyText?.trim() || lastActionMsg;
            if (finalReply) {
              setAssistantReply(finalReply);
              void speakShortReply(finalReply);
            } else if (!anyRan && heard) {
              await runDeterministicFallback(heard);
            } else {
              setErrorBanner(t('errors.VOICE_TURN_FAILED'));
            }
          } catch {
            if (!startBrowserSpeechRecognition()) {
              setErrorBanner(t('errors.VOICE_TURN_FAILED'));
              setRuntimeMode('offline_grid');
            }
          } finally {
            setCopilotState('idle');
          }
        };
        setPttListening(true);
        setCopilotState('listening');
        recorder.start();
      })
      .catch(() => {
        setErrorBanner(t('errors.VOICE_TURN_FAILED'));
        setRuntimeMode('typed');
      });
  }, [
    app.dialect,
    app.isOnline,
    app.language,
    app.user,
    getContextSnapshot,
    runDeterministicFallback,
    runToolCall,
    speakShortReply,
    t,
  ]);

  const stopPushToTalk = useCallback(() => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    setPttListening(false);
  }, []);

  const runOptionChip = useCallback(
    async (chip: CopilotOptionChip) => {
      if (chip.actionId === 'app.switch_mode' && chip.params?.mode) {
        const target = chip.params.mode as AppMode;
        const thenRoute = typeof chip.params.thenRoute === 'string' ? chip.params.thenRoute : undefined;
        await app.switchMode(target, thenRoute);
        setOptionChips([]);
        setOptionsPrompt('');
        return;
      }
      if (chip.actionId) {
        const res = await executeActionById(chip.actionId, chip.params || {}, {
          mode: chip.mode || 'do',
        });
        setAssistantReply(res.message);
        return;
      }
      if (chip.utterance) {
        await submitTypedCommand(chip.utterance);
      }
    },
    [app, executeActionById, submitTypedCommand]
  );

  const value: VoiceContextValue = {
    drawerOpen,
    setDrawerOpen,
    copilotState,
    runtimeMode,
    setRuntimeMode,
    micConsentGranted,
    grantMicConsentAndStart,
    micConsentPromptOpen,
    dismissMicConsentPrompt: () => setMicConsentPromptOpen(false),
    requestStartVoice,
    stopLiveSession,
    pttListening,
    startPushToTalk,
    stopPushToTalk,
    heardText,
    setHeardText,
    lowConfidenceText,
    clearLowConfidence: () => setLowConfidenceText(null),
    assistantReply,
    optionChips,
    optionsPrompt,
    pendingConfirmation,
    confirmPendingAction,
    cancelPendingAction,
    blockedNotice,
    dismissBlockedNotice: () => setBlockedNotice(null),
    spotlight,
    dismissSpotlight: () => setSpotlight(null),
    errorBanner,
    clearErrorBanner: () => setErrorBanner(null),
    submitTypedCommand,
    runOptionChip,
    triggerHelpTasks,
    assistantLogs,
    clearAssistantLogs,
    saveTranscriptExcerpts,
    setSaveTranscriptExcerpts,
    registerActionRuntime,
    registerVoiceField,
    getContextSnapshot,
    executeActionById,
  };

  return <VoiceContext.Provider value={value}>{children}</VoiceContext.Provider>;
};

export function useVoiceCopilot(): VoiceContextValue {
  const ctx = useContext(VoiceContext);
  if (!ctx) {
    throw new Error('useVoiceCopilot must be used inside VoiceProvider');
  }
  return ctx;
}

export function useRegisterAction(
  actionId: string,
  runtime: VoiceActionRuntime,
  enabled = true
) {
  const { registerActionRuntime } = useVoiceCopilot();
  const runtimeRef = useRef(runtime);
  runtimeRef.current = runtime;

  useEffect(() => {
    if (!enabled) return;
    return registerActionRuntime(actionId, {
      availability: () =>
        runtimeRef.current.availability
          ? runtimeRef.current.availability()
          : { available: true },
      run: (params) => runtimeRef.current.run(params),
    });
  }, [actionId, enabled, registerActionRuntime]);
}

export function useRegisterVoiceField(spec: VoiceFieldSpec, enabled = true) {
  const { registerVoiceField } = useVoiceCopilot();
  const specRef = useRef(spec);
  specRef.current = spec;

  useEffect(() => {
    if (!enabled) return;
    return registerVoiceField({
      ...specRef.current,
      validate: (v) =>
        specRef.current.validate ? specRef.current.validate(v) : { valid: true },
      setValue: (v) => specRef.current.setValue(v),
    });
  }, [enabled, registerVoiceField, spec.fieldId]);
}
