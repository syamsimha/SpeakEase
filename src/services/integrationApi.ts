import { getFirebaseSession } from './firebaseClient';

export type IntegrationId =
  | 'firebase'
  | 'telegram'
  | 'resend'
  | 'exotel'
  | 'msg91'
  | 'googleMaps'
  | 'system';

export interface SecretFieldMetadata {
  key: string;
  integration: IntegrationId;
  label: string;
  description: string;
  required: boolean;
  sensitive: boolean;
  multiline?: boolean;
  placeholder?: string;
  configured: boolean;
  source: 'encrypted-store' | 'env' | 'missing';
  maskedValue: string;
  updatedAt?: string;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  action: string;
  actor: string;
  integration?: string;
  fields?: string[];
  status: 'ok' | 'warning' | 'error';
  detail: string;
}

export interface IntegrationValidationResult {
  integration: IntegrationId;
  name: string;
  configured: boolean;
  connected: boolean;
  status: 'connected' | 'not-configured' | 'failed' | 'optional-ok';
  message: string;
  missingFields: string[];
  checkedAt: string;
}

export interface ValidationAllReport {
  checkedAt: string;
  allCriticalPassed: boolean;
  results: IntegrationValidationResult[];
  missingCriticalFields: string[];
}

export interface BackendHealthStatus {
  ok: boolean;
  service?: string;
  timestamp?: string;
  adminAuth?: { configured: boolean; modes: string[] };
  encryptedStore?: { available: boolean; reason?: string };
  firebaseConfigured?: boolean;
  telegramConfigured?: boolean;
  resendConfigured?: boolean;
  fcmConfigured?: boolean;
  exotelConfigured?: boolean;
  msg91Configured?: boolean;
  productionModeEnabled?: boolean;
  error?: string;
}

export interface AdminConfigResponse {
  ok: boolean;
  authenticated: boolean;
  actor?: string;
  authMethod?: string;
  authConfigured: boolean;
  authModes: string[];
  encryptedStore: { available: boolean; reason?: string };
  productionModeEnabled: boolean;
  fields?: SecretFieldMetadata[];
  auditLogs?: AuditLogEntry[];
  error?: string;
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
  outcome: string;
  dtmfReceived?: string;
  error?: string;
}

export interface EscalationRecord {
  emergencyId: string;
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
  escalationStatus: string;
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
  smsProvider: string;
  smsResults: Array<{
    slot: number;
    name: string;
    phone: string;
    status: string;
    providerMessageId?: string;
    error?: string;
  }>;
  telegramResults?: Array<{
    slot: number;
    name: string;
    chatId: string;
    status: string;
    messageId?: number;
    error?: string;
  }>;
  emailResults?: Array<{
    slot: number;
    name: string;
    email: string;
    status: string;
    emailId?: string;
    error?: string;
  }>;
  fcmResults?: Array<{
    slot: number;
    name: string;
    status: string;
    messageId?: string;
    tokenExpired?: boolean;
    error?: string;
  }>;
  bridgeState: {
    status: string;
    callSid?: string;
    message: string;
    updatedAt: string;
  };
  firestoreSynced: boolean;
  createdAt: string;
  updatedAt: string;
}

function getAuthHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
  };
  const fbSession = getFirebaseSession();
  if (fbSession?.idToken) {
    headers.Authorization = `Bearer ${fbSession.idToken}`;
  }
  return headers;
}

export async function fetchBackendHealth(): Promise<BackendHealthStatus> {
  try {
    const res = await fetch('/api/health', {
      method: 'GET',
      headers: { Accept: 'application/json' },
      cache: 'no-store',
    });
    if (!res.ok) {
      return { ok: false, error: `Backend returned HTTP ${res.status}.` };
    }
    const contentType = res.headers.get('content-type') ?? '';
    if (!contentType.includes('application/json')) {
      return { ok: false, error: 'Backend API endpoint returned non-JSON response.' };
    }
    return (await res.json()) as BackendHealthStatus;
  } catch {
    return { ok: false, error: 'Backend server is unreachable.' };
  }
}

export async function fetchAdminConfig(): Promise<AdminConfigResponse> {
  const res = await fetch('/api/admin-config', {
    method: 'GET',
    headers: getAuthHeaders(),
    credentials: 'same-origin',
    cache: 'no-store',
  });
  return (await res.json()) as AdminConfigResponse;
}

export async function adminLogin(password: string): Promise<{ ok: boolean; error?: string }> {
  const res = await fetch('/api/admin-config', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    credentials: 'same-origin',
    body: JSON.stringify({ action: 'login', password }),
  });
  return (await res.json()) as { ok: boolean; error?: string };
}

