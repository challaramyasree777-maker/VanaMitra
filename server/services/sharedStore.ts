import crypto from 'node:crypto';
import { getFirestore, Firestore } from 'firebase-admin/firestore';
import { getAdminApp, getFirebaseConfig } from '../firebaseAdmin';

export interface OwnerInboxMessage {
  id: string;
  senderUid: string;
  senderName: string;
  companyId?: string;
  companyName?: string;
  contactEmail?: string;
  subject: string;
  message: string;
  preferredLanguage: string;
  status: 'unread' | 'replied' | 'dismissed';
  aiSummary?: string;
  draftReplies?: Record<string, string>;
  sentReplyText?: string;
  sentViaEmail?: boolean;
  repliedAt?: string;
  createdAt: string;
}

export interface SharedStoreHealth {
  backend: 'firestore' | 'memory_fallback';
  firestoreDatabaseId?: string;
  checkedAt: string;
  warning?: string;
}

let firestoreDb: Firestore | null = null;
let storeBackend: 'firestore' | 'memory_fallback' = 'memory_fallback';
let storeWarning: string | undefined;
let storeCheckedAt = new Date().toISOString();

// In-memory L1 caches (backed by Firestore when roles/datastore.user is available)
const rateLimitBuckets = new Map<string, { count: number; resetAt: number }>();
const voiceDailyUsage = new Map<string, { day: string; count: number }>();
const ownerInboxStore: OwnerInboxMessage[] = [];

export async function initSharedStore(): Promise<SharedStoreHealth> {
  storeCheckedAt = new Date().toISOString();
  try {
    const adminApp = getAdminApp();
    const cfg = getFirebaseConfig();
    const hasAdcOrEmulator = Boolean(
      process.env.GOOGLE_APPLICATION_CREDENTIALS ||
        process.env.K_SERVICE ||
        process.env.FUNCTION_TARGET ||
        process.env.FIRESTORE_EMULATOR_HOST
    );
    if (!adminApp || !cfg || !hasAdcOrEmulator) {
      storeBackend = 'memory_fallback';
      storeWarning = !adminApp || !cfg
        ? 'Firebase project is not configured; using process memory for rate limits and shared state.'
        : 'No GCP service account / ADC credentials in local environment; using L1 memory store.';
      return getSharedStoreHealth();
    }
    const db =
      cfg.firestoreDatabaseId && cfg.firestoreDatabaseId !== '(default)'
        ? getFirestore(adminApp, cfg.firestoreDatabaseId)
        : getFirestore(adminApp);
    // Light startup probe to test Admin IAM write/read access
    const probeRef = db.collection('appConfiguration').doc('server_runtime_state');
    await probeRef.set(
      {
        lastBootAt: storeCheckedAt,
        service: 'vanamitra-api',
      },
      { merge: true }
    );
    firestoreDb = db;
    storeBackend = 'firestore';
    storeWarning = undefined;
    console.log(`[SharedStore] Firestore Admin persistence active (${cfg.firestoreDatabaseId || '(default)'}).`);
    return getSharedStoreHealth();
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    firestoreDb = null;
    storeBackend = 'memory_fallback';
    storeWarning = msg.includes('PERMISSION_DENIED') || msg.includes('7 ')
      ? 'Starter Tier / Admin IAM lacks roles/datastore.user; using single-instance L1 store fallback.'
      : `Firestore unavailable (${msg.slice(0, 120)}); using L1 memory fallback.`;
    console.warn('[SharedStore] Falling back to L1 store:', storeWarning);
    return getSharedStoreHealth();
  }
}

export function getSharedStoreHealth(): SharedStoreHealth {
  const cfg = getFirebaseConfig();
  return {
    backend: storeBackend,
    firestoreDatabaseId: cfg?.firestoreDatabaseId,
    checkedAt: storeCheckedAt,
    warning: storeWarning,
  };
}

function safeDocId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120) || 'default';
}

export async function checkRateLimitPersistent(key: string, maxPerMin = 25): Promise<boolean> {
  const now = Date.now();
  const entry = rateLimitBuckets.get(key);
  if (!entry || now > entry.resetAt) {
    const next = { count: 1, resetAt: now + 60_000 };
    rateLimitBuckets.set(key, next);
    if (firestoreDb) {
      void firestoreDb
        .collection('serverRuntimeQuotas')
        .doc(`rl_${safeDocId(key)}`)
        .set({ key, ...next, updatedAt: new Date().toISOString() }, { merge: true })
        .catch(() => {});
    }
    return true;
  }
  if (entry.count >= maxPerMin) return false;
  entry.count += 1;
  if (firestoreDb) {
    void firestoreDb
      .collection('serverRuntimeQuotas')
      .doc(`rl_${safeDocId(key)}`)
      .set({ key, ...entry, updatedAt: new Date().toISOString() }, { merge: true })
      .catch(() => {});
  }
  return true;
}

