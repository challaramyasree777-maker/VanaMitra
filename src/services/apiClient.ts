import { auth } from './firebaseClient';
import type { AppMode } from '../domain/types';

async function getAuthToken(): Promise<string | null> {
  try {
    return (await auth.currentUser?.getIdToken()) || null;
  } catch {
    return null;
  }
}

async function getAuthHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const token = await getAuthToken();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

export function isSignedInSession(): boolean {
  return Boolean(auth.currentUser);
}

export class LocalizedApiError extends Error {
  errorCode: string;
  errorParams?: Record<string, string | number>;
  constructor(errorCode: string, errorParams?: Record<string, string | number>) {
    super(errorCode);
    this.errorCode = errorCode;
    this.errorParams = errorParams;
  }
}

/**
 * Compresses & strips EXIF metadata automatically because drawing onto an HTML canvas
 * produces a clean JPEG pixel buffer with zero camera GPS/EXIF headers.
 */
export async function compressImageUnder300KB(
  file: File
): Promise<{ base64: string; mimeType: string; kb: number }> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = reject;
    el.src = dataUrl;
  });

  const canvas = document.createElement('canvas');
  const maxDim = 1024;
  let { width, height } = img;
  if (width > maxDim || height > maxDim) {
    const ratio = Math.min(maxDim / width, maxDim / height);
    width = Math.round(width * ratio);
    height = Math.round(height * ratio);
  }
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx?.drawImage(img, 0, 0, width, height);

  let quality = 0.8;
  let compressed = canvas.toDataURL('image/jpeg', quality);
  while (compressed.length * 0.75 > 290 * 1024 && quality > 0.35) {
    quality -= 0.12;
    compressed = canvas.toDataURL('image/jpeg', quality);
  }

  const base64 = compressed.split(',')[1] || '';
  return {
    base64,
    mimeType: 'image/jpeg',
    kb: Math.round((base64.length * 0.75) / 1024),
  };
}

