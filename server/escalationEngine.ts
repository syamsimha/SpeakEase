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
import { writeFirestoreDocument } from './firebaseAdminRest.ts';
import { sendMsg91EmergencySms, type Msg91RecipientResult } from './msg91Service.ts';
import { isProductionModeActive } from './secretStore.ts';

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
  if (env.VERCEL === '1') return;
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
): Promise<void> {
  const res = await writeFirestoreDocument(
    'emergencyRequests',
    record.emergencyId,
    {
      ...record,
    } as unknown as Record<string, unknown>,
    env,
  );
  record.firestoreSynced = res.ok;
}

function generateEmergencyId(): string {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `SE-${datePart}-${rand}`;
}

export function getEmergencyRecord(
  emergencyId: string,
): EmergencyRequestRecord | null {
  loadQueueFromDisk();
  return emergencyMemoryStore.get(emergencyId) ?? null;
}

export function listEmergencyRecords(limit = 20): EmergencyRequestRecord[] {
  loadQueueFromDisk();
  return Array.from(emergencyMemoryStore.values())
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, Math.max(1, Math.min(100, limit)));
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
    return `https://www.google.com/maps?q=${loc.latitude.toFixed(6)},${loc.longitude.toFixed(6)}`;
  }
  if (loc.manualAddress?.trim()) {
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(loc.manualAddress.trim())}`;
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
  record: EmergencyRequestRecord;
  productionModeActive: boolean;
}> {
  loadQueueFromDisk();
  const productionActive = isProductionModeActive(params.env);
  const effectiveTestMode = Boolean(params.testMode) || !productionActive;

  const idempotencyKey = `${params.userContact.phone || 'anon'}:${params.emergencyType}:${effectiveTestMode ? 'test' : 'prod'}`;
  const existing = findRecentDuplicate(idempotencyKey);
  if (existing) {
    return {
      duplicate: true,
      record: existing,
      productionModeActive: productionActive,
    };
  }

  const nowIso = new Date().toISOString();
  const emergencyId = generateEmergencyId();
  const cleanCaregivers = params.caregivers
    .slice(0, 4)
    .map((c, idx) => ({
      slot: typeof c.slot === 'number' && c.slot >= 1 && c.slot <= 4 ? c.slot : idx + 1,
      name: (c.name ?? '').trim(),
      phone: (c.phone ?? '').trim(),
    }));

  const record: EmergencyRequestRecord = {
    emergencyId,
    idempotencyKey,
    testMode: effectiveTestMode,
    emergencyType: params.emergencyType.trim() || 'Emergency Alert',
    emergencyPhrase: params.emergencyPhrase.trim(),
    userContact: {
      name: (params.userContact.name ?? '').trim(),
      phone: (params.userContact.phone ?? '').trim(),
    },
    location: {
      ...params.location,
      mapsUrl: buildMapsUrl(params.location),
    },
    caregivers: cleanCaregivers,
    escalationStatus: effectiveTestMode ? 'test-mode' : 'created',
    currentSlot: null,
    currentCycle: 1,
    maxCycles: 2,
    attemptCount: 0,
    callTimeoutSeconds: 20,
    callAttempts: [],
    acceptedBy: null,
    smsProvider: 'msg91',
    smsResults: [],
    bridgeState: {
      status: 'idle',
      message: 'Waiting for a caregiver to accept (Press 1).',
      updatedAt: nowIso,
    },
    firestoreSynced: false,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  emergencyMemoryStore.set(emergencyId, record);

  if (effectiveTestMode) {
    record.smsResults = cleanCaregivers.map((cg) => ({
      slot: cg.slot,
      name: cg.name || `Caregiver ${cg.slot}`,
      phone: cg.phone,
      status: cg.phone ? 'not-configured' : 'skipped',
      error: cg.phone
        ? 'TEST MODE dry-run — no real MSG91 SMS sent.'
        : 'No mobile number registered for this slot.',
      attemptedAt: Date.now(),
    }));
    await callNextCaregiverInSequence(record, params.env, params.fetchImpl);
    record.escalationStatus = 'test-mode';
  } else {
    // 1. Send MSG91 SMS alerts to all configured caregivers
    const smsRes = await sendMsg91EmergencySms({
      emergencyId,
      emergencyType: record.emergencyType,
      userName: record.userContact.name,
      locationText: formatLocationSummary(record.location),
      mapsUrl: record.location.mapsUrl ?? '',
      caregivers: cleanCaregivers,
      env: params.env,
      fetchImpl: params.fetchImpl,
    });
    record.smsResults = smsRes.results;
    recordAuditEvent(
      {
        action: 'emergency.sms',
        actor: 'escalation-engine',
        integration: 'msg91',
        status: smsRes.configured ? 'ok' : 'warning',
        detail: `${emergencyId}: MSG91 sent ${smsRes.results.filter((r) => r.status === 'sent').length} SMS messages.`,
      },
      params.env,
    );

    // 2. Initiate Exotel sequential call starting at Caregiver 1 (20s timeout)
    const exotelCfg = getExotelConfig(params.env);
    if (!exotelCfg.configured) {
      record.escalationStatus = 'blocked-not-configured';
      record.callAttempts.push({
        attemptNumber: 1,
        cycle: 1,
        slot: cleanCaregivers[0]?.slot ?? 1,
        name: cleanCaregivers[0]?.name || 'Caregiver 1',
        phone: cleanCaregivers[0]?.phone || '',
        startedAt: nowIso,
        updatedAt: nowIso,
        outcome: 'not-configured',
        error: `Exotel not configured (missing: ${exotelCfg.missing.join(', ')}).`,
      });
    } else {
      await callNextCaregiverInSequence(record, params.env, params.fetchImpl);
    }
  }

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
  await mirrorToFirestore(record, params.env);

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
  await mirrorToFirestore(record, params.env);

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
