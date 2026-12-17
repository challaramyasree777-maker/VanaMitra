import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import nodemailer from 'nodemailer';
import { WebSocketServer } from 'ws';
import { createServer as createViteServer } from 'vite';
import {
  AuthenticatedRequest,
  isOwnerAllowListed,
  verifyFirebaseBearer,
  verifyIdTokenStrict,
} from './server/firebaseAdmin';
import { getModelHealthSummary, initializeAiModels } from './server/config/aiModels';
import {
  addOwnerInboxMessage,
  checkRateLimitPersistent,
  checkVoiceDailyCapPersistent,
  consumeDailyGeminiBudget,
  getAiBudgetGuardState,
  getSharedStoreHealth,
  getVoiceUsageSummary,
  hydrateAiBudgetGuard,
  initSharedStore,
  listModeAuditEntries,
  listOwnerInboxMessages,
  recordModeAuditEntry,
  setAiKillSwitch,
  updateOwnerInboxMessage,
} from './server/services/sharedStore';
import {
  buildCorsMiddleware,
  buildSecurityHeadersMiddleware,
  routeAwareBodyParser,
  sanitizeUploadedFilename,
  schemas,
  validateSchema,
} from './server/security';
import { isValidAppMode } from './src/domain/modeState';
import {
  analyzeCropDiseaseWithGemini,
  analyzeSoilImageWithGemini,
  autoAnswerExpertTicketWithGemini,
  classifyContentSafetyWithGemini,
  draftOwnerInboxReplyWithGemini,
  generateAgreementDraftWithGemini,
  generateTtsAudio,
  mintVoiceLiveToken,
  openServerVoiceLiveSession,
  recommendLandAlternativesWithGemini,
  runAskMitra,
  runVoiceTurnFallback,
  transcribeAudioWithGemini,
  translateAgriculturalText,
  translateBatchWithGemini,
  verifyCompanyDocumentWithGemini,
  verifyCropGuideWithSearchGrounding,
  verifySchemesAndMspWithSearchGrounding,
} from './server/services/geminiService';
import {
  fetchMandiPrices,
  fetchNearbyFacilitiesOverpass,
  fetchParcelWeather,
  fetchSentinelNdviObservation,
  fetchSoilGridsEstimate,
  listDataSourceHealth,
  reverseGeocodeIndia,
  runDataHealthCheckJob,
  syncMandiPricesToStore,
} from './server/services/externalConnectors';
import {
  assessBusinessEmail,
  sanitizeForDatabase,
  validateCIN,
  validateGSTIN,
  validatePAN,
} from './src/domain/validators';
import { computeTrustSignal } from './src/domain/marketplaceEngine';
import {
  REGISTRY_DISCLAIMER_TEXT,
  applyCompanyReportDowngrade,
  buildDisputeEvidencePack,
  evaluateCompanyPermissions,
  moderateContentDeterministic,
  processIndependentReports,
  runDeterministicCompanyChecks,
  triageExpertTicketDeterministic,
} from './src/domain/guardianEngine';
import {
  guardianStore,
  isAuthorizedScheduledJobRequest,
} from './server/services/guardianStore';
import { DEMO_PARCELS, localizeLocationName } from './src/domain/seedData';
import type { CompanyRecord, LandParcel, PartnershipDeal } from './src/domain/types';

const app = express();
const PORT = Number(process.env.PORT) || 3000;

// Security headers, restricted CORS, and route-aware body limits (512kb default, 6mb max for media/docs)
app.disable('x-powered-by');
app.use(buildSecurityHeadersMiddleware());
app.use(buildCorsMiddleware());
app.use(routeAwareBodyParser);

async function sendOwnerEmailIfConfigured(params: {
  to: string[];
  subject: string;
  text: string;
}): Promise<{ sent: boolean; provider?: 'gmail_smtp' | 'resend'; reason?: string }> {
  const recipients = params.to.map((s) => s.trim()).filter(Boolean);
  if (recipients.length === 0) {
    return { sent: false, reason: 'NO_RECIPIENT' };
  }

  const smtpUser = (process.env.EMAIL_SMTP_USER || '').trim();
  const smtpPass = (process.env.EMAIL_SMTP_APP_PASSWORD || '').trim();
  if (smtpUser && smtpPass) {
    try {
      const transporter = nodemailer.createTransport({
        service: 'gmail',
        auth: { user: smtpUser, pass: smtpPass },
      });
      await transporter.sendMail({
        from: `VanaMitra <${smtpUser}>`,
        to: recipients.join(', '),
        subject: params.subject,
        text: params.text,
      });
      return { sent: true, provider: 'gmail_smtp' };
    } catch (err) {
      return {
        sent: false,
        provider: 'gmail_smtp',
        reason: err instanceof Error ? err.message : 'SMTP_ERROR',
      };
    }
  }

  const apiKey = (process.env.RESEND_API_KEY || '').trim();
  if (!apiKey) {
    return { sent: false, reason: 'EMAIL_CREDENTIALS_NOT_CONFIGURED' };
  }
  const from = (process.env.RESEND_FROM_EMAIL || 'VanaMitra <onboarding@resend.dev>').trim();
  try {
    const resp = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: recipients,
        subject: params.subject,
        text: params.text,
      }),
      signal: AbortSignal.timeout(7000),
    });
    if (!resp.ok) {
      return { sent: false, provider: 'resend', reason: `RESEND_HTTP_${resp.status}` };
    }
    return { sent: true, provider: 'resend' };
  } catch (err) {
    return { sent: false, provider: 'resend', reason: err instanceof Error ? err.message : 'RESEND_ERROR' };
  }
}

function getConfiguredOwnerEmails(): string[] {
  const fromEnv = (process.env.OWNER_EMAILS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return Array.from(
    new Set([
      ...fromEnv,
      'challaramyasree777@gmail.com',
      'challadevendra111968@gmail.com',
    ])
  );
}

// Health check (non-sensitive runtime status)
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'vanamitra-api',
    aiModels: getModelHealthSummary().discoveryStatus,
    sharedStore: getSharedStoreHealth().backend,
    timestamp: new Date().toISOString(),
  });
});

// Auth role / owner resolution endpoint (strict verified ID token required)
app.post('/api/auth/resolve-session', verifyFirebaseBearer, (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  const ownerAllowed =
    user.isOwner || (Boolean(user.emailVerified) && isOwnerAllowListed(user.email));
  res.json({
    uid: user.uid,
    phoneNumber: user.phoneNumber || null,
    email: user.email || null,
    emailVerified: Boolean(user.emailVerified),
    isAdmin: ownerAllowed,
    isOwner: ownerAllowed,
  });
});

// Server-validated mode addition with persistent append-only audit log
app.post('/api/modes/add', verifyFirebaseBearer, async (req: AuthenticatedRequest, res) => {
  const body = validateSchema(schemas.addMode, req.body, res);
  if (!body) return;
  const requestedMode = body.mode;

  if (requestedMode === 'admin' || requestedMode === 'system') {
    res.status(403).json({ errorCode: 'ADMIN_MODE_FORBIDDEN' });
    return;
  }

  if (!isValidAppMode(requestedMode)) {
    res.status(400).json({ errorCode: 'INVALID_MODE' });
    return;
  }

  const actorUid = req.authUser!.uid;
  const auditEntry = sanitizeForDatabase({
    id: `mode_aud_${crypto.randomBytes(5).toString('hex')}`,
    actorUid,
    targetUid: actorUid,
    action: 'MODE_ADDED' as const,
    mode: requestedMode,
    restricted: false,
    source: 'firebase_auth' as const,
    createdAt: new Date().toISOString(),
  });

  await recordModeAuditEntry(auditEntry);

  res.status(201).json({
    ok: true,
    addedMode: requestedMode,
    restricted: false,
    auditEntry,
  });
});

app.get('/api/modes/audit', verifyFirebaseBearer, async (req: AuthenticatedRequest, res) => {
  const uid = req.authUser!.uid;
  const logs = await listModeAuditEntries(uid, Boolean(req.authUser?.isOwner));
  res.json({ logs });
});

// Public read-only environmental & agricultural data connectors (no AI quota spent)
app.get('/api/data/sources', (_req, res) => {
  res.json({
    sources: listDataSourceHealth(),
    aiModels: getModelHealthSummary(),
    sharedStore: getSharedStoreHealth(),
  });
});

app.get('/api/data/mandi-prices', async (req, res) => {
  const state = typeof req.query.state === 'string' ? req.query.state : 'Karnataka';
  const commodity = typeof req.query.commodity === 'string' ? req.query.commodity : undefined;
  const result = await fetchMandiPrices(state, commodity);
  res.json(result);
});

app.get('/api/data/weather', async (req, res) => {
  const lat = Number(req.query.lat) || 12.52;
  const lng = Number(req.query.lng) || 76.89;
  const payload = await fetchParcelWeather(lat, lng);
  res.json(payload);
});

app.get('/api/data/soilgrids', async (req, res) => {
  const lat = Number(req.query.lat) || 12.52;
  const lng = Number(req.query.lng) || 76.89;
  const payload = await fetchSoilGridsEstimate(lat, lng);
  res.json(payload);
});