export async function checkVoiceDailyCapPersistent(userKey: string, maxPerDay = 60): Promise<boolean> {
  const today = new Date().toISOString().slice(0, 10);
  let entry = voiceDailyUsage.get(userKey);

  if (!entry && firestoreDb) {
    try {
      const snap = await firestoreDb
        .collection('serverRuntimeQuotas')
        .doc(`voice_${safeDocId(userKey)}`)
        .get();
      if (snap.exists) {
        const data = snap.data() as { day?: string; count?: number };
        if (data?.day === today && typeof data.count === 'number') {
          entry = { day: data.day, count: data.count };
          voiceDailyUsage.set(userKey, entry);
        }
      }
    } catch {
      // Ignore read fallback
    }
  }

  if (!entry || entry.day !== today) {
    const next = { day: today, count: 1 };
    voiceDailyUsage.set(userKey, next);
    if (firestoreDb) {
      void firestoreDb
        .collection('serverRuntimeQuotas')
        .doc(`voice_${safeDocId(userKey)}`)
        .set({ userKey, ...next, updatedAt: new Date().toISOString() }, { merge: true })
        .catch(() => {});
    }
    return true;
  }

  if (entry.count >= maxPerDay) return false;
  entry.count += 1;
  if (firestoreDb) {
    void firestoreDb
      .collection('serverRuntimeQuotas')
      .doc(`voice_${safeDocId(userKey)}`)
      .set({ userKey, ...entry, updatedAt: new Date().toISOString() }, { merge: true })
      .catch(() => {});
  }
  return true;
}

export function getVoiceUsageSummary() {
  const today = new Date().toISOString().slice(0, 10);
  let totalVoiceCallsToday = 0;
  let activeUsersToday = 0;
  for (const [, val] of voiceDailyUsage.entries()) {
    if (val.day === today) {
      totalVoiceCallsToday += val.count;
      activeUsersToday += 1;
    }
  }
  return {
    day: today,
    totalVoiceCallsToday,
    activeUsersToday,
    backend: storeBackend,
  };
}

export async function persistCollectionDoc(collectionName: string, docId: string, payload: Record<string, unknown>) {
  if (!firestoreDb) return;
  try {
    await firestoreDb.collection(collectionName).doc(safeDocId(docId)).set(payload, { merge: true });
  } catch {
    // Non-blocking write-through
  }
}

export async function listCollectionDocs<T>(collectionName: string, maxItems = 100): Promise<T[] | null> {
  if (!firestoreDb) return null;
  try {
    const snap = await firestoreDb.collection(collectionName).limit(maxItems).get();
    return snap.docs.map((d) => d.data() as T);
  } catch {
    return null;
  }
}

export async function addOwnerInboxMessage(
  msg: Omit<OwnerInboxMessage, 'id' | 'status' | 'createdAt'>
): Promise<OwnerInboxMessage> {
  const record: OwnerInboxMessage = {
    ...msg,
    id: `inbox_${crypto.randomBytes(5).toString('hex')}`,
    status: 'unread',
    createdAt: new Date().toISOString(),
  };
  ownerInboxStore.unshift(record);
  await persistCollectionDoc('ownerInboxMessages', record.id, record as unknown as Record<string, unknown>);
  return record;
}

export async function listOwnerInboxMessages(): Promise<OwnerInboxMessage[]> {
  if (firestoreDb && ownerInboxStore.length === 0) {
    const remote = await listCollectionDocs<OwnerInboxMessage>('ownerInboxMessages', 100);
    if (remote && remote.length > 0) {
      remote.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      ownerInboxStore.splice(0, ownerInboxStore.length, ...remote);
    }
  }
  return ownerInboxStore;
}

export async function updateOwnerInboxMessage(
  id: string,
  patch: Partial<OwnerInboxMessage>
): Promise<OwnerInboxMessage | null> {
  const idx = ownerInboxStore.findIndex((m) => m.id === id);
  if (idx < 0) return null;
  ownerInboxStore[idx] = { ...ownerInboxStore[idx], ...patch };
  await persistCollectionDoc('ownerInboxMessages', id, ownerInboxStore[idx] as unknown as Record<string, unknown>);
  return ownerInboxStore[idx];
}

export interface AiBudgetGuardState {
  day: string;
  callsToday: number;
  dailyCap: number;
  killSwitchEngaged: boolean;
  killSwitchReason?: string;
  updatedAt: string;
  backend: 'firestore' | 'memory_fallback';
}

const DEFAULT_DAILY_GEMINI_CAP = Math.max(
  50,
  Number(process.env.DAILY_GEMINI_CALL_CAP) || 1500
);

let aiBudgetState: Omit<AiBudgetGuardState, 'backend'> = {
  day: new Date().toISOString().slice(0, 10),
  callsToday: 0,
  dailyCap: DEFAULT_DAILY_GEMINI_CAP,
  killSwitchEngaged: false,
  updatedAt: new Date().toISOString(),
};

