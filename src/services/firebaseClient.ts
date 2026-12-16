import { initializeApp } from 'firebase/app';
import {
  ConfirmationResult,
  createUserWithEmailAndPassword,
  getAuth,
  GoogleAuthProvider,
  isSignInWithEmailLink,
  RecaptchaVerifier,
  sendEmailVerification,
  sendPasswordResetEmail,
  sendSignInLinkToEmail,
  signInWithEmailAndPassword,
  signInWithEmailLink,
  signInWithPhoneNumber,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
} from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import { initializeAppCheck, ReCaptchaV3Provider } from 'firebase/app-check';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);

// Initialize Firestore with offline multi-tab persistence and exact databaseId
export const db = initializeFirestore(
  app,
  {
    localCache: persistentLocalCache({
      tabManager: persistentMultipleTabManager(),
    }),
  }
);

export const auth = getAuth(app);
export const storage = getStorage(app);

// Optional Firebase App Check (activated when VITE_RECAPTCHA_SITE_KEY is configured)
const recaptchaSiteKey = import.meta.env.VITE_RECAPTCHA_SITE_KEY;
if (typeof window !== 'undefined' && recaptchaSiteKey) {
  try {
    initializeAppCheck(app, {
      provider: new ReCaptchaV3Provider(recaptchaSiteKey),
      isTokenAutoRefreshEnabled: true,
    });
  } catch {
    // Ignore duplicate init during dev reloads
  }
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: Array<{
      providerId?: string | null;
      email?: string | null;
    }>;
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<{ ok: boolean; offline?: boolean }> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return { ok: true };
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration (client offline).');
      return { ok: false, offline: true };
    }
    return { ok: true };
  }
}

testConnection();

export const EMAIL_LINK_STORAGE_KEY = 'vanamitra_email_for_signin';

export function createPhoneRecaptcha(containerId: string): RecaptchaVerifier {
  if (typeof document !== 'undefined') {
    const el = document.getElementById(containerId);
    if (el) {
      el.innerHTML = '';
    }
  }
  return new RecaptchaVerifier(auth, containerId, {
    size: 'invisible',
  });
}

export async function requestPhoneOtp(
  phoneE164: string,
  verifier: RecaptchaVerifier
): Promise<ConfirmationResult> {
  return signInWithPhoneNumber(auth, phoneE164, verifier);
}

export async function signInWithGoogleAccount() {
  const provider = new GoogleAuthProvider();
  return signInWithPopup(auth, provider);
}

export async function signInWithEmailPass(email: string, password: string) {
  return signInWithEmailAndPassword(auth, email.trim(), password);
}

export async function signUpWithEmailPass(email: string, password: string) {
  const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
  try {
    await sendEmailVerification(cred.user);
  } catch {
    // Non-fatal if verification email fails to dispatch
  }
  return cred;
}

export async function resetPasswordEmail(email: string) {
  return sendPasswordResetEmail(auth, email.trim());
}

export async function sendMagicEmailLink(email: string) {
  const cleanEmail = email.trim();
  const continueUrl =
    typeof window !== 'undefined' ? window.location.origin : 'https://localhost:3000';
  await sendSignInLinkToEmail(auth, cleanEmail, {
    url: continueUrl,
    handleCodeInApp: true,
  });
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(EMAIL_LINK_STORAGE_KEY, cleanEmail);
  }
}

export function hasPendingEmailSignInLink(): boolean {
  if (typeof window === 'undefined') return false;
  return isSignInWithEmailLink(auth, window.location.href);
}

export async function completeMagicEmailLink(emailOverride?: string) {
  if (typeof window === 'undefined') {
    throw new Error('auth/missing-window');
  }
  const stored = window.localStorage.getItem(EMAIL_LINK_STORAGE_KEY) || '';
  const email = (emailOverride || stored).trim();
  if (!email) {
    throw { code: 'auth/missing-email', message: 'Email required to finish sign-in.' };
  }
  const cred = await signInWithEmailLink(auth, email, window.location.href);
  window.localStorage.removeItem(EMAIL_LINK_STORAGE_KEY);
  try {
    const cleanUrl = `${window.location.pathname || '/'}`;
    window.history.replaceState(null, '', cleanUrl);
  } catch {
    // Ignore history cleanups
  }
  return cred;
}

export async function logoutFirebase() {
  return signOut(auth);
}

