import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { recordAuditEvent } from './auditLog.ts';
import {
  getExotelConfig,
  initiateExotelFlowCall,
  initiateExotelTwoWayBridge,
  verifyWebhookSignature,
} from './exotelService.ts';
import { sendFcmEmergencyPushes, type FcmRecipientResult } from './fcmService.ts';
import { clearStoredFcmToken, resolveStoredFcmToken } from './fcmTokenStore.ts';
import {
  createFirestoreDocumentIfNotExists,
  listFirestoreDocuments,
  readFirestoreDocument,
  readFirestoreDocumentWithMeta,
  replaceFirestoreDocumentIfUnchanged,
  writeFirestoreDocument,
} from './firebaseAdminRest.ts';
import {
  getMsg91Config,
  sendMsg91EmergencySms,
  type Msg91RecipientResult,
} from './msg91Service.ts';
import { sendResendEmergencyEmails, type ResendRecipientResult } from './resendService.ts';
import { isProductionModeActive, resolveAllSecrets } from './secretStore.ts';
import { sendTelegramEmergencyAlerts, type TelegramRecipientResult } from './telegramService.ts';

export type EscalationStatus =
  | 'created'
  | 'calling'
  | 'answered-awaiting-dtmf'
  | 'accepted'
  | 'retry-cycle'
  | 'unacknowledged'
  | 'test-mode'
  | 'blocked-not-configured';

export type CallAttemptOutcome =
  | 'queued'
  | 'ringing'
  | 'answered-awaiting-dtmf'
  | 'accepted'
  | 'no-answer'
  | 'busy'
  | 'failed'
  | 'skipped'
  | 'not-configured'
  | 'test-mode';

export interface EscalationCaregiverRecord {
  slot: number;
  name: string;
  phone: string;
  email?: string;
  telegramChatId?: string;
  fcmToken?: string;
  notificationConsent?: boolean;
}

export interface EscalationCallAttempt {
  attemptNumber: number;
  cycle: number;
  slot: number;
  name: string;
  phone: string;
  startedAt: string;
  updatedAt: string;
  callSid?: string;
  outcome: CallAttemptOutcome;
  dtmfReceived?: string;
  error?: string;
}

export interface BridgeCallState {
  status: 'idle' | 'bridging' | 'initiated' | 'manual-required' | 'failed';
  callSid?: string;
  message: string;
  updatedAt: string;
}

export interface EmergencyRequestRecord {
  emergencyId: string;
  idempotencyKey: string;
  testMode: boolean;
  emergencyType: string;
  emergencyPhrase: string;
  userContact: { name: string; phone: string };
  location: {
    status: string;
    latitude?: number;
    longitude?: number;
    accuracy?: number;
    manualAddress?: string;
    mapsUrl?: string;
  };
  caregivers: EscalationCaregiverRecord[];
  escalationStatus: EscalationStatus;
  currentSlot: number | null;
  currentCycle: number;
  maxCycles: number;
  attemptCount: number;
  callTimeoutSeconds: number;
  callAttempts: EscalationCallAttempt[];
  acceptedBy: {
    slot: number;
    name: string;
    phone: string;
    acceptedAt: string;
    dtmfDigit: string;
  } | null;
  smsProvider: 'msg91' | 'none';
  smsResults: Msg91RecipientResult[];
  telegramResults?: TelegramRecipientResult[];
  emailResults?: ResendRecipientResult[];
  fcmResults?: FcmRecipientResult[];
  bridgeState: BridgeCallState;
  firestoreSynced: boolean;
  createdAt: string;
  updatedAt: string;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const QUEUE_FILE_PATH = path.join(DATA_DIR, 'emergencies.json');
const DUPLICATE_WINDOW_MS = 30_000;

const emergencyMemoryStore = new Map<string, EmergencyRequestRecord>();
let queueLoaded = false;

function loadQueueFromDisk(): void {
  if (queueLoaded) return;
  queueLoaded = true;
  try {
    if (!fs.existsSync(QUEUE_FILE_PATH)) return;
    const raw = JSON.parse(
      fs.readFileSync(QUEUE_FILE_PATH, 'utf-8'),
    ) as EmergencyRequestRecord[];
    if (Array.isArray(raw)) {
      for (const rec of raw) {
        if (rec?.emergencyId) {
          emergencyMemoryStore.set(rec.emergencyId, rec);
        }
      }
    }
  } catch {
    // Ignore corrupt queue file; keep running safely
  }
}

function persistQueueToDisk(env: Record<string, string | undefined>): void {
  if (env.VERCEL === '1' || isProductionModeActive(env)) return;
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const all = Array.from(emergencyMemoryStore.values())
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 100);
    fs.writeFileSync(QUEUE_FILE_PATH, JSON.stringify(all, null, 2), {
      encoding: 'utf-8',
      mode: 0o600,
    });
  } catch {
    // Keep in-memory copy
  }
}

