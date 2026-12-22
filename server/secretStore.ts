import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export type IntegrationId =
  | 'firebase'
  | 'telegram'
  | 'resend'
  | 'exotel'
  | 'msg91'
  | 'googleMaps'
  | 'system';

export interface SecretFieldDefinition {
  key: string;
  integration: IntegrationId;
  label: string;
  description: string;
  required: boolean;
  sensitive: boolean;
  multiline?: boolean;
  placeholder?: string;
}

export const SECRET_FIELD_DEFINITIONS: SecretFieldDefinition[] = [
  // Firebase
  {
    key: 'FIREBASE_PROJECT_ID',
    integration: 'firebase',
    label: 'Firebase Project ID',
    description: 'Your Google Cloud / Firebase project ID.',
    required: true,
    sensitive: false,
    placeholder: 'my-speakease-project',
  },
  {
    key: 'FIREBASE_WEB_API_KEY',
    integration: 'firebase',
    label: 'Firebase Web API Key',
    description: 'Public Web API key from Firebase Project Settings (served via runtime config, never hardcoded).',
    required: true,
    sensitive: true,
    placeholder: 'AIza...',
  },
  {
    key: 'FIREBASE_AUTH_DOMAIN',
    integration: 'firebase',
    label: 'Firebase Auth Domain',
    description: 'Auth domain from Firebase web configuration.',
    required: false,
    sensitive: false,
    placeholder: 'my-speakease-project.firebaseapp.com',
  },
  {
    key: 'FIREBASE_APP_ID',
    integration: 'firebase',
    label: 'Firebase App ID',
    description: 'Web App ID from Firebase Project Settings.',
    required: false,
    sensitive: false,
    placeholder: '1:123456:web:abcdef',
  },
  {
    key: 'FIREBASE_VAPID_KEY',
    integration: 'firebase',
    label: 'Firebase Web Push VAPID Key',
    description: 'Public Web Push certificate key from Firebase Cloud Messaging settings.',
    required: false,
    sensitive: false,
    placeholder: 'B...',
  },
  {
    key: 'FIREBASE_SERVICE_ACCOUNT_JSON',
    integration: 'firebase',
    label: 'Firebase Service Account JSON',
    description: 'Server-only service account JSON for authenticated Cloud Firestore writes and audit logs.',
    required: false,
    sensitive: true,
    multiline: true,
    placeholder: '{"type":"service_account",...}',
  },

  // Exotel
  {
    key: 'EXOTEL_ACCOUNT_SID',
    integration: 'exotel',
    label: 'Exotel Account SID',
    description: 'Your Exotel account SID.',
    required: true,
    sensitive: false,
    placeholder: 'your_exotel_sid',
  },
  {
    key: 'EXOTEL_API_KEY',
    integration: 'exotel',
    label: 'Exotel API Key',
    description: 'API Key from Exotel Developer Console.',
    required: true,
    sensitive: true,
  },
  {
    key: 'EXOTEL_API_TOKEN',
    integration: 'exotel',
    label: 'Exotel API Token',
    description: 'API Token from Exotel Developer Console.',
    required: true,
    sensitive: true,
  },
  {
    key: 'EXOTEL_CALLER_ID',
    integration: 'exotel',
    label: 'Exotel Caller ID (ExoPhone)',
    description: 'Verified virtual ExoPhone number used for outbound emergency calls.',
    required: true,
    sensitive: false,
    placeholder: '0XXXXXXXXXX',
  },
  {
    key: 'EXOTEL_APP_URL',
    integration: 'exotel',
    label: 'Exotel App / Flow URL',
    description: 'Exotel IVR Flow URL that plays the emergency announcement and gathers DTMF digit 1 to accept.',
    required: true,
    sensitive: false,
    placeholder: 'http://my.exotel.com/EXOTEL_SID/exoml/start_voice/APP_ID',
  },
  {
    key: 'EXOTEL_SUBDOMAIN',
    integration: 'exotel',
    label: 'Exotel API Subdomain',
    description: 'API cluster host (default: api.exotel.com for Singapore or api.in.exotel.com for Mumbai).',
    required: false,
    sensitive: false,
    placeholder: 'api.in.exotel.com',
  },
  {
    key: 'EXOTEL_WEBHOOK_SECRET',
    integration: 'exotel',
    label: 'Exotel Webhook Signing Secret',
    description: 'Secret used to HMAC-sign and verify Exotel status & DTMF callbacks.',
    required: true,
    sensitive: true,
  },

  // MSG91
  {
    key: 'MSG91_AUTH_KEY',
    integration: 'msg91',
    label: 'MSG91 Auth Key',
    description: 'Server-side API Auth Key from MSG91 dashboard.',
    required: true,
    sensitive: true,
  },
  {
    key: 'MSG91_SENDER_ID',
    integration: 'msg91',
    label: 'MSG91 DLT Sender ID',
    description: 'Approved 6-character Indian DLT Sender ID.',
    required: true,
    sensitive: false,
    placeholder: 'SPKEAS',
  },
  {
    key: 'MSG91_TEMPLATE_ID',
    integration: 'msg91',
    label: 'MSG91 DLT Flow / Template ID',
    description: 'Approved DLT template ID for emergency SMS alerts.',
    required: true,
    sensitive: false,
  },

  // Google Maps
  {
    key: 'GOOGLE_MAPS_API_KEY',
    integration: 'googleMaps',
    label: 'Google Maps API Key (Optional)',
    description: 'Optional key for Geocoding/Static maps. Basic Google Maps GPS links work without a key.',
    required: false,
    sensitive: true,
  },

  // Telegram Bot API (Free Caregiver Alerts)
  {
    key: 'TELEGRAM_BOT_TOKEN',
    integration: 'telegram',
    label: 'Telegram Bot Token',
    description: 'Bot token from @BotFather on Telegram (server-only).',
    required: true,
    sensitive: true,
    placeholder: '123456789:AA...',
  },

  // Resend (Free Tier Email Alerts)
  {
    key: 'RESEND_API_KEY',
    integration: 'resend',
    label: 'Resend API Key',
    description: 'Server-only API key from Resend dashboard (re_...).',
    required: true,
    sensitive: true,
    placeholder: 're_...',
  },
  {
    key: 'RESEND_FROM_EMAIL',
    integration: 'resend',
    label: 'Resend Verified Sender Email',
    description: 'Verified sender address (e.g. alerts@yourdomain.com or onboarding@resend.dev for sandbox testing).',
    required: true,
    sensitive: false,
    placeholder: 'alerts@yourdomain.com',
  },

  // System / Public Base URL & Distributed Rate Limiting
  {
    key: 'PUBLIC_APP_BASE_URL',
    integration: 'system',
    label: 'Public Backend Base URL',
    description: 'HTTPS URL reachable by webhooks (e.g. https://your-app.vercel.app).',
    required: false,
    sensitive: false,
    placeholder: 'https://your-speakease-app.vercel.app',
  },
  {
    key: 'UPSTASH_REDIS_REST_URL',
    integration: 'system',
    label: 'Upstash Redis REST URL',
    description: 'Upstash Redis REST endpoint for distributed serverless rate limiting.',
    required: false,
    sensitive: false,
    placeholder: 'https://your-db.upstash.io',
  },
  {
    key: 'UPSTASH_REDIS_REST_TOKEN',
    integration: 'system',
    label: 'Upstash Redis REST Token',
    description: 'Server-only Upstash Redis REST token.',
    required: false,
    sensitive: true,
  },
];

