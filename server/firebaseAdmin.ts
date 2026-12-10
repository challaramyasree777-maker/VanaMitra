import fs from 'node:fs';
import path from 'node:path';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import type { NextFunction, Request, Response } from 'express';

interface FirebaseAppletConfig {
  projectId: string;
  firestoreDatabaseId?: string;
}

let cachedConfig: FirebaseAppletConfig | null = null;

export function getFirebaseConfig(): FirebaseAppletConfig | null {
  if (cachedConfig) return cachedConfig;
  const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  if (!fs.existsSync(configPath)) return null;
  try {
    const raw = JSON.parse(fs.readFileSync(configPath, 'utf8')) as FirebaseAppletConfig;
    if (!raw.projectId || raw.projectId === 'remixed-project-id') return null;
    cachedConfig = raw;
    return raw;
  } catch {
    return null;
  }
}

export function getAdminApp() {
  const cfg = getFirebaseConfig();
  if (!cfg) return null;
  return getApps().length ? getApp() : initializeApp({ projectId: cfg.projectId });
}

export interface AuthenticatedRequest extends Request {
  authUser?: {
    uid: string;
    phoneNumber?: string;
    email?: string;
    emailVerified?: boolean;
    isAdmin: boolean;
    isOwner: boolean;
  };
}

function parseList(raw?: string): string[] {
  return (raw || '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

export function isOwnerAllowListed(email?: string): boolean {
  if (!email) return false;
  const ownerEmails = new Set([
    ...parseList(process.env.OWNER_EMAILS),
    'challaramyasree777@gmail.com',
    'challadevendra111968@gmail.com',
  ]);
  return ownerEmails.has(email.toLowerCase());
}

export async function verifyIdTokenStrict(token: string): Promise<{
  uid: string;
  phoneNumber?: string;
  email?: string;
  emailVerified: boolean;
  isAdmin: boolean;
  isOwner: boolean;
} | null> {
  if (!token) return null;
  const app = getAdminApp();
  if (!app) return null;
  try {
    const decoded = await getAuth(app).verifyIdToken(token);
    const email = decoded.email;
    const phoneNumber = decoded.phone_number;
    const emailVerified = Boolean(decoded.email_verified);
    const allowListed = Boolean(email) && emailVerified && isOwnerAllowListed(email);
    const isOwner = decoded.owner === true || decoded.admin === true || allowListed;
    return {
      uid: decoded.uid,
      phoneNumber,
      email,
      emailVerified,
      isAdmin: isOwner,
      isOwner,
    };
  } catch {
    return null;
  }
}

export async function verifyFirebaseBearer(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ errorCode: 'AUTH_REQUIRED', error: 'Authentication token required.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  if (!token) {
    res.status(401).json({ errorCode: 'INVALID_AUTH_TOKEN', error: 'Empty authentication token.' });
    return;
  }

  const app = getAdminApp();
  if (!app) {
    res.status(503).json({ errorCode: 'FIREBASE_NOT_CONFIGURED', error: 'Firebase project is not configured.' });
    return;
  }

  const verified = await verifyIdTokenStrict(token);
  if (!verified) {
    res.status(401).json({ errorCode: 'INVALID_AUTH_TOKEN', error: 'Invalid or expired authentication token.' });
    return;
  }

  req.authUser = verified;
  next();
}

/**
 * Verifies Cloud Scheduler Google-signed OIDC tokens sent in Authorization: Bearer <jwt>
 * when APP_URL is configured and the token validates against Google's tokeninfo endpoint.
 */
export async function verifyCloudSchedulerOidc(
  headers: Record<string, string | string[] | undefined>,
  expectedAudience = process.env.APP_URL
): Promise<boolean> {
  const authHeader = typeof headers.authorization === 'string' ? headers.authorization : '';
  if (!authHeader.startsWith('Bearer ')) return false;
  const token = authHeader.slice(7).trim();
  // OIDC JWTs have three dot-separated segments
  if (!token || token.split('.').length !== 3) return false;

  try {
    const resp = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(token)}`, {
      signal: AbortSignal.timeout(4000),
    });
    if (!resp.ok) return false;
    const claims = (await resp.json()) as {
      aud?: string;
      iss?: string;
      email_verified?: string | boolean;
      exp?: string | number;
    };
    const validIssuer =
      claims.iss === 'https://accounts.google.com' || claims.iss === 'accounts.google.com';
    if (!validIssuer) return false;
    const expSec = Number(claims.exp || 0);
    if (!Number.isFinite(expSec) || expSec * 1000 < Date.now()) return false;
    const cleanAudience = (expectedAudience || '').trim().replace(/\/+$/, '');
    if (cleanAudience && claims.aud) {
      const claimAud = String(claims.aud).trim().replace(/\/+$/, '');
      if (claimAud !== cleanAudience && !claimAud.startsWith(cleanAudience)) {
        return false;
      }
    }
    return true;
  } catch {
    return false;
  }
}
