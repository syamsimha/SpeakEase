import crypto from 'node:crypto';
import { resolveAllSecrets } from './secretStore.ts';

export interface FcmConfig {
  configured: boolean;
  projectId: string;
  vapidKey: string;
  missing: string[];
}

export interface FcmCaregiverTarget {
  slot: number;
  name: string;
  fcmToken?: string;
  notificationConsent?: boolean;
}

export interface FcmRecipientResult {
  slot: number;
  name: string;
  status: 'accepted' | 'failed' | 'not-configured' | 'skipped' | 'simulated' | 'token-expired';
  messageId?: string;
  tokenExpired?: boolean;
  error?: string;
}

interface ServiceAccountJson {
  project_id?: string;
  client_email?: string;
  private_key?: string;
}

function parseServiceAccount(raw: string): ServiceAccountJson | null {
  if (!raw.trim()) return null;
  try {
    const parsed = JSON.parse(raw) as ServiceAccountJson;
    if (parsed.client_email && parsed.private_key) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function getFcmConfig(env: Record<string, string | undefined>): FcmConfig {
  const secrets = resolveAllSecrets(env);
  const projectId = (secrets.FIREBASE_PROJECT_ID ?? '').trim();
  const vapidKey = (secrets.FIREBASE_VAPID_KEY ?? '').trim();
  const sa = parseServiceAccount(secrets.FIREBASE_SERVICE_ACCOUNT_JSON ?? '');

  const missing: string[] = [];
  if (!projectId) missing.push('FIREBASE_PROJECT_ID');
  if (!sa) missing.push('FIREBASE_SERVICE_ACCOUNT_JSON');

  return {
    configured: missing.length === 0,
    projectId,
    vapidKey,
    missing,
  };
}

async function getFcmAccessToken(sa: ServiceAccountJson): Promise<string | null> {
  if (!sa.client_email || !sa.private_key) return null;
  const now = Math.floor(Date.now() / 1000);
  const header = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).toString('base64url');
  const claim = Buffer.from(
    JSON.stringify({
      iss: sa.client_email,
      scope: 'https://www.googleapis.com/auth/firebase.messaging',
      aud: 'https://oauth2.googleapis.com/token',
      iat: now,
      exp: now + 3600,
    }),
  ).toString('base64url');

  const signer = crypto.createSign('RSA-SHA256');
  signer.update(`${header}.${claim}`);
  const signature = signer.sign(sa.private_key, 'base64url');
  const jwt = `${header}.${claim}.${signature}`;

  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: jwt,
    }),
    signal: AbortSignal.timeout(8000),
  });
  if (!tokenRes.ok) return null;
  const data = (await tokenRes.json()) as { access_token?: string };
  return data.access_token ?? null;
}

export async function sendFcmEmergencyPushes(params: {
  caregivers: FcmCaregiverTarget[];
  title: string;
  body: string;
  testMode: boolean;
  env: Record<string, string | undefined>;
}): Promise<FcmRecipientResult[]> {
  const secrets = resolveAllSecrets(params.env);
  const cfg = getFcmConfig(params.env);
  const results: FcmRecipientResult[] = [];

  let accessToken: string | null = null;
  if (!params.testMode && cfg.configured) {
    const sa = parseServiceAccount(secrets.FIREBASE_SERVICE_ACCOUNT_JSON ?? '');
    if (sa) {
      try {
        accessToken = await getFcmAccessToken(sa);
      } catch {
        accessToken = null;
      }
    }
  }

  for (const cg of params.caregivers) {
    const token = (cg.fcmToken ?? '').trim();
    if (!cg.notificationConsent) {
      results.push({
        slot: cg.slot,
        name: cg.name,
        status: 'skipped',
        error: 'Caregiver notification consent not granted.',
      });
      continue;
    }

    if (!token) {
      results.push({
        slot: cg.slot,
        name: cg.name,
        status: 'skipped',
        error: 'No FCM browser push token registered for caregiver.',
      });
      continue;
    }

    if (params.testMode) {
      results.push({
        slot: cg.slot,
        name: cg.name,
        status: 'simulated',
      });
      continue;
    }

    if (!cfg.configured || !accessToken) {
      results.push({
        slot: cg.slot,
        name: cg.name,
        status: 'not-configured',
        error: cfg.missing.length
          ? `Missing FCM config: ${cfg.missing.join(', ')}`
          : 'Failed to obtain Firebase OAuth access token.',
      });
      continue;
    }

    try {
      const response = await fetch(
        `https://fcm.googleapis.com/v1/projects/${cfg.projectId}/messages:send`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            message: {
              token,
              notification: {
                title: params.title.slice(0, 120),
                body: params.body.slice(0, 1000),
              },
            },
          }),
          signal: AbortSignal.timeout(8000),
        },
      );
      const data = (await response.json().catch(() => ({}))) as {
        name?: string;
        error?: { status?: string; message?: string };
      };
      if (response.ok && data.name) {
        results.push({
          slot: cg.slot,
          name: cg.name,
          status: 'accepted',
          messageId: data.name,
        });
      } else {
        const errStatus = data.error?.status ?? '';
        const expired =
          errStatus === 'UNREGISTERED' ||
          errStatus === 'NOT_FOUND' ||
          errStatus === 'INVALID_ARGUMENT';
        results.push({
          slot: cg.slot,
          name: cg.name,
          status: expired ? 'token-expired' : 'failed',
          tokenExpired: expired,
          error: data.error?.message || `FCM error (${response.status}).`,
        });
      }
    } catch (err) {
      results.push({
        slot: cg.slot,
        name: cg.name,
        status: 'failed',
        error: err instanceof Error ? err.message : 'FCM request failed.',
      });
    }
  }

  return results;
}
