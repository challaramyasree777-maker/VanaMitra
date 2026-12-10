import { GoogleGenAI } from '@google/genai';

export interface AiModelConfig {
  primaryText: string;
  fallbackLadder: string[];
  ttsModel: string | null;
  sttModel: string;
  liveModel: string | null;
  discoveryStatus: 'live' | 'fallback' | 'no_api_key';
  discoveredAt: string;
  availableModelIds: string[];
  notes: string;
}

// Conservative baseline model IDs used only if models.list() cannot be reached at boot.
// Verified models returned by ai.models.list() always override these immediately.
const DEFAULT_CONFIG: AiModelConfig = {
  primaryText: 'gemini-2.5-flash',
  fallbackLadder: ['gemini-2.5-flash', 'gemini-2.0-flash'],
  ttsModel: null,
  sttModel: 'gemini-2.5-flash',
  liveModel: null,
  discoveryStatus: 'no_api_key',
  discoveredAt: new Date().toISOString(),
  availableModelIds: [],
  notes: 'GEMINI_API_KEY not configured; using safe defaults until key is supplied.',
};

let currentConfig: AiModelConfig = { ...DEFAULT_CONFIG };
let discoveryPromise: Promise<AiModelConfig> | null = null;

function stripModelPrefix(name: string): string {
  return name.replace(/^models\//, '').trim();
}

function rankTextModel(id: string): number {
  const lower = id.toLowerCase();
  // Prefer stable 2.5 flash -> 2.0 flash -> flash-latest -> pro -> lite; skip image/tts/embedding/robotics/gemma
  if (/(embedding|imagen|veo|lyria|aqa|tts|audio|live|robotics|computer-use|image)/i.test(lower)) {
    return -100;
  }
  if (!lower.startsWith('gemini')) return -50;
  let score = 10;
  if (lower.includes('2.5')) score += 40;
  else if (lower.includes('2.0')) score += 25;
  else if (lower.includes('1.5')) score += 5;
  else score += 30; // newer stable releases (e.g. 3.x) discovered from key
  if (lower.includes('flash-lite')) score += 12;
  else if (lower.includes('flash')) score += 20;
  else if (lower.includes('pro')) score += 10;
  if (!lower.includes('preview') && !lower.includes('exp')) score += 8;
  return score;
}

export async function initializeAiModels(forceRefresh = false): Promise<AiModelConfig> {
  if (discoveryPromise && !forceRefresh) return discoveryPromise;

  discoveryPromise = (async () => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      currentConfig = {
        ...DEFAULT_CONFIG,
        discoveryStatus: 'no_api_key',
        discoveredAt: new Date().toISOString(),
        notes: 'GEMINI_API_KEY missing; running deterministic and client fallbacks only.',
      };
      return currentConfig;
    }

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const pager = await ai.models.list({ config: { pageSize: 100 } });
      const models: Array<{ id: string; actions: string[] }> = [];
      for await (const m of pager) {
        const rawName = typeof m.name === 'string' ? stripModelPrefix(m.name) : '';
        if (!rawName) continue;
        const actions = Array.isArray((m as { supportedActions?: string[] }).supportedActions)
          ? (m as { supportedActions: string[] }).supportedActions
          : [];
        models.push({ id: rawName, actions });
      }

      const availableIds = models.map((m) => m.id);
      if (availableIds.length === 0) {
        throw new Error('Empty model list returned from ai.models.list()');
      }

      const textCandidates = models
        .filter((m) => {
          const score = rankTextModel(m.id);
          const supportsGen =
            m.actions.length === 0 || m.actions.includes('generateContent');
          return score > 0 && supportsGen;
        })
        .sort((a, b) => rankTextModel(b.id) - rankTextModel(a.id))
        .map((m) => m.id);

      const primaryText = textCandidates[0] || availableIds.find((id) => id.includes('gemini')) || DEFAULT_CONFIG.primaryText;
      const fallbackLadder = Array.from(new Set([primaryText, ...textCandidates])).slice(0, 5);

      const ttsCandidate =
        models.find((m) => /tts/i.test(m.id) && /flash/i.test(m.id))?.id ||
        models.find((m) => /tts/i.test(m.id))?.id ||
        null;

      const liveCandidate =
        models.find(
          (m) =>
            m.actions.includes('bidiGenerateContent') ||
            (/native-audio|live/i.test(m.id) && /gemini/i.test(m.id))
        )?.id || null;

      const sttCandidate =
        textCandidates.find((id) => /flash/i.test(id) && !/lite/i.test(id)) ||
        primaryText;

      currentConfig = {
        primaryText,
        fallbackLadder: fallbackLadder.length > 0 ? fallbackLadder : [primaryText],
        ttsModel: ttsCandidate,
        sttModel: sttCandidate,
        liveModel: liveCandidate,
        discoveryStatus: 'live',
        discoveredAt: new Date().toISOString(),
        availableModelIds: availableIds,
        notes: `Discovered ${availableIds.length} verified models from GEMINI_API_KEY.`,
      };
      console.log(
        `[AI Models] Verified via models.list(): text=${currentConfig.primaryText}, stt=${currentConfig.sttModel}, tts=${currentConfig.ttsModel || 'browser-fallback'}, live=${currentConfig.liveModel || 'ptt-fallback'}`
      );
      return currentConfig;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.warn('[AI Models] models.list() failed; using conservative fallback:', msg);
      currentConfig = {
        ...DEFAULT_CONFIG,
        discoveryStatus: 'fallback',
        discoveredAt: new Date().toISOString(),
        notes: `models.list() failed (${msg.slice(0, 120)}); using conservative defaults.`,
      };
      return currentConfig;
    }
  })();

  return discoveryPromise;
}

export function getAiModelConfig(): AiModelConfig {
  return currentConfig;
}

export function getModelHealthSummary() {
  return {
    primaryText: currentConfig.primaryText,
    fallbackLadder: currentConfig.fallbackLadder,
    ttsModel: currentConfig.ttsModel,
    sttModel: currentConfig.sttModel,
    liveModel: currentConfig.liveModel,
    discoveryStatus: currentConfig.discoveryStatus,
    discoveredAt: currentConfig.discoveredAt,
    availableCount: currentConfig.availableModelIds.length,
    notes: currentConfig.notes,
  };
}