app.get('/api/data/facilities', async (req, res) => {
  const lat = Number(req.query.lat) || 12.52;
  const lng = Number(req.query.lng) || 76.89;
  const payload = await fetchNearbyFacilitiesOverpass(lat, lng);
  res.json(payload);
});

app.get('/api/data/reverse-geocode', async (req, res) => {
  const lat = Number(req.query.lat);
  const lng = Number(req.query.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    res.status(400).json({ ok: false, errorCode: 'INVALID_COORDS' });
    return;
  }
  const payload = await reverseGeocodeIndia(lat, lng);
  res.json(payload);
});

// Copernicus Sentinel-2 L2A NDVI Monitor (requires verified Firebase ID token)
app.get('/api/phase3/sentinel-ndvi', verifyFirebaseBearer, async (req: AuthenticatedRequest, res) => {
  const allowed = await checkRateLimitPersistent(`ndvi:${req.authUser!.uid}`, 20);
  if (!allowed) {
    res.status(429).json({ errorCode: 'RATE_LIMIT_EXCEEDED' });
    return;
  }
  const parcelId = typeof req.query.parcelId === 'string' ? req.query.parcelId.trim() : '';
  const lat = req.query.lat !== undefined ? Number(req.query.lat) : undefined;
  const lng = req.query.lng !== undefined ? Number(req.query.lng) : undefined;
  if (!parcelId) {
    res.status(400).json({ errorCode: 'PARCEL_ID_REQUIRED' });
    return;
  }
  const obs = await fetchSentinelNdviObservation(parcelId, lat, lng);
  res.json(obs);
});

async function requireGeminiBudget(res: express.Response): Promise<boolean> {
  const budget = await consumeDailyGeminiBudget();
  if (!budget.allowed) {
    res.status(503).json({
      errorCode: budget.reasonCode || 'AI_BUDGET_GUARD_PAUSED',
      aiBudget: budget.state,
    });
    return false;
  }
  return true;
}

// ============================================================================
// Authenticated Gemini AI Endpoints (verified Firebase ID token + budget guard)
// ============================================================================
app.post('/api/ai/ask-mitra', verifyFirebaseBearer, async (req: AuthenticatedRequest, res) => {
  const body = validateSchema(schemas.askMitra, req.body, res);
  if (!body) return;
  const query = body.query;
  const allowed = await checkRateLimitPersistent(`ask:${req.authUser!.uid}`, 25);
  if (!allowed) {
    res.status(429).json({ errorCode: 'RATE_LIMIT_EXCEEDED' });
    return;
  }
  if (!(await requireGeminiBudget(res))) return;
  const activeMode = body.mode || body.role || 'farmer';
  const result = await runAskMitra({
    query,
    language: body.language || 'en',
    dialectStyle: body.dialectStyle,
    role: activeMode,
    screen: body.screen || 'home',
    parcel: body.parcel as Parameters<typeof runAskMitra>[0]['parcel'],
    simpler: Boolean(body.simpler),
  });
  res.json(result);
});

app.post('/api/ai/soil-analyze', verifyFirebaseBearer, async (req: AuthenticatedRequest, res) => {
  const allowed = await checkRateLimitPersistent(`soil:${req.authUser!.uid}`, 15);
  if (!allowed) {
    res.status(429).json({ errorCode: 'RATE_LIMIT_EXCEEDED' });
    return;
  }
  const body = validateSchema(schemas.soilAnalyze, req.body, res);
  if (!body) return;
  if (!(await requireGeminiBudget(res))) return;
  const imageBase64 = body.imageBase64;
  const mimeType = body.mimeType || 'image/jpeg';
  const mode = body.mode === 'shc_extract' ? 'shc_extract' : 'soil_photo';
  const language = body.language || 'en';
  const dialectStyle = body.dialectStyle;

  try {
    const out = await analyzeSoilImageWithGemini(
      imageBase64,
      mimeType,
      mode,
      language,
      dialectStyle,
      body.regionalSoilContext
    );
    const parsedObj = (out.parsed && typeof out.parsed === 'object' ? out.parsed : {}) as Record<string, unknown>;
    res.json({ ok: true, mode, ...parsedObj, ...out });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    const status = (err as { status?: number })?.status;
    const isQuota =
      status === 429 || /429|RESOURCE_EXHAUSTED|quota/i.test(msg);
    const errorCode =
      msg === 'GEMINI_API_KEY_NOT_CONFIGURED'
        ? 'GEMINI_KEY_NOT_CONFIGURED'
        : isQuota
          ? 'AI_QUOTA_EXCEEDED'
          : msg === 'AI_SCRIPT_VALIDATION_FAILED'
            ? 'AI_SCRIPT_VALIDATION_FAILED'
            : 'AI_UPSTREAM_FAILED';
    res.status(isQuota ? 429 : 503).json({ errorCode });
  }
});

app.post('/api/ai/land-recommendations', verifyFirebaseBearer, async (req: AuthenticatedRequest, res) => {
  const allowed = await checkRateLimitPersistent(`landrec:${req.authUser!.uid}`, 20);
  if (!allowed) {
    res.status(429).json({ errorCode: 'RATE_LIMIT_EXCEEDED' });
    return;
  }
  if (!(await requireGeminiBudget(res))) return;
  const b = (req.body || {}) as Record<string, unknown>;
  try {
    const out = await recommendLandAlternativesWithGemini({
      parcelName: String(b.parcelName || 'Land Parcel'),
      district: String(b.district || ''),
      state: String(b.state || 'Karnataka'),
      areaAcres: Number(b.areaAcres) || 1,
      soilType: String(b.soilType || 'Loam'),
      waterSource: String(b.waterSource || 'rainfed'),
      roadAccess: String(b.roadAccess || 'paved'),
      facilities: Array.isArray(b.facilities) ? (b.facilities as Array<{ name?: string; typeCode?: string; type?: string; distanceKm?: number }>) : [],
      soilGridsPh: typeof b.soilGridsPh === 'number' ? b.soilGridsPh : undefined,
      rainNext3DaysMm: typeof b.rainNext3DaysMm === 'number' ? b.rainNext3DaysMm : undefined,
      language: typeof b.language === 'string' ? b.language : 'en',
    });
    res.json({ ok: true, ...out });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    const status = (err as { status?: number })?.status;
    const isQuota = status === 429 || /429|RESOURCE_EXHAUSTED|quota/i.test(msg);
    res.status(isQuota ? 429 : 503).json({
      errorCode:
        msg === 'GEMINI_API_KEY_NOT_CONFIGURED'
          ? 'GEMINI_KEY_NOT_CONFIGURED'
          : isQuota
            ? 'AI_QUOTA_EXCEEDED'
            : 'AI_UPSTREAM_FAILED',
    });
  }
});

