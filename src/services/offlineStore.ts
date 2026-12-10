import { openDB, IDBPDatabase } from 'idb';

const DB_NAME = 'vanamitra_offline_v1';
const DB_VERSION = 1;

export interface CachedSnapshot<T = unknown> {
  key: string;
  data: T;
  lastUpdated: string;
  sourceLabel: string;
}

export interface QueuedDraft {
  clientDraftId: string;
  kind: 'farm_activity' | 'farm_expense' | 'farm_revenue';
  payload: Record<string, unknown>;
  createdAt: string;
  synced: boolean;
}

async function getDb(): Promise<IDBPDatabase> {
  return openDB(DB_NAME, DB_VERSION, {
    upgrade(db) {
      if (!db.objectStoreNames.contains('snapshots')) {
        db.createObjectStore('snapshots', { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains('draftQueue')) {
        db.createObjectStore('draftQueue', { keyPath: 'clientDraftId' });
      }
    },
  });
}

export async function saveCachedSnapshot<T>(key: string, data: T, sourceLabel: string) {
  try {
    const db = await getDb();
    const record: CachedSnapshot<T> = {
      key,
      data,
      lastUpdated: new Date().toISOString(),
      sourceLabel,
    };
    await db.put('snapshots', record);
  } catch {
    // Graceful no-op in restricted browser contexts
  }
}

export async function loadCachedSnapshot<T>(key: string): Promise<CachedSnapshot<T> | null> {
  try {
    const db = await getDb();
    const record = await db.get('snapshots', key);
    return (record as CachedSnapshot<T>) || null;
  } catch {
    return null;
  }
}

/**
 * Queues ONLY safe offline field drafts (diary/expenses/revenue).
 * High-risk actions (bids, acceptances, agreements, payments) are NEVER queued offline.
 */
export async function queueOfflineDraft(
  kind: QueuedDraft['kind'],
  payload: Record<string, unknown>
): Promise<QueuedDraft> {
  const draft: QueuedDraft = {
    clientDraftId: `draft_${Date.now()}_${typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function' ? crypto.randomUUID().slice(0, 6) : Date.now().toString(36)}`,
    kind,
    payload,
    createdAt: new Date().toISOString(),
    synced: false,
  };
  const db = await getDb();
  await db.put('draftQueue', draft);
  return draft;
}

export async function listPendingDrafts(): Promise<QueuedDraft[]> {
  try {
    const db = await getDb();
    const all = (await db.getAll('draftQueue')) as QueuedDraft[];
    return all.filter((d) => !d.synced);
  } catch {
    return [];
  }
}

export async function markDraftSynced(clientDraftId: string) {
  try {
    const db = await getDb();
    const item = (await db.get('draftQueue', clientDraftId)) as QueuedDraft | undefined;
    if (item) {
      item.synced = true;
      await db.put('draftQueue', item);
    }
  } catch {
    // Ignore
  }
}