export function mapPhoneAuthError(err: unknown, lang: string): string {
  const code = (err as { code?: string })?.code || '';
  const msg = err instanceof Error ? err.message : String(err);

  if (import.meta.env.DEV) {
    console.error('[FirebaseAuth]', {
      code: code || 'unknown',
      message: msg,
      projectId: firebaseConfig.projectId,
    });
  }

  const knMap: Record<string, string> = {
    'auth/invalid-verification-code': 'à²¤à²ªà³à²ªà³ OTP à²¨à²®à³‚à²¦à²¿à²¸à²²à²¾à²—à²¿à²¦à³†. à²¦à²¯à²µà²¿à²Ÿà³à²Ÿà³ 6 à²…à²‚à²•à²¿à²—à²³ OTP à²ªà²°à²¿à²¶à³€à²²à²¿à²¸à²¿ à²®à²¤à³à²¤à³† à²ªà³à²°à²¯à²¤à³à²¨à²¿à²¸à²¿.',
    'auth/code-expired': 'OTP à²…à²µà²§à²¿ à²®à³à²—à²¿à²¦à²¿à²¦à³†. à²¦à²¯à²µà²¿à²Ÿà³à²Ÿà³ à²¹à³Šà²¸ OTP à²•à²³à³à²¹à²¿à²¸à²¿.',
    'auth/too-many-requests': 'à²¹à²²à²µà³ à²¬à²¾à²°à²¿ à²ªà³à²°à²¯à²¤à³à²¨à²¿à²¸à²²à²¾à²—à²¿à²¦à³†. à²•à³†à²²à²µà³ à²¨à²¿à²®à²¿à²·à²—à²³ à²¨à²‚à²¤à²° à²®à²¤à³à²¤à³† à²ªà³à²°à²¯à²¤à³à²¨à²¿à²¸à²¿.',
    'auth/operation-not-allowed': 'à²ˆ à²¸à³ˆà²¨à³-à²‡à²¨à³ à²µà²¿à²§à²¾à²¨ Firebase Console à²¨à²²à³à²²à²¿ à²‡à²¨à³à²¨à³‚ à²¸à²•à³à²°à²¿à²¯à²—à³Šà²‚à²¡à²¿à²²à³à²². à²¦à²¯à²µà²¿à²Ÿà³à²Ÿà³ Google, Email à²…à²¥à²µà²¾ Demo à²®à³‹à²¡à³ à²¬à²³à²¸à²¿.',
    'auth/invalid-phone-number': 'à²¦à²¯à²µà²¿à²Ÿà³à²Ÿà³ à²®à²¾à²¨à³à²¯à²µà²¾à²¦ 10 à²…à²‚à²•à²¿à²¯ à²­à²¾à²°à²¤à³€à²¯ à²®à³Šà²¬à³ˆà²²à³ à²¸à²‚à²–à³à²¯à³†à²¯à²¨à³à²¨à³ (+91) à²¨à²®à³‚à²¦à²¿à²¸à²¿.',
    'auth/invalid-email': 'à²¦à²¯à²µà²¿à²Ÿà³à²Ÿà³ à²¸à²°à²¿à²¯à²¾à²¦ à²‡à²®à³‡à²²à³ à²µà²¿à²³à²¾à²¸à²µà²¨à³à²¨à³ à²¨à²®à³‚à²¦à²¿à²¸à²¿.',
    'auth/missing-email': 'à²¸à³ˆà²¨à³-à²‡à²¨à³ à²ªà³‚à²°à³à²£à²—à³Šà²³à²¿à²¸à²²à³ à²¦à²¯à²µà²¿à²Ÿà³à²Ÿà³ à²¨à²¿à²®à³à²® à²‡à²®à³‡à²²à³ à²µà²¿à²³à²¾à²¸à²µà²¨à³à²¨à³ à²¨à²®à³‚à²¦à²¿à²¸à²¿.',
    'auth/invalid-credential': 'à²¤à²ªà³à²ªà³ à²‡à²®à³‡à²²à³ à²…à²¥à²µà²¾ à²ªà²¾à²¸à³â€Œà²µà²°à³à²¡à³. à²¦à²¯à²µà²¿à²Ÿà³à²Ÿà³ à²ªà²°à²¿à²¶à³€à²²à²¿à²¸à²¿ à²®à²¤à³à²¤à³† à²ªà³à²°à²¯à²¤à³à²¨à²¿à²¸à²¿.',
    'auth/wrong-password': 'à²¤à²ªà³à²ªà³ à²ªà²¾à²¸à³â€Œà²µà²°à³à²¡à³. à²®à²¤à³à²¤à³† à²ªà³à²°à²¯à²¤à³à²¨à²¿à²¸à²¿ à²…à²¥à²µà²¾ à²ªà²¾à²¸à³â€Œà²µà²°à³à²¡à³ à²®à²°à³à²¹à³Šà²‚à²¦à²¿à²¸à²¿.',
    'auth/user-not-found': 'à²ˆ à²‡à²®à³‡à²²à³â€Œà²—à³† à²–à²¾à²¤à³† à²•à²‚à²¡à³à²¬à²‚à²¦à²¿à²²à³à²². à²¹à³Šà²¸ à²–à²¾à²¤à³† à²°à²šà²¿à²¸à²¿.',
    'auth/email-already-in-use': 'à²ˆ à²‡à²®à³‡à²²à³ à²ˆà²—à²¾à²—à²²à³‡ à²¨à³‹à²‚à²¦à²¾à²¯à²¿à²¤à²µà²¾à²—à²¿à²¦à³†. à²¦à²¯à²µà²¿à²Ÿà³à²Ÿà³ à²¸à³ˆà²¨à³ à²‡à²¨à³ à²®à²¾à²¡à²¿.',
    'auth/weak-password': 'à²ªà²¾à²¸à³â€Œà²µà²°à³à²¡à³ à²•à²¨à²¿à²·à³à²  6 à²…à²•à³à²·à²°à²—à²³à²¨à³à²¨à³ à²¹à³Šà²‚à²¦à²¿à²°à²¬à³‡à²•à³.',
    'auth/popup-closed-by-user': 'à²¸à³ˆà²¨à³-à²‡à²¨à³ à²µà²¿à²‚à²¡à³‹ à²®à³à²šà³à²šà²²à²¾à²—à²¿à²¦à³†. à²¦à²¯à²µà²¿à²Ÿà³à²Ÿà³ à²®à²¤à³à²¤à³† à²ªà³à²°à²¯à²¤à³à²¨à²¿à²¸à²¿.',
    'auth/network-request-failed': 'à²‡à²‚à²Ÿà²°à³à²¨à³†à²Ÿà³ à²¸à²‚à²ªà²°à³à²• à²¦à³‹à²·. à²¦à²¯à²µà²¿à²Ÿà³à²Ÿà³ à²¨à³†à²Ÿà³â€Œà²µà²°à³à²•à³ à²ªà²°à²¿à²¶à³€à²²à²¿à²¸à²¿.',
  };

  const hiMap: Record<string, string> = {
    'auth/invalid-verification-code': 'à¤—à¤²à¤¤ OTP à¤¡à¤¾à¤²à¤¾ à¤—à¤¯à¤¾ à¤¹à¥ˆà¥¤ à¤•à¥ƒà¤ªà¤¯à¤¾ 6 à¤…à¤‚à¤•à¥‹à¤‚ à¤•à¤¾ à¤•à¥‹à¤¡ à¤œà¤¾à¤‚à¤šà¥‡à¤‚ à¤”à¤° à¤«à¤¿à¤° à¤ªà¥à¤°à¤¯à¤¾à¤¸ à¤•à¤°à¥‡à¤‚à¥¤',
    'auth/code-expired': 'OTP à¤¸à¤®à¤¾à¤ªà¥à¤¤ à¤¹à¥‹ à¤—à¤¯à¤¾ à¤¹à¥ˆà¥¤ à¤•à¥ƒà¤ªà¤¯à¤¾ à¤¨à¤¯à¤¾ OTP à¤®à¤‚à¤—à¤¾à¤à¤‚à¥¤',
    'auth/too-many-requests': 'à¤¬à¤¹à¥à¤¤ à¤…à¤§à¤¿à¤• à¤ªà¥à¤°à¤¯à¤¾à¤¸ à¤•à¤¿à¤ à¤—à¤à¥¤ à¤•à¥ƒà¤ªà¤¯à¤¾ à¤•à¥à¤› à¤®à¤¿à¤¨à¤Ÿ à¤¬à¤¾à¤¦ à¤ªà¥à¤¨à¤ƒ à¤ªà¥à¤°à¤¯à¤¾à¤¸ à¤•à¤°à¥‡à¤‚à¥¤',
    'auth/operation-not-allowed': 'à¤¯à¤¹ à¤¸à¤¾à¤‡à¤¨-à¤‡à¤¨ à¤¤à¤°à¥€à¤•à¤¾ Firebase Console à¤®à¥‡à¤‚ à¤¸à¤•à¥à¤°à¤¿à¤¯ à¤¨à¤¹à¥€à¤‚ à¤¹à¥ˆà¥¤ à¤•à¥ƒà¤ªà¤¯à¤¾ Google, Email à¤¯à¤¾ Demo à¤®à¥‹à¤¡ à¤•à¤¾ à¤‰à¤ªà¤¯à¥‹à¤— à¤•à¤°à¥‡à¤‚à¥¤',
    'auth/invalid-phone-number': 'à¤•à¥ƒà¤ªà¤¯à¤¾ à¤®à¤¾à¤¨à¥à¤¯ 10 à¤…à¤‚à¤•à¥‹à¤‚ à¤•à¤¾ à¤­à¤¾à¤°à¤¤à¥€à¤¯ à¤®à¥‹à¤¬à¤¾à¤‡à¤² à¤¨à¤‚à¤¬à¤° (+91) à¤¦à¤°à¥à¤œ à¤•à¤°à¥‡à¤‚à¥¤',
    'auth/invalid-email': 'à¤•à¥ƒà¤ªà¤¯à¤¾ à¤¸à¤¹à¥€ à¤ˆà¤®à¥‡à¤² à¤ªà¤¤à¤¾ à¤¦à¤°à¥à¤œ à¤•à¤°à¥‡à¤‚à¥¤',
    'auth/missing-email': 'à¤¸à¤¾à¤‡à¤¨-à¤‡à¤¨ à¤ªà¥‚à¤°à¤¾ à¤•à¤°à¤¨à¥‡ à¤•à¥‡ à¤²à¤¿à¤ à¤•à¥ƒà¤ªà¤¯à¤¾ à¤…à¤ªà¤¨à¤¾ à¤ˆà¤®à¥‡à¤² à¤¦à¤°à¥à¤œ à¤•à¤°à¥‡à¤‚à¥¤',
    'auth/invalid-credential': 'à¤ˆà¤®à¥‡à¤² à¤¯à¤¾ à¤ªà¤¾à¤¸à¤µà¤°à¥à¤¡ à¤—à¤²à¤¤ à¤¹à¥ˆà¥¤ à¤•à¥ƒà¤ªà¤¯à¤¾ à¤œà¤¾à¤‚à¤š à¤•à¤° à¤ªà¥à¤¨à¤ƒ à¤ªà¥à¤°à¤¯à¤¾à¤¸ à¤•à¤°à¥‡à¤‚à¥¤',
    'auth/wrong-password': 'à¤ªà¤¾à¤¸à¤µà¤°à¥à¤¡ à¤—à¤²à¤¤ à¤¹à¥ˆà¥¤ à¤ªà¥à¤¨à¤ƒ à¤ªà¥à¤°à¤¯à¤¾à¤¸ à¤•à¤°à¥‡à¤‚ à¤¯à¤¾ à¤ªà¤¾à¤¸à¤µà¤°à¥à¤¡ à¤°à¥€à¤¸à¥‡à¤Ÿ à¤•à¤°à¥‡à¤‚à¥¤',
    'auth/user-not-found': 'à¤‡à¤¸ à¤ˆà¤®à¥‡à¤² à¤¸à¥‡ à¤•à¥‹à¤ˆ à¤–à¤¾à¤¤à¤¾ à¤¨à¤¹à¥€à¤‚ à¤®à¤¿à¤²à¤¾à¥¤ à¤•à¥ƒà¤ªà¤¯à¤¾ à¤¨à¤¯à¤¾ à¤–à¤¾à¤¤à¤¾ à¤¬à¤¨à¤¾à¤à¤‚à¥¤',
    'auth/email-already-in-use': 'à¤¯à¤¹ à¤ˆà¤®à¥‡à¤² à¤ªà¤¹à¤²à¥‡ à¤¸à¥‡ à¤ªà¤‚à¤œà¥€à¤•à¥ƒà¤¤ à¤¹à¥ˆà¥¤ à¤•à¥ƒà¤ªà¤¯à¤¾ à¤¸à¤¾à¤‡à¤¨ à¤‡à¤¨ à¤•à¤°à¥‡à¤‚à¥¤',
    'auth/weak-password': 'à¤ªà¤¾à¤¸à¤µà¤°à¥à¤¡ à¤•à¤® à¤¸à¥‡ à¤•à¤® 6 à¤…à¤•à¥à¤·à¤°à¥‹à¤‚ à¤•à¤¾ à¤¹à¥‹à¤¨à¤¾ à¤šà¤¾à¤¹à¤¿à¤à¥¤',
    'auth/popup-closed-by-user': 'à¤¸à¤¾à¤‡à¤¨-à¤‡à¤¨ à¤µà¤¿à¤‚à¤¡à¥‹ à¤¬à¤‚à¤¦ à¤¹à¥‹ à¤—à¤ˆà¥¤ à¤•à¥ƒà¤ªà¤¯à¤¾ à¤ªà¥à¤¨à¤ƒ à¤ªà¥à¤°à¤¯à¤¾à¤¸ à¤•à¤°à¥‡à¤‚à¥¤',
    'auth/network-request-failed': 'à¤‡à¤‚à¤Ÿà¤°à¤¨à¥‡à¤Ÿ à¤•à¤¨à¥‡à¤•à¥à¤¶à¤¨ à¤¤à¥à¤°à¥à¤Ÿà¤¿à¥¤ à¤•à¥ƒà¤ªà¤¯à¤¾ à¤¨à¥‡à¤Ÿà¤µà¤°à¥à¤• à¤œà¤¾à¤‚à¤šà¥‡à¤‚à¥¤',
  };

  const teMap: Record<string, string> = {
    'auth/invalid-verification-code': 'à°¤à°ªà±à°ªà± OTP à°¨à°®à±‹à°¦à± à°šà±‡à°¯à°¬à°¡à°¿à°‚à°¦à°¿. à°¦à°¯à°šà±‡à°¸à°¿ à°®à°³à±à°²à±€ à°ªà±à°°à°¯à°¤à±à°¨à°¿à°‚à°šà°‚à°¡à°¿.',
    'auth/code-expired': 'OTP à°—à°¡à±à°µà± à°®à±à°—à°¿à°¸à°¿à°‚à°¦à°¿. à°¦à°¯à°šà±‡à°¸à°¿ à°•à±Šà°¤à±à°¤ OTP à°ªà±Šà°‚à°¦à°‚à°¡à°¿.',
    'auth/too-many-requests': 'à°šà°¾à°²à°¾ à°¸à°¾à°°à±à°²à± à°ªà±à°°à°¯à°¤à±à°¨à°¿à°‚à°šà°¾à°°à±. à°•à±Šà°¦à±à°¦à°¿à°¸à±‡à°ªà°Ÿà°¿ à°¤à°°à±à°µà°¾à°¤ à°®à°³à±à°²à±€ à°ªà±à°°à°¯à°¤à±à°¨à°¿à°‚à°šà°‚à°¡à°¿.',
    'auth/operation-not-allowed': 'à°ˆ à°¸à±ˆà°¨à±-à°‡à°¨à± à°ªà°¦à±à°§à°¤à°¿ Firebase à°²à±‹ à°ªà±à°°à°¾à°°à°‚à°­à°¿à°‚à°šà°¬à°¡à°²à±‡à°¦à±. à°¦à°¯à°šà±‡à°¸à°¿ Google, Email à°²à±‡à°¦à°¾ Demo à°µà°¾à°¡à°‚à°¡à°¿.',
    'auth/invalid-phone-number': 'à°¦à°¯à°šà±‡à°¸à°¿ à°¸à°°à±ˆà°¨ 10 à°…à°‚à°•à±†à°² à°­à°¾à°°à°¤à±€à°¯ à°®à±Šà°¬à±ˆà°²à± à°¨à°‚à°¬à°°à± (+91) à°¨à°®à±‹à°¦à± à°šà±‡à°¯à°‚à°¡à°¿.',
    'auth/invalid-email': 'à°¦à°¯à°šà±‡à°¸à°¿ à°¸à°°à±ˆà°¨ à°‡à°®à±†à°¯à°¿à°²à± à°šà°¿à°°à±à°¨à°¾à°®à°¾ à°¨à°®à±‹à°¦à± à°šà±‡à°¯à°‚à°¡à°¿.',
    'auth/missing-email': 'à°¸à±ˆà°¨à±-à°‡à°¨à± à°ªà±‚à°°à±à°¤à°¿ à°šà±‡à°¯à°¡à°¾à°¨à°¿à°•à°¿ à°¦à°¯à°šà±‡à°¸à°¿ à°®à±€ à°‡à°®à±†à°¯à°¿à°²à± à°¨à°®à±‹à°¦à± à°šà±‡à°¯à°‚à°¡à°¿.',
    'auth/invalid-credential': 'à°¤à°ªà±à°ªà± à°‡à°®à±†à°¯à°¿à°²à± à°²à±‡à°¦à°¾ à°ªà°¾à°¸à±â€Œà°µà°°à±à°¡à±. à°¦à°¯à°šà±‡à°¸à°¿ à°®à°³à±à°²à±€ à°ªà±à°°à°¯à°¤à±à°¨à°¿à°‚à°šà°‚à°¡à°¿.',
    'auth/wrong-password': 'à°¤à°ªà±à°ªà± à°ªà°¾à°¸à±â€Œà°µà°°à±à°¡à±. à°®à°³à±à°²à±€ à°ªà±à°°à°¯à°¤à±à°¨à°¿à°‚à°šà°‚à°¡à°¿ à°²à±‡à°¦à°¾ à°ªà°¾à°¸à±â€Œà°µà°°à±à°¡à± à°°à±€à°¸à±†à°Ÿà± à°šà±‡à°¯à°‚à°¡à°¿.',
    'auth/user-not-found': 'à°ˆ à°‡à°®à±†à°¯à°¿à°²à±â€Œà°¤à±‹ à°–à°¾à°¤à°¾ à°²à±‡à°¦à±. à°•à±Šà°¤à±à°¤ à°–à°¾à°¤à°¾ à°¤à±†à°°à°µà°‚à°¡à°¿.',
    'auth/email-already-in-use': 'à°ˆ à°‡à°®à±†à°¯à°¿à°²à± à°‡à°ªà±à°ªà°Ÿà°¿à°•à±‡ à°¨à°®à±‹à°¦à± à°šà±‡à°¯à°¬à°¡à°¿à°‚à°¦à°¿. à°¦à°¯à°šà±‡à°¸à°¿ à°¸à±ˆà°¨à± à°‡à°¨à± à°šà±‡à°¯à°‚à°¡à°¿.',
    'auth/weak-password': 'à°ªà°¾à°¸à±â€Œà°µà°°à±à°¡à± à°•à°¨à±€à°¸à°‚ 6 à°…à°•à±à°·à°°à°¾à°²à± à°‰à°‚à°¡à°¾à°²à°¿.',
    'auth/popup-closed-by-user': 'à°¸à±ˆà°¨à±-à°‡à°¨à± à°µà°¿à°‚à°¡à±‹ à°®à±‚à°¸à°¿à°µà±‡à°¯à°¬à°¡à°¿à°‚à°¦à°¿. à°¦à°¯à°šà±‡à°¸à°¿ à°®à°³à±à°²à±€ à°ªà±à°°à°¯à°¤à±à°¨à°¿à°‚à°šà°‚à°¡à°¿.',
    'auth/network-request-failed': 'à°¨à±†à°Ÿà±â€Œà°µà°°à±à°•à± à°²à±‹à°ªà°‚. à°¦à°¯à°šà±‡à°¸à°¿ à°‡à°‚à°Ÿà°°à±à°¨à±†à°Ÿà± à°¤à°¨à°¿à°–à±€ à°šà±‡à°¯à°‚à°¡à°¿.',
  };

  const taMap: Record<string, string> = {
    'auth/invalid-verification-code': 'à®¤à®µà®±à®¾à®© OTP à®‰à®³à¯à®³à®¿à®Ÿà®ªà¯à®ªà®Ÿà¯à®Ÿà®¤à¯. 6 à®‡à®²à®•à¯à®• OTP-à® à®šà®°à®¿à®ªà®¾à®°à¯à®¤à¯à®¤à¯ à®®à¯€à®£à¯à®Ÿà¯à®®à¯ à®®à¯à®¯à®±à¯à®šà®¿à®•à¯à®•à®µà¯à®®à¯.',
    'auth/code-expired': 'OTP à®•à®¾à®²à®¾à®µà®¤à®¿à®¯à®¾à®•à®¿à®µà®¿à®Ÿà¯à®Ÿà®¤à¯. à®ªà¯à®¤à®¿à®¯ OTP-à® à®®à¯€à®£à¯à®Ÿà¯à®®à¯ à®…à®©à¯à®ªà¯à®ªà®µà¯à®®à¯.',
    'auth/too-many-requests': 'à®…à®¤à®¿à®• à®®à¯à®±à¯ˆ à®®à¯à®¯à®±à¯à®šà®¿à®•à¯à®•à®ªà¯à®ªà®Ÿà¯à®Ÿà®¤à¯. à®šà®¿à®² à®¨à®¿à®®à®¿à®Ÿà®™à¯à®•à®³à¯à®•à¯à®•à¯à®ªà¯ à®ªà®¿à®±à®•à¯ à®®à¯à®¯à®±à¯à®šà®¿à®•à¯à®•à®µà¯à®®à¯.',
    'auth/operation-not-allowed': 'à®‡à®¨à¯à®¤ à®‰à®³à¯à®¨à¯à®´à¯ˆà®µà¯ à®®à¯à®±à¯ˆ Firebase-à®‡à®²à¯ à®‡à®¯à®•à¯à®•à®ªà¯à®ªà®Ÿà®µà®¿à®²à¯à®²à¯ˆ. Google, Email à®…à®²à¯à®²à®¤à¯ Demo-à®à®ªà¯ à®ªà®¯à®©à¯à®ªà®Ÿà¯à®¤à¯à®¤à®µà¯à®®à¯.',
    'auth/invalid-phone-number': 'à®šà®°à®¿à®¯à®¾à®© 10 à®‡à®²à®•à¯à®• à®‡à®¨à¯à®¤à®¿à®¯ à®®à¯Šà®ªà¯ˆà®²à¯ à®Žà®£à¯à®£à¯ˆ (+91) à®‰à®³à¯à®³à®¿à®Ÿà®µà¯à®®à¯.',
    'auth/invalid-email': 'à®šà®°à®¿à®¯à®¾à®© à®®à®¿à®©à¯à®©à®žà¯à®šà®²à¯ à®®à¯à®•à®µà®°à®¿à®¯à¯ˆ à®‰à®³à¯à®³à®¿à®Ÿà®µà¯à®®à¯.',
    'auth/missing-email': 'à®‰à®³à¯à®¨à¯à®´à¯ˆà®µà¯ˆ à®®à¯à®Ÿà®¿à®•à¯à®• à®‰à®™à¯à®•à®³à¯ à®®à®¿à®©à¯à®©à®žà¯à®šà®²à¯ˆ à®‰à®³à¯à®³à®¿à®Ÿà®µà¯à®®à¯.',
    'auth/invalid-credential': 'à®®à®¿à®©à¯à®©à®žà¯à®šà®²à¯ à®…à®²à¯à®²à®¤à¯ à®•à®Ÿà®µà¯à®šà¯à®šà¯Šà®²à¯ à®¤à®µà®±à®¾à®©à®¤à¯. à®®à¯€à®£à¯à®Ÿà¯à®®à¯ à®®à¯à®¯à®±à¯à®šà®¿à®•à¯à®•à®µà¯à®®à¯.',
    'auth/wrong-password': 'à®¤à®µà®±à®¾à®© à®•à®Ÿà®µà¯à®šà¯à®šà¯Šà®²à¯. à®®à¯€à®£à¯à®Ÿà¯à®®à¯ à®®à¯à®¯à®±à¯à®šà®¿à®•à¯à®•à®µà¯à®®à¯ à®…à®²à¯à®²à®¤à¯ à®•à®Ÿà®µà¯à®šà¯à®šà¯Šà®²à¯à®²à¯ˆ à®®à¯€à®Ÿà¯à®Ÿà®®à¯ˆà®•à¯à®•à®µà¯à®®à¯.',
    'auth/user-not-found': 'à®‡à®¨à¯à®¤ à®®à®¿à®©à¯à®©à®žà¯à®šà®²à®¿à®²à¯ à®•à®£à®•à¯à®•à¯ à®‡à®²à¯à®²à¯ˆ. à®ªà¯à®¤à®¿à®¯ à®•à®£à®•à¯à®•à¯ˆ à®‰à®°à¯à®µà®¾à®•à¯à®•à®µà¯à®®à¯.',
    'auth/email-already-in-use': 'à®‡à®¨à¯à®¤ à®®à®¿à®©à¯à®©à®žà¯à®šà®²à¯ à®à®±à¯à®•à®©à®µà¯‡ à®ªà®¤à®¿à®µà¯ à®šà¯†à®¯à¯à®¯à®ªà¯à®ªà®Ÿà¯à®Ÿà¯à®³à¯à®³à®¤à¯. à®‰à®³à¯à®¨à¯à®´à¯ˆà®¯à®µà¯à®®à¯.',
    'auth/weak-password': 'à®•à®Ÿà®µà¯à®šà¯à®šà¯Šà®²à¯ à®•à¯à®±à¯ˆà®¨à¯à®¤à®¤à¯ 6 à®Žà®´à¯à®¤à¯à®¤à¯à®•à®³à¯ à®‡à®°à¯à®•à¯à®• à®µà¯‡à®£à¯à®Ÿà¯à®®à¯.',
    'auth/popup-closed-by-user': 'à®‰à®³à¯à®¨à¯à®´à¯ˆà®µà¯ à®šà®¾à®³à®°à®®à¯ à®®à¯‚à®Ÿà®ªà¯à®ªà®Ÿà¯à®Ÿà®¤à¯. à®®à¯€à®£à¯à®Ÿà¯à®®à¯ à®®à¯à®¯à®±à¯à®šà®¿à®•à¯à®•à®µà¯à®®à¯.',
    'auth/network-request-failed': 'à®‡à®£à¯ˆà®¯ à®‡à®£à¯ˆà®ªà¯à®ªà¯à®ªà¯ à®ªà®¿à®´à¯ˆ. à®ªà®¿à®£à¯ˆà®¯à®¤à¯à®¤à¯ˆà®šà¯ à®šà®°à®¿à®ªà®¾à®°à¯à®•à¯à®•à®µà¯à®®à¯.',
  };

  const mrMap: Record<string, string> = {
    'auth/invalid-verification-code': 'à¤šà¥à¤•à¥€à¤šà¤¾ OTP à¤Ÿà¤¾à¤•à¤²à¤¾ à¤†à¤¹à¥‡. à¤•à¥ƒà¤ªà¤¯à¤¾ 6-à¤…à¤‚à¤•à¥€ à¤•à¥‹à¤¡ à¤¤à¤ªà¤¾à¤¸à¥‚à¤¨ à¤ªà¥à¤¨à¥à¤¹à¤¾ à¤ªà¥à¤°à¤¯à¤¤à¥à¤¨ à¤•à¤°à¤¾.',
    'auth/code-expired': 'OTP à¤šà¥€ à¤®à¥à¤¦à¤¤ à¤¸à¤‚à¤ªà¤²à¥€ à¤†à¤¹à¥‡. à¤•à¥ƒà¤ªà¤¯à¤¾ à¤¨à¤µà¥€à¤¨ OTP à¤ªà¤¾à¤ à¤µà¤¾.',
    'auth/too-many-requests': 'à¤–à¥‚à¤ª à¤µà¥‡à¤³à¤¾ à¤ªà¥à¤°à¤¯à¤¤à¥à¤¨ à¤à¤¾à¤²à¥‡ à¤†à¤¹à¥‡à¤¤. à¤•à¤¾à¤¹à¥€ à¤®à¤¿à¤¨à¤¿à¤Ÿà¤¾à¤‚à¤¨à¥€ à¤ªà¥à¤¨à¥à¤¹à¤¾ à¤ªà¥à¤°à¤¯à¤¤à¥à¤¨ à¤•à¤°à¤¾.',
    'auth/operation-not-allowed': 'à¤¹à¥€ à¤¸à¤¾à¤‡à¤¨-à¤‡à¤¨ à¤ªà¤¦à¥à¤§à¤¤ Firebase à¤®à¤§à¥à¤¯à¥‡ à¤¸à¥à¤°à¥‚ à¤¨à¤¾à¤¹à¥€. à¤•à¥ƒà¤ªà¤¯à¤¾ Google, Email à¤•à¤¿à¤‚à¤µà¤¾ Demo à¤µà¤¾à¤ªà¤°à¤¾.',
    'auth/invalid-phone-number': 'à¤•à¥ƒà¤ªà¤¯à¤¾ à¤µà¥ˆà¤§ 10-à¤…à¤‚à¤•à¥€ à¤­à¤¾à¤°à¤¤à¥€à¤¯ à¤®à¥‹à¤¬à¤¾à¤ˆà¤² à¤¨à¤‚à¤¬à¤° (+91) à¤Ÿà¤¾à¤•à¤¾.',
    'auth/invalid-email': 'à¤•à¥ƒà¤ªà¤¯à¤¾ à¤µà¥ˆà¤§ à¤ˆà¤®à¥‡à¤² à¤ªà¤¤à¥à¤¤à¤¾ à¤Ÿà¤¾à¤•à¤¾.',
    'auth/missing-email': 'à¤¸à¤¾à¤‡à¤¨-à¤‡à¤¨ à¤ªà¥‚à¤°à¥à¤£ à¤•à¤°à¤£à¥à¤¯à¤¾à¤¸à¤¾à¤ à¥€ à¤¤à¥à¤®à¤šà¤¾ à¤ˆà¤®à¥‡à¤² à¤Ÿà¤¾à¤•à¤¾.',
    'auth/invalid-credential': 'à¤ˆà¤®à¥‡à¤² à¤•à¤¿à¤‚à¤µà¤¾ à¤ªà¤¾à¤¸à¤µà¤°à¥à¤¡ à¤šà¥à¤•à¥€à¤šà¤¾ à¤†à¤¹à¥‡. à¤•à¥ƒà¤ªà¤¯à¤¾ à¤ªà¥à¤¨à¥à¤¹à¤¾ à¤ªà¥à¤°à¤¯à¤¤à¥à¤¨ à¤•à¤°à¤¾.',
    'auth/wrong-password': 'à¤šà¥à¤•à¥€à¤šà¤¾ à¤ªà¤¾à¤¸à¤µà¤°à¥à¤¡. à¤ªà¥à¤¨à¥à¤¹à¤¾ à¤ªà¥à¤°à¤¯à¤¤à¥à¤¨ à¤•à¤°à¤¾ à¤•à¤¿à¤‚à¤µà¤¾ à¤ªà¤¾à¤¸à¤µà¤°à¥à¤¡ à¤°à¥€à¤¸à¥‡à¤Ÿ à¤•à¤°à¤¾.',
    'auth/user-not-found': 'à¤¯à¤¾ à¤ˆà¤®à¥‡à¤²à¤µà¤° à¤–à¤¾à¤¤à¥‡ à¤†à¤¢à¤³à¤²à¥‡ à¤¨à¤¾à¤¹à¥€. à¤•à¥ƒà¤ªà¤¯à¤¾ à¤¨à¤µà¥€à¤¨ à¤–à¤¾à¤¤à¥‡ à¤¤à¤¯à¤¾à¤° à¤•à¤°à¤¾.',
    'auth/email-already-in-use': 'à¤¹à¤¾ à¤ˆà¤®à¥‡à¤² à¤†à¤§à¥€à¤š à¤¨à¥‹à¤‚à¤¦à¤µà¤²à¥‡à¤²à¤¾ à¤†à¤¹à¥‡. à¤•à¥ƒà¤ªà¤¯à¤¾ à¤¸à¤¾à¤‡à¤¨ à¤‡à¤¨ à¤•à¤°à¤¾.',
    'auth/weak-password': 'à¤ªà¤¾à¤¸à¤µà¤°à¥à¤¡ à¤•à¤¿à¤®à¤¾à¤¨ 6 à¤…à¤•à¥à¤·à¤°à¤¾à¤‚à¤šà¤¾ à¤…à¤¸à¤¾à¤µà¤¾.',
    'auth/popup-closed-by-user': 'à¤¸à¤¾à¤‡à¤¨-à¤‡à¤¨ à¤µà¤¿à¤‚à¤¡à¥‹ à¤¬à¤‚à¤¦ à¤à¤¾à¤²à¥€. à¤•à¥ƒà¤ªà¤¯à¤¾ à¤ªà¥à¤¨à¥à¤¹à¤¾ à¤ªà¥à¤°à¤¯à¤¤à¥à¤¨ à¤•à¤°à¤¾.',
    'auth/network-request-failed': 'à¤‡à¤‚à¤Ÿà¤°à¤¨à¥‡à¤Ÿ à¤•à¤¨à¥‡à¤•à¥à¤¶à¤¨ à¤¤à¥à¤°à¥à¤Ÿà¥€. à¤•à¥ƒà¤ªà¤¯à¤¾ à¤¨à¥‡à¤Ÿà¤µà¤°à¥à¤• à¤¤à¤ªà¤¾à¤¸à¤¾.',
  };

  const bnMap: Record<string, string> = {
    'auth/invalid-verification-code': 'à¦­à§à¦² OTP à¦¦à§‡à¦“à¦¯à¦¼à¦¾ à¦¹à¦¯à¦¼à§‡à¦›à§‡à¥¤ à¦…à¦¨à§à¦—à§à¦°à¦¹ à¦•à¦°à§‡ à§¬-à¦…à¦™à§à¦•à§‡à¦° à¦•à§‹à¦¡ à¦¯à¦¾à¦šà¦¾à¦‡ à¦•à¦°à§‡ à¦†à¦¬à¦¾à¦° à¦šà§‡à¦·à§à¦Ÿà¦¾ à¦•à¦°à§à¦¨à¥¤',
    'auth/code-expired': 'OTP-à¦à¦° à¦®à§‡à¦¯à¦¼à¦¾à¦¦ à¦¶à§‡à¦· à¦¹à¦¯à¦¼à§‡à¦›à§‡à¥¤ à¦…à¦¨à§à¦—à§à¦°à¦¹ à¦•à¦°à§‡ à¦¨à¦¤à§à¦¨ OTP à¦ªà¦¾à¦ à¦¾à¦¨à¥¤',
    'auth/too-many-requests': 'à¦…à¦¨à§‡à¦•à¦¬à¦¾à¦° à¦šà§‡à¦·à§à¦Ÿà¦¾ à¦•à¦°à¦¾ à¦¹à¦¯à¦¼à§‡à¦›à§‡à¥¤ à¦•à¦¿à¦›à§à¦•à§à¦·à¦£ à¦ªà¦° à¦†à¦¬à¦¾à¦° à¦šà§‡à¦·à§à¦Ÿà¦¾ à¦•à¦°à§à¦¨à¥¤',
    'auth/operation-not-allowed': 'à¦à¦‡ à¦¸à¦¾à¦‡à¦¨-à¦‡à¦¨ à¦ªà¦¦à§à¦§à¦¤à¦¿ Firebase-à¦ à¦šà¦¾à¦²à§ à¦¨à§‡à¦‡à¥¤ à¦…à¦¨à§à¦—à§à¦°à¦¹ à¦•à¦°à§‡ Google, Email à¦¬à¦¾ Demo à¦¬à§à¦¯à¦¬à¦¹à¦¾à¦° à¦•à¦°à§à¦¨à¥¤',
    'auth/invalid-phone-number': 'à¦…à¦¨à§à¦—à§à¦°à¦¹ à¦•à¦°à§‡ à¦¸à¦ à¦¿à¦• à§§à§¦-à¦…à¦™à§à¦•à§‡à¦° à¦­à¦¾à¦°à¦¤à§€à¦¯à¦¼ à¦®à§‹à¦¬à¦¾à¦‡à¦² à¦¨à¦®à§à¦¬à¦° (+91) à¦²à¦¿à¦–à§à¦¨à¥¤',
    'auth/invalid-email': 'à¦…à¦¨à§à¦—à§à¦°à¦¹ à¦•à¦°à§‡ à¦¸à¦ à¦¿à¦• à¦‡à¦®à§‡à¦‡à¦² à¦ à¦¿à¦•à¦¾à¦¨à¦¾ à¦²à¦¿à¦–à§à¦¨à¥¤',
    'auth/missing-email': 'à¦¸à¦¾à¦‡à¦¨-à¦‡à¦¨ à¦¸à¦®à§à¦ªà§‚à¦°à§à¦£ à¦•à¦°à¦¤à§‡ à¦†à¦ªà¦¨à¦¾à¦° à¦‡à¦®à§‡à¦‡à¦² à¦²à¦¿à¦–à§à¦¨à¥¤',
    'auth/invalid-credential': 'à¦‡à¦®à§‡à¦‡à¦² à¦¬à¦¾ à¦ªà¦¾à¦¸à¦“à¦¯à¦¼à¦¾à¦°à§à¦¡ à¦­à§à¦² à¦¹à¦¯à¦¼à§‡à¦›à§‡à¥¤ à¦…à¦¨à§à¦—à§à¦°à¦¹ à¦•à¦°à§‡ à¦†à¦¬à¦¾à¦° à¦šà§‡à¦·à§à¦Ÿà¦¾ à¦•à¦°à§à¦¨à¥¤',
    'auth/wrong-password': 'à¦­à§à¦² à¦ªà¦¾à¦¸à¦“à¦¯à¦¼à¦¾à¦°à§à¦¡à¥¤ à¦†à¦¬à¦¾à¦° à¦šà§‡à¦·à§à¦Ÿà¦¾ à¦•à¦°à§à¦¨ à¦¬à¦¾ à¦ªà¦¾à¦¸à¦“à¦¯à¦¼à¦¾à¦°à§à¦¡ à¦°à¦¿à¦¸à§‡à¦Ÿ à¦•à¦°à§à¦¨à¥¤',
    'auth/user-not-found': 'à¦à¦‡ à¦‡à¦®à§‡à¦‡à¦²à§‡ à¦•à§‹à¦¨à§‹ à¦…à§à¦¯à¦¾à¦•à¦¾à¦‰à¦¨à§à¦Ÿ à¦ªà¦¾à¦“à¦¯à¦¼à¦¾ à¦¯à¦¾à¦¯à¦¼à¦¨à¦¿à¥¤ à¦¨à¦¤à§à¦¨ à¦…à§à¦¯à¦¾à¦•à¦¾à¦‰à¦¨à§à¦Ÿ à¦¤à§ˆà¦°à¦¿ à¦•à¦°à§à¦¨à¥¤',
    'auth/email-already-in-use': 'à¦à¦‡ à¦‡à¦®à§‡à¦‡à¦²à¦Ÿà¦¿ à¦†à¦—à§‡à¦‡ à¦¨à¦¿à¦¬à¦¨à§à¦§à¦¿à¦¤ à¦¹à¦¯à¦¼à§‡à¦›à§‡à¥¤ à¦…à¦¨à§à¦—à§à¦°à¦¹ à¦•à¦°à§‡ à¦¸à¦¾à¦‡à¦¨ à¦‡à¦¨ à¦•à¦°à§à¦¨à¥¤',
    'auth/weak-password': 'à¦ªà¦¾à¦¸à¦“à¦¯à¦¼à¦¾à¦°à§à¦¡ à¦•à¦®à¦ªà¦•à§à¦·à§‡ à§¬ à¦…à¦•à§à¦·à¦°à§‡à¦° à¦¹à¦¤à§‡ à¦¹à¦¬à§‡à¥¤',
    'auth/popup-closed-by-user': 'à¦¸à¦¾à¦‡à¦¨-à¦‡à¦¨ à¦‰à¦‡à¦¨à§à¦¡à§‹ à¦¬à¦¨à§à¦§ à¦¹à¦¯à¦¼à§‡à¦›à§‡à¥¤ à¦†à¦¬à¦¾à¦° à¦šà§‡à¦·à§à¦Ÿà¦¾ à¦•à¦°à§à¦¨à¥¤',
    'auth/network-request-failed': 'à¦‡à¦¨à§à¦Ÿà¦¾à¦°à¦¨à§‡à¦Ÿ à¦¸à¦‚à¦¯à§‹à¦— à¦¤à§à¦°à§à¦Ÿà¦¿à¥¤ à¦…à¦¨à§à¦—à§à¦°à¦¹ à¦•à¦°à§‡ à¦¨à§‡à¦Ÿà¦“à¦¯à¦¼à¦¾à¦°à§à¦• à¦ªà¦°à§€à¦•à§à¦·à¦¾ à¦•à¦°à§à¦¨à¥¤',
  };

  const mlMap: Record<string, string> = {
    'auth/invalid-verification-code': 'à´¤àµ†à´±àµà´±à´¾à´¯ OTP à´†à´£àµ à´¨àµ½à´•à´¿à´¯à´¤àµ. 6 à´…à´•àµà´• OTP à´ªà´°à´¿à´¶àµ‹à´§à´¿à´šàµà´šàµ à´µàµ€à´£àµà´Ÿàµà´‚ à´¶àµà´°à´®à´¿à´•àµà´•àµà´•.',
    'auth/code-expired': 'OTP à´•à´¾à´²à´¾à´µà´§à´¿ à´•à´´à´¿à´žàµà´žàµ. à´ªàµà´¤à´¿à´¯ OTP à´…à´¯à´¯àµà´•àµà´•àµà´•.',
    'auth/too-many-requests': 'à´ªà´²à´¤à´µà´£ à´¶àµà´°à´®à´¿à´šàµà´šàµ. à´•àµà´±à´šàµà´šàµ à´®à´¿à´¨à´¿à´±àµà´±à´¿à´¨àµ à´¶àµ‡à´·à´‚ à´µàµ€à´£àµà´Ÿàµà´‚ à´¶àµà´°à´®à´¿à´•àµà´•àµà´•.',
    'auth/operation-not-allowed': 'à´ˆ à´¸àµˆàµ»-à´‡àµ» à´°àµ€à´¤à´¿ Firebase-àµ½ à´¸à´œàµ€à´µà´®à´²àµà´². Google, Email à´…à´²àµà´²àµ†à´™àµà´•à´¿àµ½ Demo à´‰à´ªà´¯àµ‹à´—à´¿à´•àµà´•àµà´•.',
    'auth/invalid-phone-number': 'à´¸à´¾à´§àµà´µà´¾à´¯ 10 à´…à´•àµà´• à´‡à´¨àµà´¤àµà´¯àµ» à´®àµŠà´¬àµˆàµ½ à´¨à´®àµà´ªàµ¼ (+91) à´¨àµ½à´•àµà´•.',
    'auth/invalid-email': 'à´¶à´°à´¿à´¯à´¾à´¯ à´‡à´®àµ†à´¯à´¿àµ½ à´µà´¿à´²à´¾à´¸à´‚ à´¨àµ½à´•àµà´•.',
    'auth/missing-email': 'à´¸àµˆàµ»-à´‡àµ» à´ªàµ‚àµ¼à´¤àµà´¤à´¿à´¯à´¾à´•àµà´•à´¾àµ» à´¨à´¿à´™àµà´™à´³àµà´Ÿàµ† à´‡à´®àµ†à´¯à´¿àµ½ à´¨àµ½à´•àµà´•.',
    'auth/invalid-credential': 'à´‡à´®àµ†à´¯à´¿à´²àµ‹ à´ªà´¾à´¸àµâ€Œà´µàµ‡à´¡àµ‹ à´¤àµ†à´±àµà´±à´¾à´£àµ. à´µàµ€à´£àµà´Ÿàµà´‚ à´¶àµà´°à´®à´¿à´•àµà´•àµà´•.',
    'auth/wrong-password': 'à´¤àµ†à´±àµà´±à´¾à´¯ à´ªà´¾à´¸àµâ€Œà´µàµ‡à´¡àµ. à´µàµ€à´£àµà´Ÿàµà´‚ à´¶àµà´°à´®à´¿à´•àµà´•àµà´• à´…à´²àµà´²àµ†à´™àµà´•à´¿àµ½ à´ªà´¾à´¸àµâ€Œà´µàµ‡à´¡àµ à´±àµ€à´¸àµ†à´±àµà´±àµ à´šàµ†à´¯àµà´¯àµà´•.',
    'auth/user-not-found': 'à´ˆ à´‡à´®àµ†à´¯à´¿à´²à´¿àµ½ à´…à´•àµà´•àµ—à´£àµà´Ÿàµ à´‡à´²àµà´². à´ªàµà´¤à´¿à´¯ à´…à´•àµà´•àµ—à´£àµà´Ÿàµ à´‰à´£àµà´Ÿà´¾à´•àµà´•àµà´•.',
    'auth/email-already-in-use': 'à´ˆ à´‡à´®àµ†à´¯à´¿àµ½ à´‡à´¤à´¿à´¨à´•à´‚ à´°à´œà´¿à´¸àµà´±àµà´±àµ¼ à´šàµ†à´¯àµà´¤à´¿à´Ÿàµà´Ÿàµà´£àµà´Ÿàµ. à´¦à´¯à´µà´¾à´¯à´¿ à´¸àµˆàµ» à´‡àµ» à´šàµ†à´¯àµà´¯àµà´•.',
    'auth/weak-password': 'à´ªà´¾à´¸àµâ€Œà´µàµ‡à´¡à´¿àµ½ à´•àµà´±à´žàµà´žà´¤àµ 6 à´…à´•àµà´·à´°à´™àµà´™àµ¾ à´‰à´£àµà´Ÿà´¾à´¯à´¿à´°à´¿à´•àµà´•à´£à´‚.',
    'auth/popup-closed-by-user': 'à´¸àµˆàµ»-à´‡àµ» à´µà´¿àµ»à´¡àµ‹ à´…à´Ÿà´šàµà´šàµ. à´µàµ€à´£àµà´Ÿàµà´‚ à´¶àµà´°à´®à´¿à´•àµà´•àµà´•.',
    'auth/network-request-failed': 'à´‡à´¨àµà´±àµ¼à´¨àµ†à´±àµà´±àµ à´•à´£à´•àµà´·àµ» à´ªà´¿à´¶à´•àµ. à´¨àµ†à´±àµà´±àµâ€Œà´µàµ¼à´•àµà´•àµ à´ªà´°à´¿à´¶àµ‹à´§à´¿à´•àµà´•àµà´•.',
  };

  const enMap: Record<string, string> = {
    'auth/invalid-verification-code': 'Incorrect OTP code. Please check the 6-digit SMS code and retry.',
    'auth/code-expired': 'This OTP has expired. Tap Resend OTP to get a fresh code.',
    'auth/too-many-requests': 'Too many attempts from this device. Wait a few minutes before retrying.',
    'auth/operation-not-allowed': 'Phone OTP / this sign-in method is not enabled in Firebase Console. Please use Google or Email sign-in.',
    'auth/unauthorized-domain': 'This domain is not authorized in Firebase Console (Authentication → Settings → Authorized domains).',
    'auth/captcha-check-failed': 'Security check (reCAPTCHA) failed. Please refresh and try again.',
    'auth/invalid-app-credential': 'App verification failed. Ensure this domain is authorized in Firebase Console.',
    'auth/quota-exceeded': 'SMS OTP daily quota exceeded on this Firebase project. Please use Google or Email sign-in.',
    'auth/billing-not-enabled': 'SMS OTP requires Firebase Blaze billing or test phone numbers. Please use Google or Email sign-in.',
    'auth/missing-phone-number': 'Please enter your 10-digit Indian mobile number (+91).',
    'auth/invalid-phone-number': 'Please enter a valid 10-digit Indian mobile number (+91).',
    'auth/invalid-email': 'Please enter a valid email address.',
    'auth/missing-email': 'Please enter your email address to complete sign-in.',
    'auth/invalid-credential': 'Incorrect email or password. Please check and try again.',
    'auth/wrong-password': 'Incorrect password. Try again or tap Forgot password.',
    'auth/user-not-found': 'No account found with this email. Switch to Create Account.',
    'auth/email-already-in-use': 'This email already has an account. Switch to Sign In.',
    'auth/weak-password': 'Password must be at least 6 characters long.',
    'auth/popup-closed-by-user': 'Google sign-in popup was closed. Please try again.',
    'auth/network-request-failed': 'Network error. Please check your internet connection and retry.',
  };

  const langMaps: Record<string, Record<string, string>> = {
    kn: knMap,
    hi: hiMap,
    te: teMap,
    ta: taMap,
    mr: mrMap,
    bn: bnMap,
    ml: mlMap,
    en: enMap,
  };
  const selected = langMaps[lang] || enMap;
  const fallbackByLang: Record<string, string> = {
    kn: `à²¦à³ƒà²¢à³€à²•à²°à²£ à²¦à³‹à²· (${code || msg}). à²¦à²¯à²µà²¿à²Ÿà³à²Ÿà³ à²®à²¤à³à²¤à³† à²ªà³à²°à²¯à²¤à³à²¨à²¿à²¸à²¿ à²…à²¥à²µà²¾ Demo à²¬à²³à²¸à²¿.`,
    hi: `à¤ªà¥à¤°à¤®à¤¾à¤£à¥€à¤•à¤°à¤£ à¤¤à¥à¤°à¥à¤Ÿà¤¿ (${code || msg})à¥¤ à¤•à¥ƒà¤ªà¤¯à¤¾ à¤ªà¥à¤¨à¤ƒ à¤ªà¥à¤°à¤¯à¤¾à¤¸ à¤•à¤°à¥‡à¤‚ à¤¯à¤¾ Demo à¤®à¥‹à¤¡ à¤†à¤œà¤¼à¤®à¤¾à¤à¤‚à¥¤`,
    te: `à°§à±ƒà°µà±€à°•à°°à°£ à°²à±‹à°ªà°‚ (${code || msg}). à°¦à°¯à°šà±‡à°¸à°¿ à°®à°³à±à°²à±€ à°ªà±à°°à°¯à°¤à±à°¨à°¿à°‚à°šà°‚à°¡à°¿ à°²à±‡à°¦à°¾ Demo à°µà°¾à°¡à°‚à°¡à°¿.`,
    ta: `à®…à®™à¯à®•à¯€à®•à®¾à®°à®ªà¯ à®ªà®¿à®´à¯ˆ (${code || msg}). à®®à¯€à®£à¯à®Ÿà¯à®®à¯ à®®à¯à®¯à®±à¯à®šà®¿à®•à¯à®•à®µà¯à®®à¯ à®…à®²à¯à®²à®¤à¯ Demo à®ªà®¯à®©à¯à®ªà®Ÿà¯à®¤à¯à®¤à®µà¯à®®à¯.`,
    mr: `à¤ªà¤¡à¤¤à¤¾à¤³à¤£à¥€ à¤¤à¥à¤°à¥à¤Ÿà¥€ (${code || msg}). à¤•à¥ƒà¤ªà¤¯à¤¾ à¤ªà¥à¤¨à¥à¤¹à¤¾ à¤ªà¥à¤°à¤¯à¤¤à¥à¤¨ à¤•à¤°à¤¾ à¤•à¤¿à¤‚à¤µà¤¾ Demo à¤µà¤¾à¤ªà¤°à¤¾.`,
    bn: `à¦¯à¦¾à¦šà¦¾à¦‡à¦•à¦°à¦£ à¦¤à§à¦°à§à¦Ÿà¦¿ (${code || msg})à¥¤ à¦…à¦¨à§à¦—à§à¦°à¦¹ à¦•à¦°à§‡ à¦†à¦¬à¦¾à¦° à¦šà§‡à¦·à§à¦Ÿà¦¾ à¦•à¦°à§à¦¨ à¦¬à¦¾ Demo à¦¬à§à¦¯à¦¬à¦¹à¦¾à¦° à¦•à¦°à§à¦¨à¥¤`,
    ml: `à´¸àµà´¥à´¿à´°àµ€à´•à´°à´£ à´ªà´¿à´¶à´•àµ (${code || msg}). à´µàµ€à´£àµà´Ÿàµà´‚ à´¶àµà´°à´®à´¿à´•àµà´•àµà´• à´…à´²àµà´²àµ†à´™àµà´•à´¿àµ½ Demo à´‰à´ªà´¯àµ‹à´—à´¿à´•àµà´•àµà´•.`,
    en: `Authentication error (${code || msg}). Please retry or use Google / Email sign-in.`,
  };
  const baseMsg = selected[code] || enMap[code] || fallbackByLang[lang] || fallbackByLang.en;
  if (import.meta.env.DEV && (code || msg)) {
    return `${baseMsg} [${code || 'unknown'}: ${msg}]`;
  }
  return baseMsg;
}

export const mapFirebaseAuthError = mapPhoneAuthError;