export const ALLOWED_SECRET_KEYS = new Set(
  SECRET_FIELD_DEFINITIONS.map((d) => d.key),
);

interface EncryptedSecretFile {
  version: 1;
  algorithm: 'aes-256-gcm';
  iv: string;
  authTag: string;
  ciphertext: string;
  updatedAt: string;
  keyUpdatedAt: Record<string, string>;
}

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

export interface RuntimeConfigSnapshot {
  productionModeEnabled: boolean;
  productionEnabledAt?: string;
  productionEnabledBy?: string;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const SECRET_FILE_PATH = path.join(DATA_DIR, 'secrets.enc.json');
const RUNTIME_CONFIG_PATH = path.join(DATA_DIR, 'runtime-config.json');

function getMasterKeyBuffer(env: Record<string, string | undefined>): Buffer | null {
  const raw = (env.SPEAKEASE_MASTER_KEY ?? '').trim();
  if (!raw) return null;

  // Accept 64-char hex or base64 encoding of 32 bytes
  if (/^[0-9a-fA-F]{64}$/.test(raw)) {
    return Buffer.from(raw, 'hex');
  }
  try {
    const decoded = Buffer.from(raw, 'base64');
    if (decoded.length === 32) return decoded;
  } catch {
    // Invalid base64
  }
  return null;
}

export function isEncryptedStoreAvailable(
  env: Record<string, string | undefined>,
): { available: boolean; reason?: string } {
  const masterKey = getMasterKeyBuffer(env);
  if (!masterKey) {
    return {
      available: false,
      reason:
        'SPEAKEASE_MASTER_KEY (32-byte hex or base64 key) is not configured on the server. Refusing insecure plaintext storage. Set SPEAKEASE_MASTER_KEY in .env for encrypted local storage, or manage secrets via Vercel Environment Variables / Google Secret Manager in production.',
    };
  }
  if (env.VERCEL === '1') {
    return {
      available: false,
      reason:
        'Running on read-only serverless filesystem (Vercel). Please update secrets in Vercel Project Settings → Environment Variables or connect Google Secret Manager, then redeploy.',
    };
  }
  return { available: true };
}

function readEncryptedFile(
  env: Record<string, string | undefined>,
): { values: Record<string, string>; keyUpdatedAt: Record<string, string>; updatedAt?: string } {
  const masterKey = getMasterKeyBuffer(env);
  if (!masterKey || !fs.existsSync(SECRET_FILE_PATH)) {
    return { values: {}, keyUpdatedAt: {} };
  }
  try {
    const parsed = JSON.parse(
      fs.readFileSync(SECRET_FILE_PATH, 'utf-8'),
    ) as EncryptedSecretFile;
    if (
      parsed.version !== 1 ||
      parsed.algorithm !== 'aes-256-gcm' ||
      !parsed.iv ||
      !parsed.authTag ||
      !parsed.ciphertext
    ) {
      return { values: {}, keyUpdatedAt: {} };
    }
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      masterKey,
      Buffer.from(parsed.iv, 'base64'),
    );
    decipher.setAuthTag(Buffer.from(parsed.authTag, 'base64'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(parsed.ciphertext, 'base64')),
      decipher.final(),
    ]).toString('utf-8');
    const values = JSON.parse(decrypted) as Record<string, string>;
    return {
      values: typeof values === 'object' && values ? values : {},
      keyUpdatedAt: parsed.keyUpdatedAt ?? {},
      updatedAt: parsed.updatedAt,
    };
  } catch {
    return { values: {}, keyUpdatedAt: {} };
  }
}