export async function hydrateAiBudgetGuard(): Promise<AiBudgetGuardState> {
  const today = new Date().toISOString().slice(0, 10);
  if (firestoreDb) {
    try {
      const snap = await firestoreDb.collection('appConfiguration').doc('ai_budget_guard').get();
      if (snap.exists) {
        const d = snap.data() as Partial<AiBudgetGuardState>;
        aiBudgetState = {
          day: d.day === today ? today : today,
          callsToday: d.day === today && typeof d.callsToday === 'number' ? d.callsToday : 0,
          dailyCap: typeof d.dailyCap === 'number' && d.dailyCap > 0 ? d.dailyCap : DEFAULT_DAILY_GEMINI_CAP,
          killSwitchEngaged: Boolean(d.killSwitchEngaged),
          killSwitchReason: typeof d.killSwitchReason === 'string' ? d.killSwitchReason : undefined,
          updatedAt: typeof d.updatedAt === 'string' ? d.updatedAt : new Date().toISOString(),
        };
      }
    } catch {
      // keep L1 state
    }
  }
  if (aiBudgetState.day !== today) {
    aiBudgetState = {
      ...aiBudgetState,
      day: today,
      callsToday: 0,
      updatedAt: new Date().toISOString(),
    };
  }
  return { ...aiBudgetState, backend: storeBackend };
}

export function getAiBudgetGuardState(): AiBudgetGuardState {
  const today = new Date().toISOString().slice(0, 10);
  if (aiBudgetState.day !== today) {
    aiBudgetState = {
      ...aiBudgetState,
      day: today,
      callsToday: 0,
      updatedAt: new Date().toISOString(),
    };
  }
  return { ...aiBudgetState, backend: storeBackend };
}

export async function consumeDailyGeminiBudget(): Promise<{
  allowed: boolean;
  reasonCode?: 'AI_KILL_SWITCH_ACTIVE' | 'AI_DAILY_BUDGET_EXCEEDED';
  state: AiBudgetGuardState;
}> {
  const current = getAiBudgetGuardState();
  if (current.killSwitchEngaged) {
    return { allowed: false, reasonCode: 'AI_KILL_SWITCH_ACTIVE', state: current };
  }
  if (current.callsToday >= current.dailyCap) {
    return { allowed: false, reasonCode: 'AI_DAILY_BUDGET_EXCEEDED', state: current };
  }
  aiBudgetState = {
    ...current,
    callsToday: current.callsToday + 1,
    updatedAt: new Date().toISOString(),
  };
  void persistCollectionDoc('appConfiguration', 'ai_budget_guard', aiBudgetState as unknown as Record<string, unknown>);
  return { allowed: true, state: { ...aiBudgetState, backend: storeBackend } };
}

export async function setAiKillSwitch(params: {
  engaged: boolean;
  reason?: string;
  dailyCap?: number;
}): Promise<AiBudgetGuardState> {
  const current = getAiBudgetGuardState();
  aiBudgetState = {
    ...current,
    killSwitchEngaged: params.engaged,
    killSwitchReason: params.engaged ? (params.reason || 'Paused by System Owner') : undefined,
    dailyCap:
      typeof params.dailyCap === 'number' && Number.isFinite(params.dailyCap) && params.dailyCap >= 10
        ? Math.round(params.dailyCap)
        : current.dailyCap,
    updatedAt: new Date().toISOString(),
  };
  await persistCollectionDoc('appConfiguration', 'ai_budget_guard', aiBudgetState as unknown as Record<string, unknown>);
  return { ...aiBudgetState, backend: storeBackend };
}

export interface ModeAuditEntry {
  id: string;
  actorUid: string;
  targetUid: string;
  action: 'MODE_ADDED';
  mode: string;
  restricted: boolean;
  source: 'firebase_auth';
  createdAt: string;
}

const modeAuditMemory: ModeAuditEntry[] = [];

export async function recordModeAuditEntry(entry: ModeAuditEntry): Promise<void> {
  modeAuditMemory.unshift(entry);
  if (modeAuditMemory.length > 200) modeAuditMemory.length = 200;
  await persistCollectionDoc('modeAuditLogs', entry.id, entry as unknown as Record<string, unknown>);
}

export async function listModeAuditEntries(uid: string, isOwner: boolean): Promise<ModeAuditEntry[]> {
  if (firestoreDb && modeAuditMemory.length === 0) {
    const remote = await listCollectionDocs<ModeAuditEntry>('modeAuditLogs', 100);
    if (remote && remote.length > 0) {
      remote.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      modeAuditMemory.splice(0, modeAuditMemory.length, ...remote);
    }
  }
  return isOwner ? modeAuditMemory.slice(0, 50) : modeAuditMemory.filter((l) => l.actorUid === uid).slice(0, 30);
}
