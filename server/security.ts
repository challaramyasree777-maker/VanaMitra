import type { NextFunction, Request, Response } from 'express';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import { z } from 'zod';

const LARGE_PAYLOAD_PATHS = new Set([
  '/api/ai/soil-analyze',
  '/api/ai/crop-health',
  '/api/ai/transcribe',
  '/api/voice/turn',
  '/api/company/verify-check',
  '/api/company/verify-submit',
]);

const defaultJsonParser = express.json({ limit: '512kb' });
const mediaJsonParser = express.json({ limit: '6mb' });
const defaultUrlEncodedParser = express.urlencoded({ extended: true, limit: '512kb' });

export function routeAwareBodyParser(req: Request, res: Response, next: NextFunction): void {
  if (LARGE_PAYLOAD_PATHS.has(req.path)) {
    mediaJsonParser(req, res, next);
    return;
  }
  defaultJsonParser(req, res, (err) => {
    if (err) {
      next(err);
      return;
    }
    defaultUrlEncodedParser(req, res, next);
  });
}

export function buildSecurityHeadersMiddleware() {
  const isDev = process.env.NODE_ENV !== 'production' && !process.argv.includes('--prod');
  return helmet({
    crossOriginEmbedderPolicy: false,
    crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        baseUri: ["'self'"],
        objectSrc: ["'none'"],
        frameAncestors: ["'none'"],
        scriptSrc: [
          "'self'",
          ...(isDev ? ["'unsafe-inline'", "'unsafe-eval'"] : []),
          'https://www.google.com',
          'https://www.gstatic.com',
          'https://apis.google.com',
        ],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: [
          "'self'",
          'data:',
          'blob:',
          'https://*.tile.openstreetmap.org',
          'https://tile.openstreetmap.org',
          'https://*.basemaps.cartocdn.com',
          'https://*.googleusercontent.com',
        ],
        fontSrc: ["'self'", 'data:'],
        connectSrc: [
          "'self'",
          'https://*.googleapis.com',
          'https://*.firebaseio.com',
          'https://*.cloudfunctions.net',
          'https://identitytoolkit.googleapis.com',
          'https://securetoken.googleapis.com',
          'https://firebaseinstallations.googleapis.com',
          'https://generativelanguage.googleapis.com',
          'wss://generativelanguage.googleapis.com',
          'https://api.open-meteo.com',
          'https://rest.isric.org',
          'https://overpass-api.de',
          ...(isDev ? ['ws:', 'wss:'] : ['wss:']),
        ],
        frameSrc: ["'self'", 'https://*.firebaseapp.com', 'https://www.google.com'],
        mediaSrc: ["'self'", 'blob:', 'data:'],
        workerSrc: ["'self'", 'blob:'],
      },
    },
  });
}

export function buildCorsMiddleware() {
  const allowedOrigins = new Set<string>([
    'http://localhost:3000',
    'http://127.0.0.1:3000',
    'http://localhost:5173',
    'http://127.0.0.1:5173',
  ]);
  const appUrl = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
  if (appUrl && appUrl !== 'MY_APP_URL') {
    allowedOrigins.add(appUrl);
  }
  return cors({
    origin: (origin, callback) => {
      if (!origin) {
        callback(null, true);
        return;
      }
      const clean = origin.replace(/\/+$/, '');
      if (allowedOrigins.has(clean) || /^http:\/\/(localhost|127\.0\.0\.1):\d{2,5}$/.test(clean)) {
        callback(null, true);
        return;
      }
      callback(new Error('CORS_ORIGIN_NOT_ALLOWED'));
    },
    credentials: true,
    methods: ['GET', 'POST', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Job-Secret'],
  });
}

export function sanitizeUploadedFilename(raw: unknown, fallback = 'upload.bin'): string {
  const str = typeof raw === 'string' ? raw : '';
  const base = str.split(/[/\\]/).pop() || '';
  const cleaned = base
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/\.{2,}/g, '.')
    .replace(/^[._-]+/, '')
    .slice(0, 96);
  return cleaned || fallback;
}

export function validateSchema<T extends z.ZodTypeAny>(
  schema: T,
  payload: unknown,
  res: Response
): z.infer<T> | null {
  const parsed = schema.safeParse(payload);
  if (!parsed.success) {
    res.status(400).json({
      errorCode: 'INVALID_REQUEST_BODY',
      issues: parsed.error.issues.slice(0, 5).map((i) => ({
        path: i.path.join('.'),
        message: i.message,
      })),
    });
    return null;
  }
  return parsed.data;
}