async function mirrorToFirestore(
  record: EmergencyRequestRecord,
  env: Record<string, string | undefined>,
  fetchImpl?: typeof fetch,
): Promise<{ ok: boolean; error?: string }> {
  const res = await writeFirestoreDocument(
    'emergencyRequests',
    record.emergencyId,
    {
      ...record,
    } as unknown as Record<string, unknown>,
    env,
    fetchImpl,
  );
  record.firestoreSynced = res.ok;
  return res;
}

function generateEmergencyId(): string {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `SE-${datePart}-${rand}`;
}

export function resetEscalationMemoryForTests(): void {
  emergencyMemoryStore.clear();
  queueLoaded = false;
}

export function getEmergencyRecord(
  emergencyId: string,
): EmergencyRequestRecord | null {
  loadQueueFromDisk();
  return emergencyMemoryStore.get(emergencyId) ?? null;
}

export async function getEmergencyRecordAsync(
  emergencyId: string,
  env: Record<string, string | undefined>,
  fetchImpl?: typeof fetch,
): Promise<EmergencyRequestRecord | null> {
  loadQueueFromDisk();
  const cached = emergencyMemoryStore.get(emergencyId);
  if (cached) return cached;

  const fsRes = await readFirestoreDocument<EmergencyRequestRecord>(
    'emergencyRequests',
    emergencyId,
    env,
    fetchImpl,
  );
  if (fsRes.ok && fsRes.data?.emergencyId) {
    emergencyMemoryStore.set(fsRes.data.emergencyId, fsRes.data);
    return fsRes.data;
  }
  return null;
}

export function listEmergencyRecords(limit = 20): EmergencyRequestRecord[] {
  loadQueueFromDisk();
  return Array.from(emergencyMemoryStore.values())
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, Math.max(1, Math.min(100, limit)));
}

export async function listEmergencyRecordsAsync(
  limit = 20,
  env: Record<string, string | undefined> = {},
  fetchImpl?: typeof fetch,
): Promise<EmergencyRequestRecord[]> {
  loadQueueFromDisk();
  const fsRes = await listFirestoreDocuments<EmergencyRequestRecord>(
    'emergencyRequests',
    limit,
    env,
    fetchImpl,
  );
  if (fsRes.ok) {
    for (const rec of fsRes.documents) {
      if (rec?.emergencyId) {
        emergencyMemoryStore.set(rec.emergencyId, rec);
      }
    }
  }
  return listEmergencyRecords(limit);
}

function findRecentDuplicate(
  idempotencyKey: string,
): EmergencyRequestRecord | null {
  loadQueueFromDisk();
  const now = Date.now();
  for (const rec of emergencyMemoryStore.values()) {
    if (rec.idempotencyKey !== idempotencyKey) continue;
    if (rec.escalationStatus === 'unacknowledged' || rec.escalationStatus === 'accepted') {
      continue;
    }
    const age = now - new Date(rec.createdAt).getTime();
    if (age >= 0 && age <= DUPLICATE_WINDOW_MS) {
      return rec;
    }
  }
  return null;
}

function formatLocationSummary(loc: EmergencyRequestRecord['location']): string {
  if (
    loc.status === 'detected' &&
    typeof loc.latitude === 'number' &&
    typeof loc.longitude === 'number'
  ) {
    return `${loc.latitude.toFixed(6)}, ${loc.longitude.toFixed(6)}`;
  }
  if (loc.manualAddress?.trim()) return loc.manualAddress.trim();
  return 'Unavailable (GPS not shared)';
}

function buildMapsUrl(loc: EmergencyRequestRecord['location']): string {
  if (loc.mapsUrl) return loc.mapsUrl;
  if (typeof loc.latitude === 'number' && typeof loc.longitude === 'number') {
    const lat = loc.latitude.toFixed(6);
    const lon = loc.longitude.toFixed(6);
    return `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=16/${lat}/${lon}`;
  }
  if (loc.manualAddress?.trim()) {
    return `https://www.openstreetmap.org/search?query=${encodeURIComponent(loc.manualAddress.trim())}`;
  }
  return '';
}