app.post('/api/ai/crop-health', verifyFirebaseBearer, async (req: AuthenticatedRequest, res) => {
  const allowed = await checkRateLimitPersistent(`crop:${req.authUser!.uid}`, 15);
  if (!allowed) {
    res.status(429).json({ errorCode: 'RATE_LIMIT_EXCEEDED' });
    return;
  }
  const body = validateSchema(schemas.cropHealth, req.body, res);
  if (!body) return;
  if (!(await requireGeminiBudget(res))) return;
  const imageBase64 = body.imageBase64;
  const mimeType = body.mimeType || 'image/jpeg';
  const cropName = body.cropName || 'Crop';
  const language = body.language || 'en';
  const dialectStyle = body.dialectStyle;

  try {
    const out = await analyzeCropDiseaseWithGemini(imageBase64, mimeType, cropName, language, dialectStyle);
    const parsedObj = (out.parsed && typeof out.parsed === 'object' ? out.parsed : {}) as Record<string, unknown>;
    const altCauses = Array.isArray(parsedObj.alternativeCauses) ? parsedObj.alternativeCauses : [];
    const safeSteps = Array.isArray(parsedObj.safeImmediateSteps) ? parsedObj.safeImmediateSteps : [];
    const ipmSteps = Array.isArray(parsedObj.preventionAndIpm) ? parsedObj.preventionAndIpm : [];
    const normalizedPossibilities = Array.isArray(parsedObj.possibilities)
      ? parsedObj.possibilities
      : [
          ...(parsedObj.possibleIssue
            ? [{ label: String(parsedObj.possibleIssue), confidence: Number(parsedObj.confidence) || 0.7 }]
            : []),
          ...altCauses.map((c) => ({ label: String(c), confidence: 0.35 })),
        ];
    res.json({
      ok: true,
      ...parsedObj,
      symptomsSummary: parsedObj.symptomsSummary || parsedObj.visibleEvidence || parsedObj.possibleIssue,
      possibilities: normalizedPossibilities,
      safeActions: Array.isArray(parsedObj.safeActions) ? parsedObj.safeActions : [...safeSteps, ...ipmSteps],
      ...out,
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    const status = (err as { status?: number })?.status;
    const isQuota =
      status === 429 || /429|RESOURCE_EXHAUSTED|quota/i.test(msg);
    const errorCode =
      msg === 'GEMINI_API_KEY_NOT_CONFIGURED'
        ? 'GEMINI_KEY_NOT_CONFIGURED'
        : isQuota
          ? 'AI_QUOTA_EXCEEDED'
          : msg === 'AI_SCRIPT_VALIDATION_FAILED'
            ? 'AI_SCRIPT_VALIDATION_FAILED'
            : 'AI_UPSTREAM_FAILED';
    res.status(isQuota ? 429 : 503).json({ errorCode });
  }
});

app.post('/api/ai/land-recommendations', verifyFirebaseBearer, async (req: AuthenticatedRequest, res) => {
  const allowed = await checkRateLimitPersistent(`landrec:${req.authUser!.uid}`, 20);
  if (!allowed) {
    res.status(429).json({ errorCode: 'RATE_LIMIT_EXCEEDED' });
    return;
  }
  if (!(await requireGeminiBudget(res))) return;
  const b = (req.body || {}) as Record<string, unknown>;
  try {
    const out = await recommendLandAlternativesWithGemini({
      parcelName: String(b.parcelName || 'Land Parcel'),
      district: String(b.district || ''),
      state: String(b.state || 'Karnataka'),
      areaAcres: Number(b.areaAcres) || 1,
      soilType: String(b.soilType || 'Loam'),
      waterSource: String(b.waterSource || 'rainfed'),
      roadAccess: String(b.roadAccess || 'paved'),
      facilities: Array.isArray(b.facilities) ? (b.facilities as Array<{ name?: string; typeCode?: string; type?: string; distanceKm?: number }>) : [],
      soilGridsPh: typeof b.soilGridsPh === 'number' ? b.soilGridsPh : undefined,
      rainNext3DaysMm: typeof b.rainNext3DaysMm === 'number' ? b.rainNext3DaysMm : undefined,
      language: typeof b.language === 'string' ? b.language : 'en',
    });
    res.json({ ok: true, ...out });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    const status = (err as { status?: number })?.status;
    const isQuota = status === 429 || /429|RESOURCE_EXHAUSTED|quota/i.test(msg);
    res.status(isQuota ? 429 : 503).json({
      errorCode:
        msg === 'GEMINI_API_KEY_NOT_CONFIGURED'
          ? 'GEMINI_KEY_NOT_CONFIGURED'
          : isQuota
            ? 'AI_QUOTA_EXCEEDED'
            : 'AI_UPSTREAM_FAILED',
    });
  }
});

app.post('/api/ai/translate', verifyFirebaseBearer, async (req: AuthenticatedRequest, res) => {
  const allowed = await checkRateLimitPersistent(`tr:${req.authUser!.uid}`, 40);
  if (!allowed) {
    res.status(429).json({ errorCode: 'RATE_LIMIT_EXCEEDED' });
    return;
  }
  const body = validateSchema(schemas.translate, req.body, res);
  if (!body) return;
  if (!(await requireGeminiBudget(res))) return;
  const result = await translateAgriculturalText(
    body.text,
    body.fromLang || 'en',
    body.toLang || 'kn',
    body.dialectStyle
  );
  res.json(result);
});

app.post('/api/ai/translate-batch', verifyFirebaseBearer, async (req: AuthenticatedRequest, res) => {
  const allowed = await checkRateLimitPersistent(`trb:${req.authUser!.uid}`, 30);
  if (!allowed) {
    res.status(429).json({ errorCode: 'RATE_LIMIT_EXCEEDED' });
    return;
  }
  const body = validateSchema(schemas.translateBatch, req.body, res);
  if (!body) return;
  if (!(await requireGeminiBudget(res))) return;
  const result = await translateBatchWithGemini(body.items, body.toLang || 'kn', body.dialectStyle);
  res.json(result);
});

app.post('/api/ai/agreement-draft', verifyFirebaseBearer, async (req: AuthenticatedRequest, res) => {
  const allowed = await checkRateLimitPersistent(`draft:${req.authUser!.uid}`, 15);
  if (!allowed) {
    res.status(429).json({ errorCode: 'RATE_LIMIT_EXCEEDED' });
    return;
  }
  const body = validateSchema(schemas.agreementDraft, req.body, res);
  if (!body) return;
  if (!(await requireGeminiBudget(res))) return;
  const draft = await generateAgreementDraftWithGemini({
    parcelName: String(body.parcelName || 'Parcel'),
    areaAcres: Number(body.areaAcres) || 1,
    district: String(body.district || 'Mandya'),
    state: String(body.state || 'Karnataka'),
    arrangementType: String(body.arrangementType || 'crop_share'),
    amountPerAcreInr: Number(body.amountPerAcreInr) || 15000,
    durationMonths: Number(body.durationMonths) || 12,
    localLang: String(body.localLang || body.language || 'kn'),
    dialectStyle: body.dialectStyle,
  });
  res.json(draft);
});

app.post('/api/ai/tts', verifyFirebaseBearer, async (req: AuthenticatedRequest, res) => {
  const allowed = await checkRateLimitPersistent(`tts:${req.authUser!.uid}`, 35);
  if (!allowed) {
    res.status(429).json({ errorCode: 'RATE_LIMIT_EXCEEDED' });
    return;
  }
  const body = validateSchema(schemas.tts, req.body, res);
  if (!body) return;
  if (!(await requireGeminiBudget(res))) return;
  try {
    const audio = await generateTtsAudio(body.text, body.language || 'en');
    res.json(audio);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    const errorCode =
      msg === 'GEMINI_API_KEY_NOT_CONFIGURED'
        ? 'GEMINI_KEY_NOT_CONFIGURED'
        : msg === 'TTS_MODEL_NOT_AVAILABLE'
          ? 'TTS_MODEL_NOT_AVAILABLE'
          : 'TTS_UNAVAILABLE';
    res.status(503).json({
      errorCode,
      fallbackToBrowserSpeech: true,
    });
  }
});

app.post('/api/ai/transcribe', verifyFirebaseBearer, async (req: AuthenticatedRequest, res) => {
  const body = validateSchema(schemas.transcribe, req.body, res);
  if (!body) return;
  const allowed = await checkRateLimitPersistent(`stt:${req.authUser!.uid}`, 30);
  if (!allowed) {
    res.status(429).json({ errorCode: 'RATE_LIMIT_EXCEEDED' });
    return;
  }
  if (!(await requireGeminiBudget(res))) return;
  try {
    const out = await transcribeAudioWithGemini(
      body.audioBase64,
      body.mimeType || 'audio/webm',
      body.language || 'en'
    );
    res.json({ ok: true, ...out });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    const status = (err as { status?: number })?.status;
    const isQuota = status === 429 || /429|RESOURCE_EXHAUSTED|quota/i.test(msg);
    res.status(isQuota ? 429 : 503).json({
      errorCode:
        msg === 'GEMINI_API_KEY_NOT_CONFIGURED'
          ? 'GEMINI_KEY_NOT_CONFIGURED'
          : isQuota
            ? 'AI_QUOTA_EXCEEDED'
            : 'AI_UPSTREAM_FAILED',
    });
  }
});

// Ephemeral single-use Gemini Live API token for VanaMitra Voice Copilot
app.post('/api/voice/token', verifyFirebaseBearer, async (req: AuthenticatedRequest, res) => {
  const actorUid = req.authUser!.uid;
  const body = validateSchema(schemas.voiceToken, req.body || {}, res);
  if (!body) return;
  if (!(await checkRateLimitPersistent(`voice_token:${actorUid}`, 15))) {
    res.status(429).json({ errorCode: 'RATE_LIMIT_EXCEEDED' });
    return;
  }
  if (!(await checkVoiceDailyCapPersistent(`token:${actorUid}`, 60))) {
    res.status(429).json({ errorCode: 'VOICE_DAILY_CAP_REACHED' });
    return;
  }
  if (!(await requireGeminiBudget(res))) return;
  try {
    const tokenPayload = await mintVoiceLiveToken({
      language: body.language || 'en',
      dialectStyle: body.dialectStyle,
      mode: body.mode || 'farmer',
      screen: body.screen || 'home',
    });
    res.json(tokenPayload);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    res.status(503).json({
      errorCode:
        msg === 'GEMINI_API_KEY_NOT_CONFIGURED'
          ? 'GEMINI_KEY_NOT_CONFIGURED'
          : msg === 'LIVE_MODEL_NOT_AVAILABLE'
            ? 'LIVE_MODEL_NOT_AVAILABLE'
            : 'VOICE_TOKEN_FAILED',
    });
  }
});

// Fallback PTT audio / typed natural-language command turn with function calling
app.post('/api/voice/turn', verifyFirebaseBearer, async (req: AuthenticatedRequest, res) => {
  const actorUid = req.authUser!.uid;
  const body = validateSchema(schemas.voiceTurn, req.body, res);
  if (!body) return;
  if (!(await checkRateLimitPersistent(`voice_turn:${actorUid}`, 25))) {
    res.status(429).json({ errorCode: 'RATE_LIMIT_EXCEEDED' });
    return;
  }
  if (!(await checkVoiceDailyCapPersistent(`turn:${actorUid}`, 150))) {
    res.status(429).json({ errorCode: 'VOICE_DAILY_CAP_REACHED' });
    return;
  }
  const text = (body.text || '').trim();
  const audioBase64 = body.audioBase64 || '';
  if (!text && !audioBase64) {
    res.status(400).json({ errorCode: 'QUESTION_REQUIRED' });
    return;
  }
  if (!(await requireGeminiBudget(res))) return;
  try {
    const result = await runVoiceTurnFallback({
      text: text || undefined,
      audioBase64: audioBase64 || undefined,
      mimeType: body.mimeType,
      language: body.language || 'en',
      dialectStyle: body.dialectStyle,
      contextSnapshot: body.contextSnapshot,
      history: body.history,
    });
    res.json(result);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg === 'GEMINI_API_KEY_NOT_CONFIGURED') {
      res.status(200).json({
        replyText: '',
        functionCalls: [],
        fallbackReason: 'GEMINI_KEY_NOT_CONFIGURED',
      });
      return;
    }
    res.status(503).json({ errorCode: 'VOICE_TURN_FAILED' });
  }
});

// Deterministic land-matching endpoint (no LLM numbers invented)
app.post('/api/ai/match-land', verifyFirebaseBearer, (req: AuthenticatedRequest, res) => {
  const body = validateSchema(schemas.matchLand, req.body, res);
  if (!body) return;
  const query = String(body.requirement || '').toLowerCase();
  const language = body.language || 'en';
  const parcels: LandParcel[] =
    Array.isArray(body.parcels) && body.parcels.length > 0 ? (body.parcels as unknown as LandParcel[]) : DEMO_PARCELS;

  const matches = parcels
    .filter((p) => p.visibility !== 'private')
    .map((p) => {
      let score = 55;
      const reasonItems: Array<{ code: string; params: Record<string, string | number> }> = [];
      if (query.includes(p.district.toLowerCase()) || query.includes(p.state.toLowerCase())) {
        score += 22;
        reasonItems.push({
          code: 'MATCH_REGION',
          params: {
            district: localizeLocationName(p.district, language),
            state: localizeLocationName(p.state, language),
          },
        });
      }
      if (query.includes('plantation') || query.includes('agroforestry')) {
        if (p.areaAcres >= 4) {
          score += 15;
          reasonItems.push({ code: 'MATCH_PLANTATION_SCALE', params: { acres: p.areaAcres } });
        }
      }
      if (query.includes('black') && p.soilType.toLowerCase().includes('black')) {
        score += 12;
        reasonItems.push({ code: 'MATCH_BLACK_SOIL', params: {} });
      }
      if (query.includes('drip') || query.includes('irrigated')) {
        if (p.waterSource !== 'rainfed') {
          score += 10;
          reasonItems.push({ code: 'MATCH_WATER', params: { waterSource: p.waterSource } });
        }
      }
      if (reasonItems.length === 0) {
        reasonItems.push({
          code: 'MATCH_SUMMARY',
          params: {
            acres: p.areaAcres,
            soilType: p.soilType,
            district: localizeLocationName(p.district, language),
            visibility: p.visibility,
          },
        });
      }
      return {
        parcelId: p.id,
        name: p.name,
        district: p.district,
        state: p.state,
        areaAcres: p.areaAcres,
        visibility: p.visibility,
        matchScore: Math.min(96, score),
        reasonItems,
      };
    })
    .sort((a, b) => b.matchScore - a.matchScore);

  res.json({
    matches,
    noteCode: 'MATCH_LAND_PRIVACY_NOTE',
  });
});

// ============================================================================
// Company Verification & Frictionless Offer Endpoints (Guardian)
// ============================================================================
app.post('/api/company/verify-check', verifyFirebaseBearer, async (req: AuthenticatedRequest, res) => {
  const actorUid = req.authUser!.uid;
  const body = validateSchema(schemas.companyVerify, req.body, res);
  if (!body) return;
  const gstin = body.gstin || '';
  const cin = body.cinOrLlpin || '';
  const pan = body.pan || '';
  const email = body.businessEmail || '';
  const legalName = body.legalName || 'Unnamed Company';
  const entityType = body.entityType || 'Private Limited';
  const registeredAddress = body.registeredAddress || '';
  const signatoryPhone = body.signatoryPhone || '';
  const companyId = body.companyId || `comp_${actorUid}`;
  const fileBase64 = body.documentBase64;
  const textExtract = body.documentTextExtract;
  const mimeType = body.documentMimeType;
  const sanitizedDocs = (body.documents || []).map((d) => ({
    ...d,
    fileName: sanitizeUploadedFilename(d.fileName, 'document.pdf'),
  }));

  let docExtraction = null;
  if (fileBase64 || textExtract) {
    if (!(await requireGeminiBudget(res))) return;
    docExtraction = await verifyCompanyDocumentWithGemini({
      fileBase64,
      textExtract,
      mimeType,
      formData: { legalName, gstin, pan, cinOrLlpin: cin, registeredAddress },
    });
  }

  const outcome = runDeterministicCompanyChecks(
    {
      companyId,
      ownerUserId: actorUid,
      legalName,
      entityType,
      gstin,
      cinOrLlpin: cin,
      pan,
      businessEmail: email,
      signatoryPhone,
      signatoryPhoneOtpVerified: Boolean(body.signatoryPhoneOtpVerified),
      registeredAddress,
      documents: sanitizedDocs,
    },
    guardianStore.companies,
    docExtraction
  );

  const recordedLog = guardianStore.appendDecision(outcome.decisionLog);

  const legacyErrs: Array<{ code: string; params?: Record<string, string | number> }> = [];
  if (gstin.trim()) {
    const g = validateGSTIN(gstin);
    if (!g.valid && g.reasonCode) legacyErrs.push({ code: g.reasonCode, params: g.reasonParams });
  }
  if (cin.trim()) {
    const c = validateCIN(cin);
    if (!c.valid && c.reasonCode) legacyErrs.push({ code: c.reasonCode, params: c.reasonParams });
  }
  if (pan.trim()) {
    const p = validatePAN(pan);
    if (!p.valid && p.reasonCode) legacyErrs.push({ code: p.reasonCode, params: p.reasonParams });
  }
  const emailEval = assessBusinessEmail(email);
  if (!emailEval.validFormat) {
    legacyErrs.push({ code: 'INVALID_BUSINESS_EMAIL' });
  }

  res.status(outcome.duplicateBlocked ? 409 : 200).json({
    valid: outcome.trustTier === 'system_checked',
    trustTier: outcome.trustTier,
    verificationStatus: outcome.verificationStatus,
    checks: outcome.checks,
    duplicateBlocked: outcome.duplicateBlocked,
    domainEmailVerifiedEligible: outcome.domainEmailVerifiedBadge,
    registryDisclaimer: outcome.registryDisclaimer,
    decisionLog: recordedLog,
    errorItems: legacyErrs,
    officialLookupPortals: [
      { id: 'gst', url: 'https://services.gst.gov.in/services/searchtp' },
      { id: 'mca', url: 'https://www.mca.gov.in/' },
      { id: 'udyam', url: 'https://udyamregistration.gov.in/' },
    ],
  });
});

app.post('/api/company/verify-submit', verifyFirebaseBearer, async (req: AuthenticatedRequest, res) => {
  const ownerUserId = req.authUser!.uid;
  const body = validateSchema(schemas.companyVerify, req.body, res);
  if (!body) return;

  const legalName = String(body.legalName || '').trim();
  if (!legalName) {
    res.status(400).json({ errorCode: 'COMPANY_LEGAL_NAME_REQUIRED' });
    return;
  }

  const companyId =
    body.companyId && body.companyId.trim()
      ? body.companyId.trim()
      : `comp_${ownerUserId}`;
  const sanitizedDocs = (body.documents || []).map((d) => ({
    ...d,
    fileName: sanitizeUploadedFilename(d.fileName, 'document.pdf'),
  }));

  let docExtraction = null;
  if (body.documentBase64 || body.documentTextExtract) {
    if (!(await requireGeminiBudget(res))) return;
    docExtraction = await verifyCompanyDocumentWithGemini({
      fileBase64: body.documentBase64,
      textExtract: body.documentTextExtract,
      mimeType: body.documentMimeType,
      formData: {
        legalName,
        gstin: body.gstin,
        pan: body.pan,
        cinOrLlpin: body.cinOrLlpin,
        registeredAddress: body.registeredAddress,
      },
    });
  }

  const outcome = runDeterministicCompanyChecks(
    {
      companyId,
      ownerUserId,
      legalName,
      entityType: body.entityType || 'Private Limited',
      gstin: body.gstin,
      cinOrLlpin: body.cinOrLlpin,
      pan: body.pan,
      businessEmail: body.businessEmail,
      signatoryPhone: body.signatoryPhone,
      signatoryPhoneOtpVerified: Boolean(body.signatoryPhoneOtpVerified),
      registeredAddress: body.registeredAddress,
      documents: sanitizedDocs,
    },
    guardianStore.companies,
    docExtraction
  );

  const decisionLog = guardianStore.appendDecision(outcome.decisionLog);
  const now = new Date().toISOString();
  const existingCompany = guardianStore.companies.find(
    (c) => c.id === companyId || c.ownerUserId === ownerUserId
  );
  const updatedRecord: CompanyRecord = sanitizeForDatabase({
    id: companyId,
    ownerUserId,
    legalName,
    tradeName: existingCompany?.tradeName || legalName,
    entityType: String(body.entityType || existingCompany?.entityType || 'Private Limited'),
    cinOrLlpin: typeof body.cinOrLlpin === 'string' ? body.cinOrLlpin.trim().toUpperCase() : '',
    gstin: typeof body.gstin === 'string' ? body.gstin.trim().toUpperCase() : '',
    pan: typeof body.pan === 'string' ? body.pan.trim().toUpperCase() : '',
    registeredAddress: String(body.registeredAddress || existingCompany?.registeredAddress || ''),
    businessEmail: String(body.businessEmail || existingCompany?.businessEmail || ''),
    domainEmailVerified: outcome.domainEmailVerifiedBadge,
    signatoryName: String(body.signatoryName || existingCompany?.signatoryName || legalName),
    signatoryDesignation: existingCompany?.signatoryDesignation || 'Authorized Signatory',
    signatoryPhone: String(body.signatoryPhone || existingCompany?.signatoryPhone || ''),
    signatoryPhoneOtpVerified: Boolean(body.signatoryPhoneOtpVerified),
    operatingRegions: existingCompany?.operatingRegions || [],
    activities: existingCompany?.activities || ['contract_farming', 'produce_procurement'],
    cropsOfInterest: existingCompany?.cropsOfInterest || [],
    acreageRange: existingCompany?.acreageRange || '10-100 acres',
    budgetRangeInr: existingCompany?.budgetRangeInr || 'On request',
    trustTier: outcome.trustTier,
    verificationStatus: outcome.verificationStatus,
    checks: outcome.checks,
    registryDisclaimer: outcome.registryDisclaimer,
    documents: sanitizedDocs.length > 0 ? sanitizedDocs : existingCompany?.documents || [],
    createdAt: existingCompany?.createdAt || now,
    updatedAt: now,
  });

  if (!outcome.duplicateBlocked) {
    guardianStore.saveCompany(updatedRecord);
  }

  res.status(outcome.duplicateBlocked ? 409 : 200).json({
    ok: !outcome.duplicateBlocked,
    company: updatedRecord,
    trustTier: outcome.trustTier,
    checks: outcome.checks,
    duplicateBlocked: outcome.duplicateBlocked,
    registryDisclaimer: outcome.registryDisclaimer,
    decisionLog,
  });
});

// Company bid submission: immediate for registered companies (with Unverified warning), or Documents Checked badge
app.post('/api/bids/submit', verifyFirebaseBearer, async (req: AuthenticatedRequest, res) => {
  const actorUid = req.authUser!.uid;
  const body = validateSchema(schemas.bidSubmit, req.body, res);
  if (!body) return;

  const companyId = body.companyId || `comp_${actorUid}`;
  const company =
    guardianStore.companies.find((c) => c.id === companyId || c.ownerUserId === actorUid) ||
    ({
      id: companyId,
      ownerUserId: actorUid,
      legalName: typeof body.companyLegalName === 'string' ? body.companyLegalName : 'Registered Company',
      tradeName: typeof body.companyLegalName === 'string' ? body.companyLegalName : 'Registered Company',
      entityType: 'Private Limited',
      domainEmailVerified: false,
      signatoryPhone: typeof body.contactPhone === 'string' ? body.contactPhone : req.authUser?.phoneNumber || '',
      businessEmail: typeof body.contactEmail === 'string' ? body.contactEmail : req.authUser?.email || '',
      trustTier: 'registered',
      verificationStatus: 'not_submitted',
      signatoryName: 'Representative',
      signatoryDesignation: 'Authorized Signatory',
      registeredAddress: '',
      operatingRegions: [],
      activities: ['contract_farming'],
      cropsOfInterest: [],
      acreageRange: '1-100 acres',
      budgetRangeInr: 'On request',
      documents: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    } satisfies CompanyRecord);

  const activeBidCount =
    typeof body.activeBidCount === 'number'
      ? body.activeBidCount
      : guardianStore.activeBidsByCompany.get(company.id) || 0;

  if (!(await checkRateLimitPersistent(`bid:${company.id}`, 10))) {
    res.status(429).json({ errorCode: 'BID_RATE_LIMIT_EXCEEDED' });
    return;
  }

  const perms = evaluateCompanyPermissions(company, activeBidCount);
  if (!perms.canSubmitBids) {
    res.status(403).json({
      errorCode: 'COMPANY_PROFILE_CONTACT_REQUIRED',
      trustTier: perms.trustTier,
    });
    return;
  }

  guardianStore.activeBidsByCompany.set(company.id, activeBidCount + 1);
  const log = guardianStore.appendDecision({
    targetType: 'bid',
    targetId: `${companyId}_${String(body.parcelId || 'unknown')}`,
    actorId: 'guardian_trust',
    decision: 'allowed',
    ruleId: perms.trustTier === 'system_checked' ? 'BID_SYSTEM_CHECKED_ALLOWED' : 'BID_UNVERIFIED_ALLOWED_WITH_WARNING',
    reason: `Bid permitted under ${perms.trustTier} tier with warning: "${perms.bidDisclaimerBadge}". Exact parcel coordinates remain hidden until landowner accepts.`,
    reasonCode: 'BID_ALLOWED_WITH_WARNING',
    inputSummary: `company=${companyId}, tier=${perms.trustTier}`,
    modelId: 'deterministic_rules_v1',
    reversible: true,
  });

  res.status(201).json({
    ok: true,
    bidderTrustTier: perms.trustTier,
    verificationDisclaimer: perms.bidDisclaimerBadge,
    decisionLog: log,
  });
});

// Explicit landowner risk acceptance before revealing contact/exact parcel coordinates
app.post('/api/deals/accept-risk', verifyFirebaseBearer, (req: AuthenticatedRequest, res) => {
  const actorUid = req.authUser!.uid;
  const body = validateSchema(schemas.acceptRisk, req.body, res);
  if (!body) return;
  const bidId = body.bidId;
  const now = new Date().toISOString();
  guardianStore.recordRiskAccepted(bidId, actorUid);
  const log = guardianStore.appendDecision({
    targetType: 'bid',
    targetId: bidId,
    actorId: actorUid,
    decision: 'allowed',
    ruleId: 'OWNER_EXPLICIT_RISK_ACCEPTANCE',
    reason: 'Landowner explicitly acknowledged verification warning before revealing exact parcel details / contact.',
    reasonCode: 'OWNER_ACCEPTED_UNVERIFIED_RISK',
    inputSummary: `bid=${bidId}, owner=${actorUid}`,
    modelId: 'deterministic_rules_v1',
    reversible: true,
    timestamp: now,
  });
  res.json({ ok: true, bidId, acceptedAt: now, decisionLog: log });
});

// Freeze deal into dispute state & generate identical evidence pack for both parties
app.post('/api/deals/:dealId/dispute', verifyFirebaseBearer, (req: AuthenticatedRequest, res) => {
  const actorUid = req.authUser!.uid;
  const body = validateSchema(schemas.disputeDeal, req.body, res);
  if (!body) return;
  const deal = body.deal as unknown as PartnershipDeal;
  if (!deal || !deal.id) {
    res.status(400).json({ errorCode: 'DEAL_OBJECT_REQUIRED' });
    return;
  }

  const { evidencePack, decisionLog } = buildDisputeEvidencePack(deal, actorUid);
  guardianStore.appendDecision(decisionLog);

  res.json({
    ok: true,
    frozen: true,
    state: 'disputed',
    evidencePack,
    decisionLog,
  });
});

// Automated Moderation (listings, produce, interests, messages)
app.post('/api/moderation/check', verifyFirebaseBearer, async (req: AuthenticatedRequest, res) => {
  const actorId = req.authUser!.uid;
  const body = validateSchema(schemas.moderationCheck, req.body, res);
  if (!body) return;
  const targetType = body.targetType || 'message';
  const targetId = body.targetId || `${targetType}_${Date.now()}`;
  const text = body.text;

  const priorStrikes = guardianStore.strikesByActor.get(actorId) || 0;
  const budget = await consumeDailyGeminiBudget();
  const geminiClassifier = budget.allowed ? await classifyContentSafetyWithGemini(targetType, text) : null;
  const { assessment, decisionLog } = moderateContentDeterministic(
    targetType,
    text,
    priorStrikes,
    geminiClassifier
  );

  guardianStore.recordStrike(actorId, assessment.strikeCount);
  const recordedLog = guardianStore.appendDecision({
    ...decisionLog,
    targetId,
  });

  res.json({
    ok: true,
    assessment,
    decisionLog: recordedLog,
  });
});

// Independent user reports -> auto-suspend listing ONLY (or downgrade company tier)
app.post('/api/reports/submit', verifyFirebaseBearer, (req: AuthenticatedRequest, res) => {
  const actorUid = req.authUser!.uid;
  const body = validateSchema(schemas.reportSubmit, req.body, res);
  if (!body) return;

  const targetType = body.targetType || 'produce_listing';
  const targetId = body.targetId;

  const key = `${targetType}:${targetId}`;
  const set = guardianStore.reportsByTarget.get(key) || new Set<string>();
  set.add(actorUid);
  guardianStore.reportsByTarget.set(key, set);

  if (targetType === 'company') {
    const company = guardianStore.companies.find((c) => c.id === targetId);
    if (company) {
      const outcome = applyCompanyReportDowngrade(company, set.size, 3);
      guardianStore.saveCompany(outcome.updatedCompany);
      const log = guardianStore.appendDecision(outcome.decisionLog);
      res.json({ ok: true, ...outcome, decisionLog: log });
      return;
    }
  }

  const outcome = processIndependentReports(
    targetType === 'parcel' || targetType === 'land_interest' || targetType === 'message'
      ? targetType
      : 'produce_listing',
    targetId,
    Array.from(set),
    3
  );
  const log = guardianStore.appendDecision(outcome.decisionLog);
  res.json({ ok: true, ...outcome, decisionLog: log });
});

app.get('/api/governance/why/:targetType/:targetId', verifyFirebaseBearer, (req, res) => {
  const { targetType, targetId } = req.params;
  const matchingDecisions = guardianStore.decisions.filter(
    (d) => d.targetType === targetType && d.targetId === targetId
  );
  res.json({
    targetType,
    targetId,
    decisions: matchingDecisions,
  });
});

// Expert Ticket Automated Grounded Answer & Risk Triage
app.post('/api/expert-tickets/auto', verifyFirebaseBearer, async (req: AuthenticatedRequest, res) => {
  if (!(await checkRateLimitPersistent(`ticket:${req.authUser!.uid}`, 15))) {
    res.status(429).json({ errorCode: 'RATE_LIMIT_EXCEEDED' });
    return;
  }
  const body = validateSchema(schemas.expertTicketAuto, req.body, res);
  if (!body) return;
  if (!(await requireGeminiBudget(res))) return;
  const topic = body.topic;
  const details = body.details;
  const language = body.language || 'en';
  const ticketId = body.ticketId || `exp_${Date.now()}`;

  const triage = triageExpertTicketDeterministic(topic, details);
  const aiResult = await autoAnswerExpertTicketWithGemini({
    topic,
    details,
    language,
    highRisk: triage.highRisk,
    helplineInfo: triage.helplineInfo,
  });

  const requiresKvkHelpline = triage.requiresKvkHelpline || aiResult.confidence === 'low';
  const decisionLog = guardianStore.appendDecision({
    targetType: 'expert_ticket',
    targetId: ticketId,
    actorId: 'guardian_agronomy',
    decision: requiresKvkHelpline ? 'needs_review' : 'auto_answered',
    ruleId: triage.ruleId,
    reason: requiresKvkHelpline
      ? `High-risk or low-confidence ticket (${triage.riskCategory}); provided helpline/KVK escalation info.`
      : 'Provided Search-grounded agronomy summary with official sources.',
    reasonCode: requiresKvkHelpline ? 'TICKET_KVK_HELPLINE_ADVISED' : 'TICKET_AUTO_ANSWERED',
    inputSummary: topic.slice(0, 120),
    modelId: aiResult.modelId,
    reversible: true,
  });

  res.json({
    ok: true,
    ticketId,
    status: requiresKvkHelpline ? 'needs_review' : 'answered',
    autoAnswer: aiResult.answer,
    autoAnswerSources: aiResult.sources,
    confidence: aiResult.confidence,
    riskCategory: triage.riskCategory,
    requiresKvkHelpline,
    helplineInfo: triage.helplineInfo,
    decisionLog,
  });
});

// ============================================================================
// Company -> Owner Inbox ("Contact VanaMitra") & System Owner Replies (Phase 6)
// ============================================================================
app.post('/api/owner-inbox', verifyFirebaseBearer, async (req: AuthenticatedRequest, res) => {
  const actorUid = req.authUser!.uid;
  if (!(await checkRateLimitPersistent(`inbox:${actorUid}`, 10))) {
    res.status(429).json({ errorCode: 'RATE_LIMIT_EXCEEDED' });
    return;
  }
  const body = validateSchema(schemas.ownerInboxPost, req.body, res);
  if (!body) return;
  const subject = body.subject;
  const message = body.message;

  const senderName = (body.senderName || req.authUser?.email || 'Company Representative').slice(0, 120);
  const companyName = body.companyName;
  const companyId = body.companyId;
  const contactEmail = body.contactEmail || req.authUser?.email;
  const preferredLanguage = body.preferredLanguage || 'en';

  const budget = await consumeDailyGeminiBudget();
  const aiDraft = budget.allowed
    ? await draftOwnerInboxReplyWithGemini({
        senderName,
        companyName,
        subject,
        message,
        preferredLanguage,
      })
    : {
        summary: `${subject} — ${message.slice(0, 140)}`,
        draftReplies: {
          en: 'Thank you for contacting VanaMitra. We have received your message and will respond shortly.',
        },
      };

  const saved = await addOwnerInboxMessage({
    senderUid: actorUid,
    senderName,
    companyId,
    companyName,
    contactEmail,
    subject,
    message,
    preferredLanguage,
    aiSummary: aiDraft.summary,
    draftReplies: aiDraft.draftReplies,
  });

  res.status(201).json({ ok: true, item: saved });
});

app.get('/api/owner-inbox/mine', verifyFirebaseBearer, async (req: AuthenticatedRequest, res) => {
  const uid = req.authUser!.uid;
  const all = await listOwnerInboxMessages();
  res.json({ items: all.filter((m) => m.senderUid === uid) });
});

app.get('/api/owner-inbox', verifyFirebaseBearer, async (req: AuthenticatedRequest, res) => {
  if (!req.authUser?.isOwner) {
    res.status(403).json({ errorCode: 'OWNER_ACCESS_REQUIRED' });
    return;
  }
  const items = await listOwnerInboxMessages();
  res.json({
    items,
    emailConfigured: Boolean(
      ((process.env.EMAIL_SMTP_USER || '').trim() && (process.env.EMAIL_SMTP_APP_PASSWORD || '').trim()) ||
        (process.env.RESEND_API_KEY || '').trim()
    ),
    resendConfigured: Boolean((process.env.RESEND_API_KEY || '').trim()),
    ownerEmails: getConfiguredOwnerEmails(),
  });
});

app.post('/api/owner-inbox/:id/reply', verifyFirebaseBearer, async (req: AuthenticatedRequest, res) => {
  if (!req.authUser?.isOwner) {
    res.status(403).json({ errorCode: 'OWNER_ACCESS_REQUIRED' });
    return;
  }
  const body = validateSchema(schemas.ownerInboxReply, req.body, res);
  if (!body) return;
  const replyText = body.replyText;
  const all = await listOwnerInboxMessages();
  const target = all.find((m) => m.id === req.params.id);
  if (!target) {
    res.status(404).json({ errorCode: 'INBOX_MESSAGE_NOT_FOUND' });
    return;
  }

  let sentViaEmail = false;
  if (target.contactEmail) {
    const mail = await sendOwnerEmailIfConfigured({
      to: [target.contactEmail],
      subject: `Re: ${target.subject} [VanaMitra]`,
      text: replyText,
    });
    sentViaEmail = mail.sent;
  }

  const updated = await updateOwnerInboxMessage(target.id, {
    status: 'replied',
    sentReplyText: replyText,
    sentViaEmail,
    repliedAt: new Date().toISOString(),
  });

  res.json({ ok: true, item: updated, sentViaEmail });
});

app.post('/api/owner-inbox/:id/dismiss', verifyFirebaseBearer, async (req: AuthenticatedRequest, res) => {
  if (!req.authUser?.isOwner) {
    res.status(403).json({ errorCode: 'OWNER_ACCESS_REQUIRED' });
    return;
  }
  const updated = await updateOwnerInboxMessage(req.params.id, { status: 'dismissed' });
  if (!updated) {
    res.status(404).json({ errorCode: 'INBOX_MESSAGE_NOT_FOUND' });
    return;
  }
  res.json({ ok: true, item: updated });
});

// ============================================================================
// Scheduled Jobs (/api/jobs/*) protected by Cloud Scheduler OIDC or JOB_SECRET
// ============================================================================
async function requireScheduledJobAuth(req: express.Request, res: express.Response): Promise<boolean> {
  const auth = await isAuthorizedScheduledJobRequest(req.headers);
  if (!auth.authorized) {
    res.status(401).json({
      errorCode: 'INVALID_OR_MISSING_JOB_AUTH',
      message: 'Supply Cloud Scheduler OIDC Bearer token or X-Job-Secret.',
    });
    return false;
  }
  return true;
}

app.post('/api/jobs/mandi-sync', async (req, res) => {
  if (!(await requireScheduledJobAuth(req, res))) return;
  const startedAt = new Date().toISOString();
  const states = Array.isArray(req.body?.states)
    ? req.body.states.map(String).slice(0, 6)
    : ['Karnataka', 'Maharashtra', 'Telangana'];
  const result = await syncMandiPricesToStore(states);
  const run = guardianStore.appendJobRun({
    jobName: 'mandi_sync',
    triggeredBy: 'scheduler',
    status: 'completed',
    itemsProcessed: result.totalRecords,
    summary: `Synced ${result.totalRecords} mandi snapshot(s) across ${result.statesSynced} state(s).`,
    startedAt,
    completedAt: result.syncedAt,
    modelId: 'agmarknet_sync_v1',
  });
  res.json({ ok: true, run, ...result });
});

app.post('/api/jobs/knowledge-check', async (req, res) => {
  if (!(await requireScheduledJobAuth(req, res))) return;
  const startedAt = new Date().toISOString();
  const limit = Math.min(12, Math.max(1, Number(req.body?.limit) || 4));
  let processed = 0;
  let autoCheckedCount = 0;
  let needsReviewCount = 0;

  for (let i = 0; i < guardianStore.crops.length && i < limit; i++) {
    const crop = guardianStore.crops[i];
    const check = await verifyCropGuideWithSearchGrounding(crop);
    guardianStore.crops[i] = {
      ...crop,
      trustTier: check.trustTier === 'auto_checked' ? 'auto_checked' : 'needs_review',
      verificationStatus: check.trustTier === 'auto_checked' ? 'auto_checked' : 'needs_review',
      sourceUrls: check.sourceUrls,
      lastCheckedAt: check.lastCheckedAt,
      reviewReason: check.notes,
    };
    processed++;
    if (check.trustTier === 'auto_checked') autoCheckedCount++;
    else needsReviewCount++;

    guardianStore.appendDecision({
      targetType: 'crop_knowledge',
      targetId: crop.id,
      actorId: 'job_knowledge_check',
      decision: check.trustTier === 'auto_checked' ? 'auto_checked' : 'needs_review',
      ruleId: 'JOB_ICAR_SEARCH_GROUNDING',
      reason: check.notes,
      reasonCode: check.trustTier === 'auto_checked' ? 'CROP_AUTO_CHECKED' : 'CROP_NEEDS_REVIEW',
      inputSummary: `${crop.nameEn} (${crop.id})`,
      modelId: check.modelId,
      reversible: true,
    });
  }

  const run = guardianStore.appendJobRun({
    jobName: 'knowledge_check',
    triggeredBy: 'scheduler',
    status: 'completed',
    startedAt,
    completedAt: new Date().toISOString(),
    summary: `Checked ${processed} crop guides: ${autoCheckedCount} auto_checked, ${needsReviewCount} needs_review.`,
    itemsProcessed: processed,
    modelId: 'gemini_search_grounding',
  });
  res.json({ ok: true, run, crops: guardianStore.crops.slice(0, limit) });
});

app.post('/api/jobs/schemes-freshness', async (req, res) => {
  if (!(await requireScheduledJobAuth(req, res))) return;
  const startedAt = new Date().toISOString();
  const audit = await verifySchemesAndMspWithSearchGrounding(guardianStore.schemes, guardianStore.mspTable);

  guardianStore.appendDecision({
    targetType: 'scheme',
    targetId: 'all_schemes_msp',
    actorId: 'job_schemes_freshness',
    decision: 'auto_checked',
    ruleId: 'JOB_SCHEMES_MSP_30D_FRESHNESS',
    reason: audit.summary,
    reasonCode: 'SCHEMES_FRESHNESS_EVALUATED',
    inputSummary: `schemes=${audit.schemesChecked}, msp=${audit.mspChecked}`,
    modelId: audit.modelId,
    reversible: true,
  });

  const run = guardianStore.appendJobRun({
    jobName: 'schemes_freshness',
    triggeredBy: 'scheduler',
    status: 'completed',
    startedAt,
    completedAt: new Date().toISOString(),
    summary: audit.summary,
    itemsProcessed: audit.schemesChecked + audit.mspChecked,
    modelId: audit.modelId,
  });
  res.json({ ok: true, run, audit });
});

app.post('/api/jobs/data-health', async (req, res) => {
  if (!(await requireScheduledJobAuth(req, res))) return;
  const startedAt = new Date().toISOString();
  const healthResult = await runDataHealthCheckJob();
  const health = healthResult.sources;
  const degraded = health.filter((s) => s.status !== 'live');

  guardianStore.appendDecision({
    targetType: 'system',
    targetId: 'external_connectors',
    actorId: 'job_data_health',
    decision: degraded.length > 0 ? 'degraded' : 'allowed',
    ruleId: 'JOB_CONNECTOR_HEALTH_CHECK',
    reason:
      degraded.length > 0
        ? `${degraded.length} external data source(s) reported cached/sample/error state.`
        : 'All external data sources responded within live health threshold.',
    reasonCode: degraded.length > 0 ? 'DATA_SOURCE_DEGRADED' : 'DATA_SOURCES_HEALTHY',
    inputSummary: health.map((h) => `${h.id}:${h.status}`).join(', '),
    modelId: 'deterministic_health_probe_v1',
    reversible: true,
  });

  const run = guardianStore.appendJobRun({
    jobName: 'data_health',
    triggeredBy: 'scheduler',
    status: degraded.length > 0 ? 'partial' : 'completed',
    startedAt,
    completedAt: new Date().toISOString(),
    summary: `${health.length - degraded.length}/${health.length} external connectors healthy.`,
    itemsProcessed: health.length,
    modelId: 'deterministic_health_probe_v1',
  });
  res.json({ ok: true, run, sources: health });
});

app.post('/api/jobs/owner-digest', async (req, res) => {
  if (!(await requireScheduledJobAuth(req, res))) return;
  const startedAt = new Date().toISOString();
  const inbox = await listOwnerInboxMessages();
  const unreadCount = inbox.filter((m) => m.status === 'unread').length;
  const models = getModelHealthSummary();
  const storeHealth = getSharedStoreHealth();
  const voiceUsage = getVoiceUsageSummary();
  const sources = listDataSourceHealth();
  const digestText = [
    `VanaMitra Daily System Owner Digest (${startedAt.slice(0, 10)})`,
    `- Unread Company Inbox messages: ${unreadCount}`,
    `- Suspended targets: ${guardianStore.suspendedTargets.size}`,
    `- Voice calls today: ${voiceUsage.totalVoiceCallsToday} (${voiceUsage.activeUsersToday} users)`,
    `- AI Models: primary=${models.primaryText}, tts=${models.ttsModel || 'browser-fallback'}, live=${models.liveModel || 'ptt-fallback'}`,
    `- Shared Store: ${storeHealth.backend}${storeHealth.warning ? ` (${storeHealth.warning})` : ''}`,
    `- Data Connectors: ${sources.map((s) => `${s.id}=${s.freshnessBadge}`).join(', ')}`,
  ].join('\n');

  // Phase 6.2: Send daily digest email to the OWNER ONLY when something needs a decision
  const mailResult =
    unreadCount > 0
      ? await sendOwnerEmailIfConfigured({
          to: getConfiguredOwnerEmails(),
          subject: `[VanaMitra Digest] ${unreadCount} item(s) need your decision`,
          text: digestText,
        })
      : { sent: false, reason: 'NO_DECISIONS_PENDING' };

  const run = guardianStore.appendJobRun({
    jobName: 'owner_digest',
    triggeredBy: 'scheduler',
    status: 'completed',
    startedAt,
    completedAt: new Date().toISOString(),
    summary: `Digest prepared (${unreadCount} unread). Email sent=${mailResult.sent}${mailResult.reason ? ` (${mailResult.reason})` : ''}.`,
    itemsProcessed: inbox.length,
    modelId: 'owner_digest_v1',
  });
  res.json({ ok: true, run, mailResult, digestText });
});

// ============================================================================
// System Console (/system — Owner-Only Read-Only Observability + Emergency Control)
// ============================================================================
app.get('/api/governance/summary', verifyFirebaseBearer, async (req: AuthenticatedRequest, res) => {
  if (!req.authUser?.isOwner) {
    res.status(403).json({ errorCode: 'OWNER_ACCESS_REQUIRED' });
    return;
  }
  const inboxMessages = await listOwnerInboxMessages();
  res.json({
    tierCounts: guardianStore.getTierCounts(),
    decisions: guardianStore.decisions.slice(0, 100),
    jobRuns: guardianStore.jobRuns.slice(0, 40),
    dataSources: listDataSourceHealth(),
    aiModels: getModelHealthSummary(),
    sharedStore: getSharedStoreHealth(),
    voiceUsage: getVoiceUsageSummary(),
    aiBudgetGuard: getAiBudgetGuardState(),
    ownerInbox: inboxMessages,
    emailConfigured: Boolean(
      ((process.env.EMAIL_SMTP_USER || '').trim() && (process.env.EMAIL_SMTP_APP_PASSWORD || '').trim()) ||
        (process.env.RESEND_API_KEY || '').trim()
    ),
    resendConfigured: Boolean((process.env.RESEND_API_KEY || '').trim()),
    suspendedTargets: Array.from(guardianStore.suspendedTargets.values()),
    registryDisclaimer: REGISTRY_DISCLAIMER_TEXT,
  });
});

app.post('/api/governance/ai-kill-switch', verifyFirebaseBearer, async (req: AuthenticatedRequest, res) => {
  if (!req.authUser?.isOwner) {
    res.status(403).json({ errorCode: 'OWNER_ACCESS_REQUIRED' });
    return;
  }
  const body = validateSchema(schemas.aiKillSwitch, req.body, res);
  if (!body) return;
  const updated = await setAiKillSwitch({
    engaged: body.engaged,
    reason: body.reason,
    dailyCap: body.dailyCap,
  });
  const decisionLog = guardianStore.appendDecision({
    targetType: 'system',
    targetId: 'ai_budget_guard',
    actorId: req.authUser.uid,
    decision: body.engaged ? 'suspended' : 'restored',
    ruleId: 'OWNER_AI_KILL_SWITCH',
    reason: body.engaged
      ? `AI endpoints paused by System Owner: ${body.reason || 'Manual kill-switch'}`
      : 'AI endpoints resumed by System Owner.',
    reasonCode: body.engaged ? 'AI_KILL_SWITCH_ENGAGED' : 'AI_KILL_SWITCH_RELEASED',
    inputSummary: `dailyCap=${updated.dailyCap}, callsToday=${updated.callsToday}`,
    modelId: 'owner_budget_guard',
    reversible: true,
  });
  res.json({ ok: true, aiBudgetGuard: updated, decisionLog });
});

app.post('/api/governance/emergency', verifyFirebaseBearer, (req: AuthenticatedRequest, res) => {
  if (!req.authUser?.isOwner) {
    res.status(403).json({ errorCode: 'OWNER_ACCESS_REQUIRED' });
    return;
  }
  const body = validateSchema(schemas.governanceEmergency, req.body, res);
  if (!body) return;
  const action = body.action;
  const targetType = body.targetType;
  const targetId = body.targetId;
  const reason = body.reason;
  const typedConfirmation = body.typedConfirmation;
  const expectedPhrase = `${action.toUpperCase()} ${targetId}`;

  if (typedConfirmation !== expectedPhrase) {
    res.status(400).json({
      errorCode: 'EMERGENCY_CONFIRMATION_MISMATCH',
      expectedPhrase,
    });
    return;
  }

  const decisionLog = guardianStore.appendDecision({
    targetType,
    targetId,
    actorId: req.authUser.uid,
    decision: action === 'suspend' ? 'suspended' : 'restored',
    ruleId: 'OWNER_EMERGENCY_OVERRIDE',
    reason: `Emergency ${action} by System Owner: ${reason}`,
    reasonCode: action === 'suspend' ? 'OWNER_EMERGENCY_SUSPEND' : 'OWNER_EMERGENCY_RESTORE',
    inputSummary: `${targetType}:${targetId}`,
    modelId: 'owner_emergency_console',
    reversible: true,
  });

  const record = {
    targetType,
    targetId,
    suspended: action === 'suspend',
    reason,
    actorId: req.authUser.uid,
    decisionId: decisionLog.id,
    updatedAt: decisionLog.timestamp,
  };
  guardianStore.setSuspendedTarget(record);

  res.json({ ok: true, record, decisionLog });
});

// Server-side Trust Signal Computation
app.post('/api/trust/compute', verifyFirebaseBearer, (req, res) => {
  const body = validateSchema(schemas.trustCompute, req.body, res);
  if (!body) return;
  const entityId = body.entityId;
  const entityType = body.entityType || 'company';
  const signal = computeTrustSignal(entityId, entityType, {
    completedDeals: body.completedDeals || 0,
    totalStartedDeals: body.totalStartedDeals || 0,
    onTimePayments: body.onTimePayments || 0,
    totalPayments: body.totalPayments || 0,
    openDisputes: body.openDisputes || 0,
    verifiedBadge: Boolean(body.verifiedBadge),
    domainEmailVerifiedBadge: Boolean(body.domainEmailVerifiedBadge),
  });
  res.json(sanitizeForDatabase(signal));
});

app.get('/api/schemes', (_req, res) => {
  res.json({
    schemes: guardianStore.schemes,
    mspTable: guardianStore.mspTable,
    checkedAt: new Date().toISOString(),
  });
});

async function startServer() {
  await Promise.all([initializeAiModels(), initSharedStore()]);
  await Promise.all([hydrateAiBudgetGuard(), guardianStore.hydrateFromStore()]);

  // Refresh schemes & MSP freshness on boot (non-blocking) and every 12 hours
  const refreshSchemesSafe = () => {
    if (!process.env.GEMINI_API_KEY) return;
    verifySchemesAndMspWithSearchGrounding(guardianStore.schemes, guardianStore.mspTable).catch(() => {});
  };
  setTimeout(refreshSchemesSafe, 5000);
  setInterval(refreshSchemesSafe, 12 * 60 * 60 * 1000).unref();

  const isProd = process.env.NODE_ENV === 'production' || process.argv.includes('--prod');
  const httpServer = http.createServer(app);
  const voiceWss = new WebSocketServer({ noServer: true });

  httpServer.on('upgrade', (request, socket, head) => {
    const urlStr = request.url || '/';
    let pathname = '/';
    let searchParams = new URLSearchParams();
    try {
      const parsed = new URL(urlStr, 'http://localhost');
      pathname = parsed.pathname;
      searchParams = parsed.searchParams;
    } catch {
      return;
    }

    if (pathname !== '/api/voice/live') {
      return;
    }

    voiceWss.handleUpgrade(request, socket, head, async (ws) => {
      const authHeader =
        typeof request.headers.authorization === 'string' && request.headers.authorization.startsWith('Bearer ')
          ? request.headers.authorization.slice(7).trim()
          : '';
      const token = (searchParams.get('token') || authHeader).trim();
      const verified = await verifyIdTokenStrict(token);

      if (!verified) {
        ws.send(JSON.stringify({ type: 'error', errorCode: 'AUTH_REQUIRED_FOR_MODE' }));
        ws.close();
        return;
      }

      const language = searchParams.get('language') || 'en';
      const dialectStyle = searchParams.get('dialectStyle') || undefined;
      const mode = searchParams.get('mode') || 'farmer';
      const screen = searchParams.get('screen') || 'home';

      if (!(await checkVoiceDailyCapPersistent(`ws:${verified.uid}`, 80))) {
        ws.send(JSON.stringify({ type: 'error', errorCode: 'VOICE_DAILY_CAP_REACHED' }));
        ws.close();
        return;
      }

      let liveSession: Awaited<ReturnType<typeof openServerVoiceLiveSession>> | null = null;
      let wsClosed = false;
      const pendingState: {
        contextUpdate: { contextSnapshot: Record<string, unknown>; language?: string } | null;
      } = { contextUpdate: null };
      const pendingMessages: Array<Record<string, unknown>> = [];
      const safeSend = (payload: Record<string, unknown>) => {
        if (ws.readyState === ws.OPEN) {
          ws.send(JSON.stringify(payload));
        }
      };

      const dispatchClientMessage = (msg: {
        type?: string;
        data?: string;
        text?: string;
        language?: string;
        contextSnapshot?: Record<string, unknown>;
        functionResponses?: Array<{ id?: string; name: string; response: Record<string, unknown> }>;
      }) => {
        if (!liveSession) return;
        if (msg.type === 'audio' && msg.data) {
          liveSession.sendAudioChunk(msg.data);
        } else if (msg.type === 'text' && msg.text) {
          liveSession.sendTextTurn(msg.text);
        } else if (msg.type === 'toolResponse' && Array.isArray(msg.functionResponses)) {
          liveSession.sendToolResponses(msg.functionResponses);
        } else if (msg.type === 'contextUpdate' && msg.contextSnapshot) {
          liveSession.updateContext(msg.contextSnapshot, msg.language);
        }
      };

      ws.on('message', (raw) => {
        try {
          const msg = JSON.parse(raw.toString()) as Record<string, unknown>;
          if (!liveSession) {
            if (msg.type === 'contextUpdate' && msg.contextSnapshot && typeof msg.contextSnapshot === 'object') {
              pendingState.contextUpdate = {
                contextSnapshot: msg.contextSnapshot as Record<string, unknown>,
                language: typeof msg.language === 'string' ? msg.language : undefined,
              };
            } else if (pendingMessages.length < 40) {
              pendingMessages.push(msg);
            }
            return;
          }
          dispatchClientMessage(msg as Parameters<typeof dispatchClientMessage>[0]);
        } catch {
          // ignore malformed frames
        }
      });

      ws.on('close', () => {
        wsClosed = true;
        pendingState.contextUpdate = null;
        pendingMessages.length = 0;
        liveSession?.close();
        liveSession = null;
      });

      try {
        const session = await openServerVoiceLiveSession({
          language,
          dialectStyle,
          contextSnapshot: { mode, screen },
          onOpen: () => {},
          onMessage: (evt) => safeSend(evt as unknown as Record<string, unknown>),
          onError: (errMsg) => safeSend({ type: 'error', errorCode: 'VOICE_LIVE_ERROR', message: errMsg }),
          onClose: () => {
            safeSend({ type: 'state', state: 'closed' });
            if (ws.readyState === ws.OPEN) ws.close();
          },
        });
        if (wsClosed) {
          session.close();
          return;
        }
        liveSession = session;
        if (pendingState.contextUpdate) {
          liveSession.updateContext(
            pendingState.contextUpdate.contextSnapshot,
            pendingState.contextUpdate.language
          );
          pendingState.contextUpdate = null;
        }
        for (const buffered of pendingMessages.splice(0)) {
          dispatchClientMessage(buffered as Parameters<typeof dispatchClientMessage>[0]);
        }
        safeSend({ type: 'state', state: 'connected' });
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        safeSend({
          type: 'error',
          errorCode:
            msg === 'GEMINI_API_KEY_NOT_CONFIGURED'
              ? 'GEMINI_KEY_NOT_CONFIGURED'
              : msg === 'LIVE_MODEL_NOT_AVAILABLE'
                ? 'LIVE_MODEL_NOT_AVAILABLE'
                : 'VOICE_TOKEN_FAILED',
          message: msg,
        });
        ws.close();
        return;
      }
    });
  });

  if (!isProd) {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR === 'true' ? false : { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`VanaMitra server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start VanaMitra server:', err);
  process.exit(1);
});