export const schemas = {
  addMode: z.object({
    mode: z.string().trim().min(1).max(32),
  }),
  askMitra: z.object({
    query: z.string().trim().min(1).max(1600),
    language: z.string().trim().max(12).optional(),
    dialectStyle: z.string().trim().max(64).optional(),
    mode: z.string().trim().max(32).optional(),
    role: z.string().trim().max(32).optional(),
    screen: z.string().trim().max(64).optional(),
    parcel: z.record(z.string(), z.unknown()).optional(),
    simpler: z.boolean().optional(),
  }),
  soilAnalyze: z.object({
    imageBase64: z.string().min(16).max(5_500_000),
    mimeType: z.string().trim().regex(/^image\/(jpeg|png|webp|heic)$/i).optional(),
    mode: z.enum(['soil_photo', 'shc_extract']).optional(),
    language: z.string().trim().max(12).optional(),
    dialectStyle: z.string().trim().max(64).optional(),
    regionalSoilContext: z
      .object({
        ph: z.number().optional(),
        clayPct: z.number().optional(),
        sandPct: z.number().optional(),
        organicCarbonGkg: z.number().optional(),
        soilTempC: z.number().optional(),
        soilMoisture0to1cm: z.number().optional(),
        soilMoisture3to9cm: z.number().optional(),
        locationLabel: z.string().trim().max(160).optional(),
      })
      .optional(),
  }),
  cropHealth: z.object({
    imageBase64: z.string().min(16).max(5_500_000),
    mimeType: z.string().trim().regex(/^image\/(jpeg|png|webp|heic)$/i).optional(),
    cropName: z.string().trim().max(100).optional(),
    language: z.string().trim().max(12).optional(),
    dialectStyle: z.string().trim().max(64).optional(),
  }),
  translate: z.object({
    text: z.string().trim().min(1).max(3000),
    fromLang: z.string().trim().max(12).optional(),
    toLang: z.string().trim().max(12).optional(),
    dialectStyle: z.string().trim().max(64).optional(),
  }),
  translateBatch: z.object({
    items: z
      .array(
        z.object({
          id: z.string().trim().min(1).max(80),
          text: z.string().trim().min(1).max(1500),
        })
      )
      .min(1)
      .max(40),
    toLang: z.string().trim().max(12).optional(),
    dialectStyle: z.string().trim().max(64).optional(),
  }),
  agreementDraft: z.object({
    parcelName: z.string().trim().max(140).optional(),
    areaAcres: z.number().finite().positive().max(50000).optional(),
    district: z.string().trim().max(80).optional(),
    state: z.string().trim().max(80).optional(),
    arrangementType: z.string().trim().max(60).optional(),
    amountPerAcreInr: z.number().finite().nonnegative().max(10_000_000).optional(),
    durationMonths: z.number().finite().positive().max(600).optional(),
    localLang: z.string().trim().max(12).optional(),
    language: z.string().trim().max(12).optional(),
    dialectStyle: z.string().trim().max(64).optional(),
  }),
  tts: z.object({
    text: z.string().trim().min(1).max(1500),
    language: z.string().trim().max(12).optional(),
  }),
  transcribe: z.object({
    audioBase64: z.string().min(16).max(5_500_000),
    mimeType: z.string().trim().max(64).optional(),
    language: z.string().trim().max(12).optional(),
  }),
  voiceToken: z.object({
    language: z.string().trim().max(12).optional(),
    dialectStyle: z.string().trim().max(64).optional(),
    mode: z.string().trim().max(32).optional(),
    screen: z.string().trim().max(64).optional(),
  }),
  voiceTurn: z.object({
    text: z.string().trim().max(1500).optional(),
    audioBase64: z.string().max(5_500_000).optional(),
    mimeType: z.string().trim().max(64).optional(),
    language: z.string().trim().max(12).optional(),
    dialectStyle: z.string().trim().max(64).optional(),
    contextSnapshot: z.record(z.string(), z.unknown()).optional(),
    history: z
      .array(
        z.object({
          role: z.enum(['user', 'model']),
          text: z.string().max(2000),
        })
      )
      .max(24)
      .optional(),
  }),
  matchLand: z.object({
    requirement: z.string().trim().max(1000).optional(),
    language: z.string().trim().max(12).optional(),
    parcels: z.array(z.record(z.string(), z.unknown())).max(100).optional(),
  }),
  companyVerify: z.object({
    companyId: z.string().trim().max(128).optional(),
    legalName: z.string().trim().max(160).optional(),
    entityType: z.string().trim().max(60).optional(),
    gstin: z.string().trim().max(20).optional(),
    cinOrLlpin: z.string().trim().max(30).optional(),
    pan: z.string().trim().max(15).optional(),
    businessEmail: z.string().trim().max(160).optional(),
    signatoryName: z.string().trim().max(120).optional(),
    signatoryPhone: z.string().trim().max(20).optional(),
    signatoryPhoneOtpVerified: z.boolean().optional(),
    registeredAddress: z.string().trim().max(300).optional(),
    documentBase64: z.string().max(5_500_000).optional(),
    documentTextExtract: z.string().max(15000).optional(),
    documentMimeType: z.string().trim().max(64).optional(),
    documents: z
      .array(
        z.object({
          label: z.string().trim().max(80),
          fileName: z.string().trim().max(160),
          uploadedAt: z.string().trim().max(64),
        })
      )
      .max(10)
      .optional(),
  }),
  bidSubmit: z.object({
    companyId: z.string().trim().max(128).optional(),
    companyLegalName: z.string().trim().max(160).optional(),
    parcelId: z.string().trim().max(128).optional(),
    contactPhone: z.string().trim().max(20).optional(),
    contactEmail: z.string().trim().max(160).optional(),
    activeBidCount: z.number().int().nonnegative().max(10000).optional(),
  }),
  acceptRisk: z.object({
    bidId: z.string().trim().min(1).max(128),
    accepted: z.literal(true),
  }),
  disputeDeal: z.object({
    deal: z.record(z.string(), z.unknown()),
  }),
  moderationCheck: z.object({
    targetType: z.enum(['parcel', 'produce_listing', 'land_interest', 'message']).optional(),
    targetId: z.string().trim().max(128).optional(),
    text: z.string().trim().min(1).max(3000),
  }),
  reportSubmit: z.object({
    targetType: z.enum(['company', 'parcel', 'produce_listing', 'land_interest', 'message']).optional(),
    targetId: z.string().trim().min(1).max(128),
  }),
  expertTicketAuto: z.object({
    ticketId: z.string().trim().max(128).optional(),
    topic: z.string().trim().min(1).max(200),
    details: z.string().trim().min(1).max(2000),
    language: z.string().trim().max(12).optional(),
  }),
  ownerInboxPost: z.object({
    subject: z.string().trim().min(1).max(180),
    message: z.string().trim().min(1).max(1500),
    senderName: z.string().trim().max(120).optional(),
    companyName: z.string().trim().max(160).optional(),
    companyId: z.string().trim().max(128).optional(),
    contactEmail: z.string().trim().max(120).optional(),
    preferredLanguage: z.string().trim().max(12).optional(),
  }),
  ownerInboxReply: z.object({
    replyText: z.string().trim().min(1).max(2000),
  }),
  governanceEmergency: z.object({
    action: z.enum(['suspend', 'restore']),
    targetType: z.enum(['user', 'parcel', 'produce_listing']),
    targetId: z.string().trim().min(1).max(128),
    reason: z.string().trim().min(1).max(400),
    typedConfirmation: z.string().trim().min(1).max(160),
  }),
  aiKillSwitch: z.object({
    engaged: z.boolean(),
    reason: z.string().trim().max(240).optional(),
    dailyCap: z.number().int().min(10).max(100000).optional(),
  }),
  trustCompute: z.object({
    entityId: z.string().trim().min(1).max(128),
    entityType: z.enum(['farmer', 'landowner', 'company']).optional(),
    completedDeals: z.number().nonnegative().max(100000).optional(),
    totalStartedDeals: z.number().nonnegative().max(100000).optional(),
    onTimePayments: z.number().nonnegative().max(100000).optional(),
    totalPayments: z.number().nonnegative().max(100000).optional(),
    openDisputes: z.number().nonnegative().max(100000).optional(),
    verifiedBadge: z.boolean().optional(),
    domainEmailVerifiedBadge: z.boolean().optional(),
  }),
};