async function callNextCaregiverInSequence(
  record: EmergencyRequestRecord,
  env: Record<string, string | undefined>,
  fetchImpl?: typeof fetch,
): Promise<void> {
  const callable = record.caregivers.filter((c) => c.phone.trim().length > 0);
  if (callable.length === 0) {
    record.escalationStatus = 'blocked-not-configured';
    record.currentSlot = null;
    record.updatedAt = new Date().toISOString();
    return;
  }

  const lastAttemptInCycle = record.callAttempts
    .filter((a) => a.cycle === record.currentCycle)
    .sort((a, b) => b.attemptNumber - a.attemptNumber)[0];

  let nextCaregiver: EscalationCaregiverRecord | undefined;
  if (!lastAttemptInCycle) {
    nextCaregiver = callable[0];
  } else {
    const prevIdx = callable.findIndex((c) => c.slot === lastAttemptInCycle.slot);
    if (prevIdx >= 0 && prevIdx < callable.length - 1) {
      nextCaregiver = callable[prevIdx + 1];
    } else if (record.currentCycle < record.maxCycles) {
      record.currentCycle += 1;
      record.escalationStatus = 'retry-cycle';
      nextCaregiver = callable[0];
    }
  }

  if (!nextCaregiver) {
    record.escalationStatus = 'unacknowledged';
    record.currentSlot = null;
    record.updatedAt = new Date().toISOString();
    return;
  }

  const attemptNumber = record.attemptCount + 1;
  record.attemptCount = attemptNumber;
  record.currentSlot = nextCaregiver.slot;
  record.escalationStatus = 'calling';

  const nowIso = new Date().toISOString();
  const attempt: EscalationCallAttempt = {
    attemptNumber,
    cycle: record.currentCycle,
    slot: nextCaregiver.slot,
    name: nextCaregiver.name || `Caregiver ${nextCaregiver.slot}`,
    phone: nextCaregiver.phone,
    startedAt: nowIso,
    updatedAt: nowIso,
    outcome: 'queued',
  };

  if (record.testMode) {
    attempt.outcome = 'test-mode';
    attempt.error = 'TEST MODE dry-run — no real outbound call placed.';
    record.escalationStatus = 'test-mode';
    record.callAttempts.push(attempt);
    record.updatedAt = new Date().toISOString();
    return;
  }

  const callRes = await initiateExotelFlowCall({
    emergencyId: record.emergencyId,
    slot: nextCaregiver.slot,
    toPhone: nextCaregiver.phone,
    timeoutSeconds: record.callTimeoutSeconds,
    customField: `${record.emergencyId}|slot:${nextCaregiver.slot}|cycle:${record.currentCycle}`,
    env,
    fetchImpl,
  });

  if (callRes.ok) {
    attempt.callSid = callRes.callSid;
    attempt.outcome = 'ringing';
  } else {
    attempt.outcome = callRes.error?.includes('not configured')
      ? 'not-configured'
      : 'failed';
    attempt.error = callRes.error;
  }

  attempt.updatedAt = new Date().toISOString();
  record.callAttempts.push(attempt);
  record.updatedAt = new Date().toISOString();

  recordAuditEvent(
    {
      action: 'emergency.call',
      actor: 'escalation-engine',
      integration: 'exotel',
      status: callRes.ok ? 'ok' : 'error',
      detail: `${record.emergencyId} slot ${nextCaregiver.slot} cycle ${record.currentCycle}: ${attempt.outcome}${attempt.error ? ` (${attempt.error})` : ''}`,
    },
    env,
  );
}

interface IdempotencyLockDoc {
  emergencyId: string;
  idempotencyKey: string;
  createdAtMs: number;
}

function isFirestoreConfigured(env: Record<string, string | undefined>): boolean {
  const secrets = resolveAllSecrets(env);
  return Boolean(
    (secrets.FIREBASE_PROJECT_ID ?? '').trim() &&
      (secrets.FIREBASE_SERVICE_ACCOUNT_JSON ?? '').trim(),
  );
}