function writeEncryptedFile(
  env: Record<string, string | undefined>,
  values: Record<string, string>,
  keyUpdatedAt: Record<string, string>,
): { ok: boolean; error?: string } {
  const availability = isEncryptedStoreAvailable(env);
  if (!availability.available) {
    return { ok: false, error: availability.reason };
  }
  const masterKey = getMasterKeyBuffer(env)!;
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', masterKey, iv);
    const ciphertext = Buffer.concat([
      cipher.update(JSON.stringify(values), 'utf-8'),
      cipher.final(),
    ]);
    const authTag = cipher.getAuthTag();
    const record: EncryptedSecretFile = {
      version: 1,
      algorithm: 'aes-256-gcm',
      iv: iv.toString('base64'),
      authTag: authTag.toString('base64'),
      ciphertext: ciphertext.toString('base64'),
      updatedAt: new Date().toISOString(),
      keyUpdatedAt,
    };
    fs.writeFileSync(SECRET_FILE_PATH, JSON.stringify(record, null, 2), {
      encoding: 'utf-8',
      mode: 0o600,
    });
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? `Failed to write encrypted secret store: ${err.message}`
          : 'Failed to write encrypted secret store.',
    };
  }
}

export function maskSecretValue(value: string, sensitive: boolean): string {
  const trimmed = value.trim();
  if (!trimmed) return '';
  if (!sensitive) {
    if (trimmed.length <= 16) return trimmed;
    return `${trimmed.slice(0, 6)}••••${trimmed.slice(-4)}`;
  }
  if (trimmed.length <= 4) return '••••';
  return `••••••••${trimmed.slice(-4)}`;
}

export function resolveAllSecrets(
  env: Record<string, string | undefined>,
): Record<string, string> {
  const store = readEncryptedFile(env);
  const merged: Record<string, string> = {};

  for (const def of SECRET_FIELD_DEFINITIONS) {
    const storeVal = (store.values[def.key] ?? '').trim();
    const envVal = (env[def.key] ?? '').trim();
    if (storeVal) {
      merged[def.key] = storeVal;
    } else if (envVal) {
      merged[def.key] = envVal;
    }
  }
  return merged;
}

export function getSecretMetadataList(
  env: Record<string, string | undefined>,
): SecretFieldMetadata[] {
  const store = readEncryptedFile(env);
  return SECRET_FIELD_DEFINITIONS.map((def) => {
    const storeVal = (store.values[def.key] ?? '').trim();
    const envVal = (env[def.key] ?? '').trim();

    if (storeVal) {
      return {
        ...def,
        configured: true,
        source: 'encrypted-store',
        maskedValue: maskSecretValue(storeVal, def.sensitive),
        updatedAt: store.keyUpdatedAt[def.key] ?? store.updatedAt,
      };
    }
    if (envVal) {
      return {
        ...def,
        configured: true,
        source: 'env',
        maskedValue: maskSecretValue(envVal, def.sensitive),
      };
    }
    return {
      ...def,
      configured: false,
      source: 'missing',
      maskedValue: '',
    };
  });
}

