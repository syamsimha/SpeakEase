import fs from 'node:fs';
import path from 'node:path';
import {
  deleteFirestoreDocument,
  readFirestoreDocument,
  writeFirestoreDocument,
} from './firebaseAdminRest.ts';
import { isProductionModeActive, resolveAllSecrets } from './secretStore.ts';

export interface StoredFcmTokenRecord {
  slot: number;
  token: string;
  actorUid?: string;
  updatedAt: string;
}

const FIRESTORE_COLLECTION = 'caregiverPushTokens';
const DATA_DIR = path.resolve(process.cwd(), 'data');
const TOKEN_FILE = path.join(DATA_DIR, 'fcm-tokens.json');
const memoryTokens = new Map<string, StoredFcmTokenRecord>();
let loaded = false;

function tokenDocId(slot: number, actorUid?: string): string {
  const uid = (actorUid ?? '').trim();
  if (!uid) return `slot-${slot}`;
  const safeUid = uid.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 64);
  return `${safeUid}__slot-${slot}`;
}

function isProductionEnv(env: Record<string, string | undefined>): boolean {
  return env.VERCEL === '1' || isProductionModeActive(env);
}

function isFirestoreConfigured(env: Record<string, string | undefined>): boolean {
  const secrets = resolveAllSecrets(env);
  return Boolean(
    (secrets.FIREBASE_PROJECT_ID ?? '').trim() &&
      (secrets.FIREBASE_SERVICE_ACCOUNT_JSON ?? '').trim(),
  );
}

function loadLocalTokens(): void {
  if (loaded) return;
  loaded = true;
  try {
    if (!fs.existsSync(TOKEN_FILE)) return;
    const parsed = JSON.parse(
      fs.readFileSync(TOKEN_FILE, 'utf-8'),
    ) as StoredFcmTokenRecord[];
    if (Array.isArray(parsed)) {
      for (const rec of parsed) {
        if (rec && typeof rec.slot === 'number' && typeof rec.token === 'string') {
          memoryTokens.set(tokenDocId(rec.slot, rec.actorUid), rec);
        }
      }
    }
  } catch {
    // Ignore corrupt local file
  }
}

function persistLocalTokens(env: Record<string, string | undefined>): void {
  if (isProductionEnv(env)) return;
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(
      TOKEN_FILE,
      JSON.stringify(Array.from(memoryTokens.values()), null, 2),
      { encoding: 'utf-8', mode: 0o600 },
    );
  } catch {
    // Keep in-memory store for local dev
  }
}

export function isValidFcmTokenFormat(token: string): boolean {
  const trimmed = token.trim();
  return trimmed.length >= 20 && trimmed.length <= 512 && !/\s/.test(trimmed);
}

export async function saveStoredFcmToken(
  params: { slot: number; token: string; actorUid?: string },
  env: Record<string, string | undefined>,
  fetchImpl: typeof fetch = fetch,
): Promise<{ ok: true; record: StoredFcmTokenRecord } | { ok: false; error: string }> {
  const record: StoredFcmTokenRecord = {
    slot: params.slot,
    token: params.token.trim(),
    actorUid: params.actorUid,
    updatedAt: new Date().toISOString(),
  };

  const prod = isProductionEnv(env);
  const fsConfigured = isFirestoreConfigured(env);

  if (prod && !fsConfigured) {
    return {
      ok: false,
      error: 'Firestore service account is required for persistent FCM token storage in production.',
    };
  }

  const docId = tokenDocId(params.slot, params.actorUid);

  if (fsConfigured) {
    const res = await writeFirestoreDocument(
      FIRESTORE_COLLECTION,
      docId,
      record as unknown as Record<string, unknown>,
      env,
      fetchImpl,
    );
    if (!res.ok) {
      if (prod) {
        return { ok: false, error: res.error ?? 'Failed to persist FCM token to Firestore.' };
      }
    }
  }

  memoryTokens.set(docId, record);
  if (!prod) {
    loadLocalTokens();
    memoryTokens.set(docId, record);
    persistLocalTokens(env);
  }

  return { ok: true, record };
}

export async function resolveStoredFcmToken(
  slot: number,
  env: Record<string, string | undefined> = {},
  fetchImpl: typeof fetch = fetch,
  actorUid?: string,
): Promise<string | undefined> {
  const docId = tokenDocId(slot, actorUid);
  if (isFirestoreConfigured(env)) {
    const res = await readFirestoreDocument<StoredFcmTokenRecord>(
      FIRESTORE_COLLECTION,
      docId,
      env,
      fetchImpl,
    );
    if (res.ok && res.data?.token) {
      memoryTokens.set(docId, res.data);
      return res.data.token;
    }
    if (isProductionEnv(env)) {
      return res.ok ? undefined : memoryTokens.get(docId)?.token;
    }
  }

  loadLocalTokens();
  return memoryTokens.get(docId)?.token;
}

export async function clearStoredFcmToken(
  slot: number,
  env: Record<string, string | undefined>,
  fetchImpl: typeof fetch = fetch,
  actorUid?: string,
): Promise<{ ok: boolean; error?: string }> {
  const prod = isProductionEnv(env);
  const fsConfigured = isFirestoreConfigured(env);
  const docId = tokenDocId(slot, actorUid);

  if (fsConfigured) {
    const res = await deleteFirestoreDocument(
      FIRESTORE_COLLECTION,
      docId,
      env,
      fetchImpl,
    );
    if (!res.ok && prod) {
      return { ok: false, error: res.error ?? 'Failed to delete FCM token from Firestore.' };
    }
  }

  memoryTokens.delete(docId);
  if (!prod) {
    loadLocalTokens();
    memoryTokens.delete(docId);
    persistLocalTokens(env);
  }
  return { ok: true };
}

export function resetFcmTokenMemoryForTests(): void {
  memoryTokens.clear();
  loaded = false;
}