export async function createAndStartEmergencyEscalation(params: {
  emergencyType: string;
  emergencyPhrase: string;
  userContact: { name: string; phone: string };
  location: EmergencyRequestRecord['location'];
  caregivers: EscalationCaregiverRecord[];
  testMode?: boolean;
  env: Record<string, string | undefined>;
  fetchImpl?: typeof fetch;
}): Promise<{
  duplicate: boolean;
  unavailable?: boolean;
  error?: string;
  record?: EmergencyRequestRecord;
  productionModeActive: boolean;
}> {
  loadQueueFromDisk();
  const productionActive = isProductionModeActive(params.env);
  const isProdEnv = params.env.VERCEL === '1' || productionActive;
  const effectiveTestMode = Boolean(params.testMode) || !productionActive;

  const idempotencyKey = `${params.userContact.phone || 'anon'}:${params.emergencyType}:${effectiveTestMode ? 'test' : 'prod'}`;
  const fsConfigured = isFirestoreConfigured(params.env);

  if (isProdEnv && !fsConfigured) {
    return {
      duplicate: false,
      unavailable: true,
      error:
        'Firestore service account is required for cross-instance emergency deduplication in production.',
      productionModeActive: productionActive,
    };
  }

  const emergencyId = generateEmergencyId();
  const nowMs = Date.now();

  if (fsConfigured) {
    const lockDocId = crypto.createHash('sha256').update(idempotencyKey).digest('hex');
    const createLock = await createFirestoreDocumentIfNotExists(
      'emergencyIdempotency',
      lockDocId,
      {
        emergencyId,
        idempotencyKey,
        createdAtMs: nowMs,
      },
      params.env,
      params.fetchImpl,
    );

    if (createLock.ok === false) {
      if (!createLock.conflict) {
        if (isProdEnv) {
          recordAuditEvent(
            {
              action: 'emergency.create',
              actor: 'escalation-engine',
              integration: 'firebase',
              status: 'error',
              detail: `Firestore idempotency lock failed: ${createLock.error}`,
            },
            params.env,
          );
          return {
            duplicate: false,
            unavailable: true,
            error: createLock.error,
            productionModeActive: productionActive,
          };
        }
      } else {
        const existingLock = await readFirestoreDocumentWithMeta<IdempotencyLockDoc>(
          'emergencyIdempotency',
          lockDocId,
          params.env,
          params.fetchImpl,
        );
        if (existingLock.ok === false) {
          if (isProdEnv) {
            return {
              duplicate: false,
              unavailable: true,
              error: existingLock.error,
              productionModeActive: productionActive,
            };
          }
        } else if (existingLock.data) {
          const ageMs = nowMs - Number(existingLock.data.createdAtMs ?? 0);
          if (ageMs >= 0 && ageMs <= DUPLICATE_WINDOW_MS) {
            const existingRec = await getEmergencyRecordAsync(
              existingLock.data.emergencyId,
              params.env,
              params.fetchImpl,
            );
            return {
              duplicate: true,
              record:
                existingRec ??
                ({
                  emergencyId: existingLock.data.emergencyId,
                  idempotencyKey,
                  testMode: effectiveTestMode,
                  emergencyType: params.emergencyType.trim() || 'Emergency Alert',
                  emergencyPhrase: params.emergencyPhrase.trim(),
                  userContact: params.userContact,
                  location: params.location,
                  caregivers: [],
                  escalationStatus: 'created',
                  currentSlot: null,
                  currentCycle: 1,
                  maxCycles: 1,
                  attemptCount: 0,
                  callTimeoutSeconds: 20,
                  callAttempts: [],
                  acceptedBy: null,
                  smsProvider: 'none',
                  smsResults: [],
                  bridgeState: {
                    status: 'idle',
                    message: 'Duplicate request matched in-flight emergency.',
                    updatedAt: new Date(nowMs).toISOString(),
                  },
                  firestoreSynced: true,
                  createdAt: new Date(existingLock.data.createdAtMs).toISOString(),
                  updatedAt: new Date(nowMs).toISOString(),
                } as EmergencyRequestRecord),
              productionModeActive: productionActive,
            };
          }

          // Expired 30s window: atomically replace lock using updateTime precondition
          if (existingLock.updateTime) {
            const replaced = await replaceFirestoreDocumentIfUnchanged(
              'emergencyIdempotency',
              lockDocId,
              existingLock.updateTime,
              {
                emergencyId,
                idempotencyKey,
                createdAtMs: nowMs,
              },
              params.env,
              params.fetchImpl,
            );
            if (replaced.ok === false) {
              if (!replaced.conflict && isProdEnv) {
                return {
                  duplicate: false,
                  unavailable: true,
                  error: replaced.error,
                  productionModeActive: productionActive,
                };
              }
              if (replaced.conflict) {
                const winner = await readFirestoreDocumentWithMeta<IdempotencyLockDoc>(
                  'emergencyIdempotency',
                  lockDocId,
                  params.env,
                  params.fetchImpl,
                );
                if (winner.ok && winner.data?.emergencyId) {
                  const winnerRec = await getEmergencyRecordAsync(
                    winner.data.emergencyId,
                    params.env,
                    params.fetchImpl,
                  );
                  if (winnerRec) {
                    return {
                      duplicate: true,
                      record: winnerRec,
                      productionModeActive: productionActive,
                    };
                  }
                }
              }
            }
          }
        }
      }
    }
  } else {
    const existing = findRecentDuplicate(idempotencyKey);
    if (existing) {
      return {
        duplicate: true,
        record: existing,
        productionModeActive: productionActive,
      };
    }
  }

  const nowIso = new Date(nowMs).toISOString();
  const cleanCaregivers: EscalationCaregiverRecord[] = [];
  for (let idx = 0; idx < Math.min(4, params.caregivers.length); idx += 1) {
    const c = params.caregivers[idx];
    const slot =
      typeof c.slot === 'number' && c.slot >= 1 && c.slot <= 4 ? c.slot : idx + 1;
    const explicitToken =
      typeof c.fcmToken === 'string' && c.fcmToken.trim()
        ? c.fcmToken.trim().slice(0, 512)
        : undefined;
    const resolvedToken =
      explicitToken ?? (await resolveStoredFcmToken(slot, params.env, params.fetchImpl));
    cleanCaregivers.push({
      slot,
      name: (c.name ?? '').trim().slice(0, 80),
      phone: (c.phone ?? '').trim().slice(0, 30),
      email: typeof c.email === 'string' ? c.email.trim().slice(0, 254) : undefined,
      telegramChatId:
        typeof c.telegramChatId === 'string' ? c.telegramChatId.trim().slice(0, 32) : undefined,
      fcmToken: resolvedToken,
      notificationConsent: Boolean(c.notificationConsent),
    });
  }

  const record: EmergencyRequestRecord = {
    emergencyId,
    idempotencyKey,
    testMode: effectiveTestMode,
    emergencyType: params.emergencyType.trim().slice(0, 120) || 'Emergency Alert',
    emergencyPhrase: params.emergencyPhrase.trim().slice(0, 500),
    userContact: {
      name: (params.userContact.name ?? '').trim().slice(0, 80),
      phone: (params.userContact.phone ?? '').trim().slice(0, 30),
    },
    location: {
      ...params.location,
      mapsUrl: buildMapsUrl(params.location),
    },
    caregivers: cleanCaregivers,
    escalationStatus: effectiveTestMode ? 'test-mode' : 'created',
    currentSlot: null,
    currentCycle: 1,
    maxCycles: 1,
    attemptCount: 0,
    callTimeoutSeconds: 20,
    callAttempts: [],
    acceptedBy: null,
    smsProvider: 'none',
    smsResults: [],
    telegramResults: [],
    emailResults: [],
    fcmResults: [],
    bridgeState: {
      status: 'idle',
      message: 'Use native Call or SMS buttons for user-confirmed voice/text contact.',
      updatedAt: nowIso,
    },
    firestoreSynced: false,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  emergencyMemoryStore.set(emergencyId, record);

  const locationSummary = formatLocationSummary(record.location);
  const mapLine = record.location.mapsUrl ? `\nMap: ${record.location.mapsUrl}` : '';
  const alertText = [
    `SpeakEase EMERGENCY (${emergencyId}): ${record.emergencyType}`,
    record.emergencyPhrase || '',
    record.userContact.name || record.userContact.phone
      ? `User: ${[record.userContact.name, record.userContact.phone].filter(Boolean).join(' - ')}`
      : '',
    `Location: ${locationSummary}${mapLine}`,
  ]
    .filter(Boolean)
    .join('\n');

  const msg91Cfg = getMsg91Config(params.env);
  const consentingSmsCaregivers = cleanCaregivers.filter((c) => Boolean(c.notificationConsent));

  const [telegramResults, emailResults, fcmResults, msg91Response] = await Promise.all([
    sendTelegramEmergencyAlerts({
      caregivers: cleanCaregivers,
      messageText: alertText,
      testMode: effectiveTestMode,
      env: params.env,
      fetchImpl: params.fetchImpl,
    }),
    sendResendEmergencyEmails({
      caregivers: cleanCaregivers,
      subject: `SpeakEase Emergency: ${record.emergencyType}`,
      messageText: alertText,
      testMode: effectiveTestMode,
      env: params.env,
    }),
    sendFcmEmergencyPushes({
      caregivers: cleanCaregivers,
      title: `SpeakEase Emergency: ${record.emergencyType}`,
      body: record.emergencyPhrase || `Location: ${locationSummary}`,
      testMode: effectiveTestMode,
      env: params.env,
    }),
    !effectiveTestMode && msg91Cfg.configured && consentingSmsCaregivers.length > 0
      ? sendMsg91EmergencySms({
          emergencyId,
          emergencyType: record.emergencyType,
          userName: record.userContact.name,
          locationText: locationSummary,
          mapsUrl: record.location.mapsUrl ?? '',
          caregivers: consentingSmsCaregivers.map((c) => ({
            slot: c.slot,
            name: c.name,
            phone: c.phone,
          })),
          env: params.env,
          fetchImpl: params.fetchImpl,
        })
      : Promise.resolve({
          configured: msg91Cfg.configured,
          results: cleanCaregivers.map((c): Msg91RecipientResult => ({
            slot: c.slot,
            name: c.name || `Caregiver ${c.slot}`,
            phone: c.phone,
            status: effectiveTestMode || !c.notificationConsent || !c.phone.trim()
              ? 'skipped'
              : 'not-configured',
            error: effectiveTestMode
              ? 'TEST MODE dry-run — no real SMS sent.'
              : !c.notificationConsent
                ? 'Caregiver notification consent not granted.'
                : !c.phone.trim()
                  ? 'No mobile number registered for this slot.'
                  : `Missing MSG91 configuration: ${msg91Cfg.missing.join(', ')}.`,
            attemptedAt: nowMs,
          })),
        }),
  ]);

  record.telegramResults = telegramResults;
  record.emailResults = emailResults;
  record.fcmResults = fcmResults;
  record.smsProvider = msg91Cfg.configured ? 'msg91' : 'none';
  record.smsResults = msg91Response.results;

  // Purge any expired/unregistered FCM tokens automatically
  for (const fcmRes of fcmResults) {
    if (fcmRes.tokenExpired) {
      await clearStoredFcmToken(fcmRes.slot, params.env, params.fetchImpl);
    }
  }

  if (effectiveTestMode) {
    record.escalationStatus = 'test-mode';
  } else {
    const anyAccepted =
      telegramResults.some((r) => r.status === 'accepted') ||
      emailResults.some((r) => r.status === 'accepted') ||
      fcmResults.some((r) => r.status === 'accepted') ||
      record.smsResults.some((r) => r.status === 'sent');
    const allUnconfiguredOrSkipped =
      [...telegramResults, ...emailResults, ...fcmResults].every(
        (r) => r.status === 'not-configured' || r.status === 'skipped',
      ) &&
      record.smsResults.every(
        (r) => r.status === 'not-configured' || r.status === 'skipped',
      );
    record.escalationStatus = anyAccepted
      ? 'accepted'
      : allUnconfiguredOrSkipped
        ? 'blocked-not-configured'
        : 'created';
  }

  recordAuditEvent(
    {
      action: 'emergency.telegram',
      actor: 'escalation-engine',
      integration: 'telegram',
      status: telegramResults.some((r) => r.status === 'accepted') ? 'ok' : 'warning',
      detail: `${emergencyId}: Telegram accepted=${telegramResults.filter((r) => r.status === 'accepted').length}, simulated=${telegramResults.filter((r) => r.status === 'simulated').length}`,
    },
    params.env,
  );
  recordAuditEvent(
    {
      action: 'emergency.email',
      actor: 'escalation-engine',
      integration: 'resend',
      status: emailResults.some((r) => r.status === 'accepted') ? 'ok' : 'warning',
      detail: `${emergencyId}: Resend accepted=${emailResults.filter((r) => r.status === 'accepted').length}, simulated=${emailResults.filter((r) => r.status === 'simulated').length}`,
    },
    params.env,
  );
  recordAuditEvent(
    {
      action: 'emergency.fcm',
      actor: 'escalation-engine',
      integration: 'firebase',
      status: fcmResults.some((r) => r.status === 'accepted') ? 'ok' : 'warning',
      detail: `${emergencyId}: FCM accepted=${fcmResults.filter((r) => r.status === 'accepted').length}, expired=${fcmResults.filter((r) => r.tokenExpired).length}, simulated=${fcmResults.filter((r) => r.status === 'simulated').length}`,
    },
    params.env,
  );

  recordAuditEvent(
    {
      action: 'emergency.create',
      actor: record.userContact.name || 'user',
      status: effectiveTestMode ? 'warning' : 'ok',
      detail: `Created ${emergencyId} (${record.emergencyType}) — mode: ${effectiveTestMode ? 'TEST' : 'PRODUCTION'}.`,
    },
    params.env,
  );

  persistQueueToDisk(params.env);
  const fsSync = await mirrorToFirestore(record, params.env, params.fetchImpl);
  if (!fsSync.ok && (params.env.VERCEL === '1' || isProductionModeActive(params.env))) {
    recordAuditEvent(
      {
        action: 'emergency.bridge',
        actor: 'escalation-engine',
        integration: 'firebase',
        status: 'error',
        detail: `${record.emergencyId}: Firestore persistence failed (${fsSync.error ?? 'unknown error'}).`,
      },
      params.env,
    );
  }

  return {
    duplicate: false,
    record,
    productionModeActive: productionActive,
  };
}

export async function processExotelWebhookEvent(params: {
  emergencyId: string;
  slot: number;
  signature: string;
  callStatus?: string;
  digits?: string;
  callSid?: string;
  env: Record<string, string | undefined>;
  fetchImpl?: typeof fetch;
}): Promise<{ statusCode: number; body: Record<string, unknown> }> {
  loadQueueFromDisk();
  const cfg = getExotelConfig(params.env);

  if (!verifyWebhookSignature(params.emergencyId, params.slot, params.signature, cfg.webhookSecret)) {
    recordAuditEvent(
      {
        action: 'webhook.rejected',
        actor: 'exotel-webhook',
        integration: 'exotel',
        status: 'error',
        detail: `Rejected unsigned/invalid webhook for ${params.emergencyId} slot ${params.slot}.`,
      },
      params.env,
    );
    return {
      statusCode: 403,
      body: { ok: false, error: 'Invalid webhook signature.' },
    };
  }

  const record = emergencyMemoryStore.get(params.emergencyId);
  if (!record) {
    return {
      statusCode: 404,
      body: { ok: false, error: `Emergency request ${params.emergencyId} not found.` },
    };
  }

  if (record.acceptedBy) {
    return {
      statusCode: 200,
      body: { ok: true, status: 'already-accepted', acceptedBy: record.acceptedBy },
    };
  }

  const nowIso = new Date().toISOString();
  const attempt = [...record.callAttempts]
    .reverse()
    .find(
      (a) =>
        a.slot === params.slot &&
        (!params.callSid || !a.callSid || a.callSid === params.callSid),
    );

  const normalizedDigits = (params.digits ?? '').replace(/[^\d]/g, '');
  const normalizedStatus = (params.callStatus ?? '').toLowerCase().trim();

  // STRICT RULE: Only DTMF "1" counts as emergency acceptance!
  if (normalizedDigits === '1') {
    const cg = record.caregivers.find((c) => c.slot === params.slot);
    if (attempt) {
      attempt.outcome = 'accepted';
      attempt.dtmfReceived = '1';
      attempt.updatedAt = nowIso;
    }
    record.acceptedBy = {
      slot: params.slot,
      name: cg?.name || `Caregiver ${params.slot}`,
      phone: cg?.phone || '',
      acceptedAt: nowIso,
      dtmfDigit: '1',
    };
    record.escalationStatus = 'accepted';
    record.currentSlot = params.slot;
    record.bridgeState = record.userContact.phone
      ? {
          status: 'idle',
          message:
            'Caregiver accepted. Ready to initiate two-way phone bridge to user callback number.',
          updatedAt: nowIso,
        }
      : {
          status: 'manual-required',
          message:
            'Caregiver accepted, but no user callback phone number is registered. Browser cannot automatically receive a PSTN phone call — share location or use another reachable phone.',
          updatedAt: nowIso,
        };
    record.updatedAt = nowIso;

    recordAuditEvent(
      {
        action: 'emergency.accept',
        actor: `caregiver-slot-${params.slot}`,
        integration: 'exotel',
        status: 'ok',
        detail: `${record.emergencyId} accepted via DTMF 1 by slot ${params.slot}. Escalation stopped.`,
      },
      params.env,
    );

    persistQueueToDisk(params.env);
    await mirrorToFirestore(record, params.env);
    return { statusCode: 200, body: { ok: true, status: 'accepted', acceptedBy: record.acceptedBy } };
  }

  // Call was answered / in-progress without pressing 1 — DO NOT accept!
  if (normalizedStatus === 'in-progress' || normalizedStatus === 'answered') {
    if (attempt) {
      attempt.outcome = 'answered-awaiting-dtmf';
      attempt.updatedAt = nowIso;
    }
    record.escalationStatus = 'answered-awaiting-dtmf';
    record.updatedAt = nowIso;
    persistQueueToDisk(params.env);
    await mirrorToFirestore(record, params.env);
    return {
      statusCode: 200,
      body: {
        ok: true,
        status: 'answered-awaiting-dtmf',
        message: 'Call answered, waiting for caregiver to press 1 to accept.',
      },
    };
  }

  // Unanswered / busy / failed / completed without DTMF 1 -> escalate to next caregiver
  if (
    normalizedStatus === 'no-answer' ||
    normalizedStatus === 'busy' ||
    normalizedStatus === 'failed' ||
    normalizedStatus === 'canceled' ||
    normalizedStatus === 'completed'
  ) {
    if (attempt) {
      attempt.outcome =
        normalizedStatus === 'busy'
          ? 'busy'
          : normalizedStatus === 'failed' || normalizedStatus === 'canceled'
            ? 'failed'
            : 'no-answer';
      attempt.updatedAt = nowIso;
    }
    await callNextCaregiverInSequence(record, params.env, params.fetchImpl);
    persistQueueToDisk(params.env);
    await mirrorToFirestore(record, params.env);
    return {
      statusCode: 200,
      body: {
        ok: true,
        escalationStatus: record.escalationStatus,
        currentSlot: record.currentSlot,
        attemptCount: record.attemptCount,
      },
    };
  }

  return {
    statusCode: 200,
    body: { ok: true, ignored: true, callStatus: normalizedStatus },
  };
}

export async function triggerTwoWayBridge(params: {
  emergencyId: string;
  env: Record<string, string | undefined>;
  fetchImpl?: typeof fetch;
}): Promise<{ ok: boolean; record?: EmergencyRequestRecord; error?: string }> {
  loadQueueFromDisk();
  const record = emergencyMemoryStore.get(params.emergencyId);
  if (!record) {
    return { ok: false, error: `Emergency ${params.emergencyId} not found.` };
  }
  if (!record.acceptedBy) {
    return {
      ok: false,
      error: 'A caregiver must accept the emergency (press 1) before bridging.',
    };
  }
  if (!record.userContact.phone.trim()) {
    record.bridgeState = {
      status: 'manual-required',
      message:
        'No user phone number is registered. Use the caregiver direct call link or nearby phone — browsers cannot automatically receive PSTN calls.',
      updatedAt: new Date().toISOString(),
    };
    persistQueueToDisk(params.env);
    return {
      ok: false,
      record,
      error: record.bridgeState.message,
    };
  }

  const res = await initiateExotelTwoWayBridge({
    emergencyId: record.emergencyId,
    caregiverPhone: record.acceptedBy.phone,
    userPhone: record.userContact.phone,
    env: params.env,
    fetchImpl: params.fetchImpl,
  });

  record.bridgeState = res.ok
    ? {
        status: 'initiated',
        callSid: res.callSid,
        message: 'Two-way phone bridge initiated via Exotel.',
        updatedAt: new Date().toISOString(),
      }
    : {
        status: 'failed',
        message: res.error ?? 'Two-way bridge failed.',
        updatedAt: new Date().toISOString(),
      };
  record.updatedAt = new Date().toISOString();
  persistQueueToDisk(params.env);
  const fsSync = await mirrorToFirestore(record, params.env, params.fetchImpl);
  if (!fsSync.ok && (params.env.VERCEL === '1' || isProductionModeActive(params.env))) {
    recordAuditEvent(
      {
        action: 'emergency.bridge',
        actor: 'escalation-engine',
        integration: 'firebase',
        status: 'error',
        detail: `${record.emergencyId}: Firestore persistence failed (${fsSync.error ?? 'unknown error'}).`,
      },
      params.env,
    );
  }

  recordAuditEvent(
    {
      action: 'emergency.bridge',
      actor: record.acceptedBy.name,
      integration: 'exotel',
      status: res.ok ? 'ok' : 'error',
      detail: `${record.emergencyId}: ${record.bridgeState.message}`,
    },
    params.env,
  );

  return { ok: res.ok, record, error: res.error };
}