export function upsertSecrets(
  env: Record<string, string | undefined>,
  updates: Record<string, string>,
): { ok: boolean; updatedKeys: string[]; error?: string } {
  const store = readEncryptedFile(env);
  const nextValues = { ...store.values };
  const nextTimestamps = { ...store.keyUpdatedAt };
  const updatedKeys: string[] = [];
  const now = new Date().toISOString();

  for (const [key, rawVal] of Object.entries(updates)) {
    if (!ALLOWED_SECRET_KEYS.has(key)) continue;
    if (typeof rawVal !== 'string') continue;
    const trimmed = rawVal.trim();
    if (!trimmed) continue;
    nextValues[key] = trimmed;
    nextTimestamps[key] = now;
    updatedKeys.push(key);
  }

  if (updatedKeys.length === 0) {
    return { ok: true, updatedKeys: [] };
  }

  const writeResult = writeEncryptedFile(env, nextValues, nextTimestamps);
  if (!writeResult.ok) {
    return { ok: false, updatedKeys: [], error: writeResult.error };
  }
  return { ok: true, updatedKeys };
}

export function deleteSecrets(
  env: Record<string, string | undefined>,
  keys: string[],
): { ok: boolean; deletedKeys: string[]; error?: string } {
  const store = readEncryptedFile(env);
  const nextValues = { ...store.values };
  const nextTimestamps = { ...store.keyUpdatedAt };
  const deletedKeys: string[] = [];

  for (const key of keys) {
    if (!ALLOWED_SECRET_KEYS.has(key)) continue;
    if (key in nextValues) {
      delete nextValues[key];
      delete nextTimestamps[key];
      deletedKeys.push(key);
    }
  }

  if (deletedKeys.length === 0) {
    return { ok: true, deletedKeys: [] };
  }

  const writeResult = writeEncryptedFile(env, nextValues, nextTimestamps);
  if (!writeResult.ok) {
    return { ok: false, deletedKeys: [], error: writeResult.error };
  }
  return { ok: true, deletedKeys };
}

export function getPublicFirebaseWebConfig(
  env: Record<string, string | undefined>,
): {
  configured: boolean;
  projectId: string;
  apiKey: string;
  authDomain: string;
  appId: string;
  vapidKey: string;
} {
  const secrets = resolveAllSecrets(env);
  const projectId = secrets.FIREBASE_PROJECT_ID ?? '';
  const apiKey = secrets.FIREBASE_WEB_API_KEY ?? '';
  return {
    configured: Boolean(projectId && apiKey),
    projectId,
    apiKey,
    authDomain:
      secrets.FIREBASE_AUTH_DOMAIN ||
      (projectId ? `${projectId}.firebaseapp.com` : ''),
    appId: secrets.FIREBASE_APP_ID ?? '',
    vapidKey: secrets.FIREBASE_VAPID_KEY ?? '',
  };
}

export function readRuntimeConfig(): RuntimeConfigSnapshot {
  try {
    if (!fs.existsSync(RUNTIME_CONFIG_PATH)) {
      return { productionModeEnabled: false };
    }
    const parsed = JSON.parse(
      fs.readFileSync(RUNTIME_CONFIG_PATH, 'utf-8'),
    ) as Partial<RuntimeConfigSnapshot>;
    return {
      productionModeEnabled: Boolean(parsed.productionModeEnabled),
      productionEnabledAt: parsed.productionEnabledAt,
      productionEnabledBy: parsed.productionEnabledBy,
    };
  } catch {
    return { productionModeEnabled: false };
  }
}

export function writeRuntimeConfig(
  snapshot: RuntimeConfigSnapshot,
  env: Record<string, string | undefined>,
): { ok: boolean; error?: string } {
  if (env.VERCEL === '1') {
    return {
      ok: false,
      error:
        'Production mode flag cannot be persisted on Vercel read-only filesystem. Set SPEAKEASE_PRODUCTION_MODE=true in Vercel Environment Variables after all checks pass.',
    };
  }
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(RUNTIME_CONFIG_PATH, JSON.stringify(snapshot, null, 2), {
      encoding: 'utf-8',
      mode: 0o600,
    });
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : 'Failed to save runtime configuration.',
    };
  }
}

export function isProductionModeActive(
  env: Record<string, string | undefined>,
): boolean {
  if ((env.SPEAKEASE_PRODUCTION_MODE ?? '').toLowerCase() === 'true') {
    return true;
  }
  return readRuntimeConfig().productionModeEnabled;
}
