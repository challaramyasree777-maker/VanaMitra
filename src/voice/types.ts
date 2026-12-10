import { AppMode, LanguageCode } from '../domain/types';

export type ActionRisk = 'safe' | 'confirm' | 'voice_blocked';

export type ActionScopeMode = AppMode | 'onboarding' | 'admin';

export type ActionCategory =
  | 'navigation'
  | 'farm'
  | 'land'
  | 'market'
  | 'company'
  | 'account'
  | 'help'
  | 'admin';

export interface VoiceActionAvailability {
  available: boolean;
  reason?: string;
  reasonKey?: string;
  fixActionId?: string;
  fixLabelKey?: string;
}

export interface ActionExecutionResult {
  ok: boolean;
  status:
    | 'executed'
    | 'needs_confirmation'
    | 'voice_blocked'
    | 'unavailable'
    | 'wrong_mode'
    | 'cancelled'
    | 'error';
  message: string;
  route?: string;
  readBackText?: string;
  fixActionId?: string;
  missingMode?: AppMode;
  data?: Record<string, unknown>;
}

export interface VoiceActionSpec {
  id: string;
  labelKey: string;
  defaultLabel: string;
  description: string;
  category: ActionCategory;
  modes: ActionScopeMode[];
  route: string;
  paramsSchema?: {
    type: 'object';
    properties: Record<
      string,
      {
        type: 'string' | 'number' | 'boolean';
        description: string;
        enum?: string[];
      }
    >;
    required?: string[];
  };
  aliases: Partial<Record<LanguageCode, string[]>>;
  risk: ActionRisk;
  requiresParcel?: boolean;
  requiresVerifiedCompany?: boolean;
  requiresOnline?: boolean;
  requiresAdmin?: boolean;
  requiresConfirmReadback?: boolean;
  highlightSelector: string;
  supportsShowMe?: boolean;
}

export interface VoiceActionRuntime {
  availability?: () => VoiceActionAvailability;
  run: (params: Record<string, unknown>) => Promise<ActionExecutionResult> | ActionExecutionResult;
}

export interface VoiceFieldSpec {
  fieldId: string;
  labelKey?: string;
  label: string;
  kind: 'text' | 'number' | 'select' | 'document_number' | 'sensitive';
  readBackRequired?: boolean;
  blocked?: boolean;
  focusSelector?: string;
  validate?: (value: string) => { valid: boolean; normalized?: string; reason?: string };
  setValue: (value: string) => void;
}

export interface CopilotContextSnapshot {
  isAuthenticated: boolean;
  isDemo: boolean;
  mode: ActionScopeMode;
  route: string;
  screen: string;
  language: LanguageCode;
  dialect: string;
  ownedModes: AppMode[];
  hasParcels: boolean;
  activeParcelId?: string;
  activeParcelName?: string;
  companyVerified: boolean;
  isAdmin: boolean;
  online: boolean;
  activeTransport?: string;
  dataProvenance?: {
    mandi?: {
      count: number;
      latestSource: string;
      latestDate: string;
      badge: string;
    };
    ndvi?: {
      parcelId: string;
      source: string;
      asOfDate: string;
      badge: string;
    };
  };
  availableActionsHere: Array<{
    id: string;
    label: string;
    available: boolean;
    reason?: string;
    risk: ActionRisk;
  }>;
  registeredFieldsHere: Array<{
    fieldId: string;
    label: string;
    kind: VoiceFieldSpec['kind'];
    readBackRequired: boolean;
    blocked: boolean;
  }>;
}

export interface CopilotOptionChip {
  id: string;
  label: string;
  actionId?: string;
  params?: Record<string, unknown>;
  utterance?: string;
  mode?: 'do' | 'show';
}

export interface PendingConfirmationState {
  id: string;
  actionId: string;
  actionLabel: string;
  description: string;
  readBackText?: string;
  params: Record<string, unknown>;
  language: LanguageCode;
  kind: 'action' | 'document_field';
  fieldId?: string;
  fieldValue?: string;
}

export interface SpotlightTargetState {
  actionId: string;
  selector: string;
  label: string;
  instruction: string;
}

export interface AssistantActionLogEntry {
  id: string;
  timestamp: string;
  actionId: string;
  label: string;
  paramsSummary: string;
  result: 'executed' | 'needs_confirmation' | 'confirmed' | 'cancelled' | 'voice_blocked' | 'unavailable' | 'error';
  detail: string;
  transcriptExcerpt?: string;
}

export type VoiceRuntimeMode = 'live' | 'push_to_talk' | 'typed' | 'offline_grid';

export type VoiceCopilotState = 'idle' | 'connecting' | 'listening' | 'thinking' | 'speaking' | 'error';