export const apiClient = {
  async getFirebaseIdToken(): Promise<string | null> {
    return getAuthToken();
  },

  async fetchMandiPrices(state = 'Karnataka', commodity?: string) {
    const url = new URL('/api/data/mandi-prices', window.location.origin);
    url.searchParams.set('state', state);
    if (commodity) url.searchParams.set('commodity', commodity);
    const res = await fetch(url.toString());
    if (!res.ok) throw new LocalizedApiError('MANDI_FETCH_FAILED');
    return res.json();
  },

  async fetchWeather(lat: number, lng: number) {
    const res = await fetch(`/api/data/weather?lat=${lat}&lng=${lng}`, {
      signal: AbortSignal.timeout(12000),
    });
    if (!res.ok) throw new LocalizedApiError('WEATHER_FETCH_FAILED');
    return res.json();
  },

  async fetchSoilGrids(lat: number, lng: number) {
    const res = await fetch(`/api/data/soilgrids?lat=${lat}&lng=${lng}`, {
      signal: AbortSignal.timeout(12000),
    });
    if (!res.ok) throw new LocalizedApiError('SOILGRIDS_FETCH_FAILED');
    return res.json();
  },

  async fetchFacilities(lat: number, lng: number) {
    const res = await fetch(`/api/data/facilities?lat=${lat}&lng=${lng}`, {
      signal: AbortSignal.timeout(12000),
    });
    if (!res.ok) throw new LocalizedApiError('FACILITIES_FETCH_FAILED');
    return res.json();
  },

  async reverseGeocode(lat: number, lng: number): Promise<{
    ok: boolean;
    lat: number;
    lng: number;
    state: string;
    district: string;
    taluk: string;
    village: string;
    displayName: string;
    source: string;
  }> {
    const res = await fetch(`/api/data/reverse-geocode?lat=${lat}&lng=${lng}`, {
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) throw new LocalizedApiError('GEOCODE_FAILED');
    return res.json();
  },

  async fetchDataSources() {
    const res = await fetch('/api/data/sources');
    return res.json();
  },

  async fetchSentinelNdvi(parcelId: string, lat?: number, lng?: number) {
    const headers = await getAuthHeaders();
    if (!headers.Authorization) {
      return {
        id: `sat_${parcelId}`,
        parcelId,
        freshnessStatus: 'UNAVAILABLE',
        statusNoteCode: 'AUTH_REQUIRED_FOR_MODE',
        ndviSeries: [],
        ndviMean: null,
        cloudCoverPct: null,
        confidence: 'unavailable',
      };
    }
    const url = new URL('/api/phase3/sentinel-ndvi', window.location.origin);
    url.searchParams.set('parcelId', parcelId);
    if (typeof lat === 'number' && Number.isFinite(lat)) url.searchParams.set('lat', String(lat));
    if (typeof lng === 'number' && Number.isFinite(lng)) url.searchParams.set('lng', String(lng));
    const res = await fetch(url.toString(), { headers });
    return res.json();
  },

  async addMode(mode: AppMode) {
    const headers = await getAuthHeaders();
    if (!headers.Authorization) {
      throw new LocalizedApiError('AUTH_REQUIRED_FOR_MODE');
    }
    const res = await fetch('/api/modes/add', {
      method: 'POST',
      headers,
      body: JSON.stringify({ mode }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new LocalizedApiError(data?.errorCode || 'ADD_MODE_FAILED', data?.errorParams);
    }
    return data as {
      ok: boolean;
      addedMode: AppMode;
      restricted: boolean;
      auditEntry: { id: string; actorUid: string; action: string; mode: string; createdAt: string };
    };
  },

  async fetchModeAuditLogs() {
    const headers = await getAuthHeaders();
    if (!headers.Authorization) return { logs: [] };
    const res = await fetch('/api/modes/audit', { headers });
    return res.json();
  },

  async askMitra(payload: Record<string, unknown>) {
    const headers = await getAuthHeaders();
    if (!headers.Authorization) {
      return { errorCode: 'AUTH_REQUIRED_FOR_MODE', demoSandbox: true };
    }
    const res = await fetch('/api/ai/ask-mitra', {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });
    return res.json();
  },

  async analyzeSoilImage(
    imageBase64: string,
    mimeType: string,
    mode: 'soil_photo' | 'shc_extract',
    language = 'en',
    dialectStyle?: string,
    regionalSoilContext?: {
      ph?: number;
      clayPct?: number;
      sandPct?: number;
      organicCarbonGkg?: number;
      soilTempC?: number;
      soilMoisture0to1cm?: number;
      soilMoisture3to9cm?: number;
      locationLabel?: string;
    }
  ) {
    const headers = await getAuthHeaders();
    if (!headers.Authorization) {
      return { errorCode: 'AUTH_REQUIRED_FOR_MODE' };
    }
    const res = await fetch('/api/ai/soil-analyze', {
      method: 'POST',
      headers,
      signal: AbortSignal.timeout(35000),
      body: JSON.stringify({
        imageBase64,
        mimeType,
        mode,
        language,
        dialectStyle,
        regionalSoilContext,
      }),
    });
    const data = await res.json().catch(() => null);
    if (!data || typeof data !== 'object') {
      return { errorCode: res.status === 429 ? 'AI_QUOTA_EXCEEDED' : 'AI_UPSTREAM_FAILED' };
    }
    return data;
  },

  async analyzeCropHealth(
    imageBase64: string,
    mimeType: string,
    cropName: string,
    language: string,
    dialectStyle?: string
  ) {
    const headers = await getAuthHeaders();
    if (!headers.Authorization) {
      return { errorCode: 'AUTH_REQUIRED_FOR_MODE' };
    }
    const res = await fetch('/api/ai/crop-health', {
      method: 'POST',
      headers,
      signal: AbortSignal.timeout(35000),
      body: JSON.stringify({ imageBase64, mimeType, cropName, language, dialectStyle }),
    });
    const data = await res.json().catch(() => null);
    if (!data || typeof data !== 'object') {
      return { errorCode: res.status === 429 ? 'AI_QUOTA_EXCEEDED' : 'AI_UPSTREAM_FAILED' };
    }
    return data;
  },

  async fetchLandRecommendations(payload: {
    parcelName: string;
    district: string;
    state: string;
    areaAcres: number;
    soilType: string;
    waterSource: string;
    roadAccess: string;
    facilities: Array<{ name?: string; typeCode?: string; type?: string; distanceKm?: number }>;
    soilGridsPh?: number;
    rainNext3DaysMm?: number;
    language?: string;
  }) {
    const headers = await getAuthHeaders();
    if (!headers.Authorization) {
      return { ok: false, errorCode: 'AUTH_REQUIRED_FOR_MODE', suitablePathways: [] };
    }
    const res = await fetch('/api/ai/land-recommendations', {
      method: 'POST',
      headers,
      signal: AbortSignal.timeout(30000),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => null);
    if (!data || typeof data !== 'object') {
      return {
        ok: false,
        errorCode: res.status === 429 ? 'AI_QUOTA_EXCEEDED' : 'AI_UPSTREAM_FAILED',
        suitablePathways: [],
      };
    }
    return data;
  },

  async translateText(text: string, fromLang: string, toLang: string, dialectStyle?: string) {
    const headers = await getAuthHeaders();
    if (!headers.Authorization) {
      return { translatedText: text, aiTranslated: false, errorCode: 'AUTH_REQUIRED_FOR_MODE' };
    }
    const res = await fetch('/api/ai/translate', {
      method: 'POST',
      headers,
      body: JSON.stringify({ text, fromLang, toLang, dialectStyle }),
    });
    return res.json();
  },

  async translateBatch(items: Array<{ id: string; text: string }>, toLang: string, dialectStyle?: string) {
    const headers = await getAuthHeaders();
    if (!headers.Authorization) {
      return { ok: false, errorCode: 'AUTH_REQUIRED_FOR_MODE', translations: {} };
    }
    const res = await fetch('/api/ai/translate-batch', {
      method: 'POST',
      headers,
      body: JSON.stringify({ items, toLang, dialectStyle }),
    });
    return res.json();
  },

  async generateAgreementDraft(payload: Record<string, unknown>) {
    const headers = await getAuthHeaders();
    if (!headers.Authorization) {
      return { englishDraft: '', localDraft: '', errorCode: 'AUTH_REQUIRED_FOR_MODE' };
    }
    const res = await fetch('/api/ai/agreement-draft', {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });
    return res.json();
  },

  async matchLand(requirement: string, parcels: unknown[], language = 'en') {
    const headers = await getAuthHeaders();
    if (!headers.Authorization) {
      return { matches: [], noteCode: 'MATCH_LAND_PRIVACY_NOTE' };
    }
    const res = await fetch('/api/ai/match-land', {
      method: 'POST',
      headers,
      body: JSON.stringify({ requirement, parcels, language }),
    });
    return res.json();
  },

  async verifyCompanyChecks(payload: Record<string, unknown>) {
    const headers = await getAuthHeaders();
    if (!headers.Authorization) {
      throw new LocalizedApiError('AUTH_REQUIRED_FOR_MODE');
    }
    const res = await fetch('/api/company/verify-check', {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });
    return res.json();
  },

  async fetchTtsAudio(text: string, language: string) {
    const headers = await getAuthHeaders();
    if (!headers.Authorization) {
      return { errorCode: 'AUTH_REQUIRED_FOR_MODE', fallbackToBrowserSpeech: true };
    }
    const res = await fetch('/api/ai/tts', {
      method: 'POST',
      headers,
      body: JSON.stringify({ text, language }),
    });
    return res.json();
  },

  async transcribeAudio(audioBase64: string, mimeType = 'audio/webm', language = 'en') {
    const headers = await getAuthHeaders();
    if (!headers.Authorization) {
      throw new LocalizedApiError('AUTH_REQUIRED_FOR_MODE');
    }
    const res = await fetch('/api/ai/transcribe', {
      method: 'POST',
      headers,
      body: JSON.stringify({ audioBase64, mimeType, language }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new LocalizedApiError(data?.errorCode || 'AI_UPSTREAM_FAILED');
    }
    return data as { ok: boolean; transcript: string; modelUsed?: string };
  },

  async fetchVoiceToken(payload: {
    language?: string;
    dialectStyle?: string;
    mode?: string;
    screen?: string;
  }) {
    const headers = await getAuthHeaders();
    if (!headers.Authorization) {
      throw new LocalizedApiError('AUTH_REQUIRED_FOR_MODE');
    }
    const res = await fetch('/api/voice/token', {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new LocalizedApiError(data?.errorCode || 'VOICE_TOKEN_FAILED');
    }
    return data as {
      token: string;
      model: string;
      expiresAt: string;
      newSessionExpireAt: string;
      systemInstruction: string;
    };
  },

  async sendVoiceTurn(payload: {
    text?: string;
    audioBase64?: string;
    mimeType?: string;
    language?: string;
    dialectStyle?: string;
    contextSnapshot?: Record<string, unknown>;
    history?: Array<{ role: 'user' | 'model'; text: string }>;
  }) {
    const headers = await getAuthHeaders();
    if (!headers.Authorization) {
      throw new LocalizedApiError('AUTH_REQUIRED_FOR_MODE');
    }
    const res = await fetch('/api/voice/turn', {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new LocalizedApiError(data?.errorCode || 'VOICE_TURN_FAILED');
    }
    return data as {
      transcript?: string;
      replyText: string;
      functionCalls: Array<{ name: string; args: Record<string, unknown> }>;
      modelUsed?: string;
    };
  },

  async submitCompanyVerification(payload: Record<string, unknown>) {
    const headers = await getAuthHeaders();
    if (!headers.Authorization) {
      throw new LocalizedApiError('AUTH_REQUIRED_FOR_MODE');
    }
    const res = await fetch('/api/company/verify-submit', {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });
    return res.json();
  },

  async submitBidChecked(payload: Record<string, unknown>) {
    const headers = await getAuthHeaders();
    if (!headers.Authorization) {
      throw new LocalizedApiError('AUTH_REQUIRED_FOR_MODE');
    }
    const res = await fetch('/api/bids/submit', {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });
    return res.json();
  },

  async acceptCompanyRisk(payload: { bidId: string; accepted: boolean }) {
    const headers = await getAuthHeaders();
    if (!headers.Authorization) {
      throw new LocalizedApiError('AUTH_REQUIRED_FOR_MODE');
    }
    const res = await fetch('/api/deals/accept-risk', {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });
    return res.json();
  },

  async disputeDeal(dealId: string, payload: Record<string, unknown>) {
    const headers = await getAuthHeaders();
    if (!headers.Authorization) {
      throw new LocalizedApiError('AUTH_REQUIRED_FOR_MODE');
    }
    const res = await fetch(`/api/deals/${encodeURIComponent(dealId)}/dispute`, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });
    return res.json();
  },

  async checkModeration(payload: {
    targetType: 'parcel' | 'produce_listing' | 'land_interest' | 'message';
    targetId?: string;
    text: string;
  }) {
    const headers = await getAuthHeaders();
    if (!headers.Authorization) {
      return null;
    }
    const res = await fetch('/api/moderation/check', {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });
    return res.json();
  },

  async submitReport(payload: { targetType: string; targetId: string; reason: string }) {
    const headers = await getAuthHeaders();
    if (!headers.Authorization) {
      throw new LocalizedApiError('AUTH_REQUIRED_FOR_MODE');
    }
    const res = await fetch('/api/reports/submit', {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });
    return res.json();
  },

  async fetchWhyDecision(targetType: string, targetId: string) {
    const headers = await getAuthHeaders();
    if (!headers.Authorization) return { decisions: [] };
    const res = await fetch(
      `/api/governance/why/${encodeURIComponent(targetType)}/${encodeURIComponent(targetId)}`,
      { headers }
    );
    return res.json();
  },

  async triageExpertTicket(payload: {
    ticketId?: string;
    topic: string;
    details: string;
    language?: string;
  }) {
    const headers = await getAuthHeaders();
    if (!headers.Authorization) {
      return { errorCode: 'AUTH_REQUIRED_FOR_MODE' };
    }
    const res = await fetch('/api/expert-tickets/auto', {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });
    return res.json();
  },

  async sendOwnerInboxMessage(payload: {
    senderName?: string;
    companyId?: string;
    companyName?: string;
    contactEmail?: string;
    subject: string;
    message: string;
    preferredLanguage?: string;
  }) {
    const headers = await getAuthHeaders();
    if (!headers.Authorization) {
      throw new LocalizedApiError('AUTH_REQUIRED_FOR_MODE');
    }
    const res = await fetch('/api/owner-inbox', {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });
    return res.json();
  },

  async fetchMyOwnerInboxMessages() {
    const headers = await getAuthHeaders();
    if (!headers.Authorization) return { items: [] };
    const res = await fetch('/api/owner-inbox/mine', { headers });
    return res.json();
  },

  async fetchOwnerInbox() {
    const headers = await getAuthHeaders();
    const res = await fetch('/api/owner-inbox', { headers });
    return res.json();
  },

  async replyOwnerInboxMessage(id: string, replyText: string) {
    const headers = await getAuthHeaders();
    const res = await fetch(`/api/owner-inbox/${encodeURIComponent(id)}/reply`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ replyText }),
    });
    return res.json();
  },

  async dismissOwnerInboxMessage(id: string) {
    const headers = await getAuthHeaders();
    const res = await fetch(`/api/owner-inbox/${encodeURIComponent(id)}/dismiss`, {
      method: 'POST',
      headers,
    });
    return res.json();
  },

  async fetchGovernanceSummary() {
    const headers = await getAuthHeaders();
    const res = await fetch('/api/governance/summary', { headers });
    return res.json();
  },

  async runEmergencyGovernance(payload: {
    action: 'suspend' | 'restore';
    targetType: 'user' | 'parcel' | 'produce_listing';
    targetId: string;
    reason: string;
    typedConfirmation: string;
  }) {
    const headers = await getAuthHeaders();
    const res = await fetch('/api/governance/emergency', {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });
    return res.json();
  },
};