export async function adminLogout(): Promise<void> {
  await fetch('/api/admin-config', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    credentials: 'same-origin',
    body: JSON.stringify({ action: 'logout' }),
  });
}

export async function saveAdminSecrets(
  secrets: Record<string, string>,
): Promise<{
  ok: boolean;
  updatedKeys?: string[];
  fields?: SecretFieldMetadata[];
  auditLogs?: AuditLogEntry[];
  error?: string;
}> {
  const res = await fetch('/api/admin-config', {
    method: 'PUT',
    headers: { ...getAuthHeaders(), 'Content-Type': 'application/json' },
    credentials: 'same-origin',
    body: JSON.stringify({ secrets }),
  });
  return (await res.json()) as {
    ok: boolean;
    updatedKeys?: string[];
    fields?: SecretFieldMetadata[];
    auditLogs?: AuditLogEntry[];
    error?: string;
  };
}

export async function deleteAdminSecrets(
  keys: string[],
): Promise<{
  ok: boolean;
  deletedKeys?: string[];
  fields?: SecretFieldMetadata[];
  auditLogs?: AuditLogEntry[];
  error?: string;
}> {
  const res = await fetch('/api/admin-config', {
    method: 'DELETE',
    headers: { ...getAuthHeaders(), 'Content-Type': 'application/json' },
    credentials: 'same-origin',
    body: JSON.stringify({ keys }),
  });
  return (await res.json()) as {
    ok: boolean;
    deletedKeys?: string[];
    fields?: SecretFieldMetadata[];
    auditLogs?: AuditLogEntry[];
    error?: string;
  };
}

export async function validateSingleIntegration(
  integration: IntegrationId,
): Promise<{ ok: boolean; result?: IntegrationValidationResult; error?: string }> {
  const res = await fetch('/api/admin-config', {
    method: 'POST',
    headers: { ...getAuthHeaders(), 'Content-Type': 'application/json' },
    credentials: 'same-origin',
    body: JSON.stringify({ action: 'validate-one', integration }),
  });
  return (await res.json()) as {
    ok: boolean;
    result?: IntegrationValidationResult;
    error?: string;
  };
}

export async function validateAllIntegrationsApi(): Promise<{
  ok: boolean;
  report?: ValidationAllReport;
  error?: string;
}> {
  const res = await fetch('/api/admin-config', {
    method: 'POST',
    headers: { ...getAuthHeaders(), 'Content-Type': 'application/json' },
    credentials: 'same-origin',
    body: JSON.stringify({ action: 'validate-all' }),
  });
  return (await res.json()) as {
    ok: boolean;
    report?: ValidationAllReport;
    error?: string;
  };
}

export async function toggleProductionModeApi(
  enable: boolean,
): Promise<{
  ok: boolean;
  productionModeEnabled?: boolean;
  error?: string;
  report?: ValidationAllReport;
}> {
  const res = await fetch('/api/admin-config', {
    method: 'POST',
    headers: { ...getAuthHeaders(), 'Content-Type': 'application/json' },
    credentials: 'same-origin',
    body: JSON.stringify({
      action: enable ? 'enable-production' : 'disable-production',
    }),
  });
  return (await res.json()) as {
    ok: boolean;
    productionModeEnabled?: boolean;
    error?: string;
    report?: ValidationAllReport;
  };
}

export async function startEmergencyEscalationApi(payload: {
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
  caregivers: Array<{ slot: number; name: string; phone: string }>;
  testMode?: boolean;
}): Promise<{
  ok: boolean;
  duplicate?: boolean;
  productionModeActive?: boolean;
  record?: EscalationRecord;
  error?: string;
}> {
  const res = await fetch('/api/emergency-escalate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(payload),
  });
  return (await res.json()) as {
    ok: boolean;
    duplicate?: boolean;
    productionModeActive?: boolean;
    record?: EscalationRecord;
    error?: string;
  };
}

export async function fetchEscalationById(
  emergencyId: string,
): Promise<{ ok: boolean; record?: EscalationRecord; error?: string }> {
  const res = await fetch(
    `/api/emergency-escalate?id=${encodeURIComponent(emergencyId)}`,
    { method: 'GET', headers: { Accept: 'application/json' }, cache: 'no-store' },
  );
  return (await res.json()) as {
    ok: boolean;
    record?: EscalationRecord;
    error?: string;
  };
}

export async function initiateTwoWayBridgeApi(
  emergencyId: string,
): Promise<{ ok: boolean; record?: EscalationRecord; error?: string }> {
  const res = await fetch('/api/emergency-escalate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ action: 'bridge', emergencyId }),
  });
  return (await res.json()) as {
    ok: boolean;
    record?: EscalationRecord;
    error?: string;
  };
}
