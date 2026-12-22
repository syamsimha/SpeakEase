import type { IncomingMessage, ServerResponse } from 'node:http';
import { authenticateAdminRequest, isAdminAuthConfigured } from '../server/adminAuth.js';
import { recordAuditEvent } from '../server/auditLog.js';
import {
  clearStoredFcmToken,
  isValidFcmTokenFormat,
  saveStoredFcmToken,
} from '../server/fcmTokenStore.js';
import { checkRateLimit } from '../server/rateLimiter.js';
import { getPublicFirebaseWebConfig, resolveAllSecrets } from '../server/secretStore.js';

function sendJson(res: ServerResponse, statusCode: number, body: Record<string, unknown>) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const bodyProp = (req as IncomingMessage & { body?: unknown }).body;
    if (bodyProp !== undefined) {
      if (typeof bodyProp === 'string') {
        try {
          resolve(JSON.parse(bodyProp) as Record<string, unknown>);
        } catch (err) {
          reject(err);
        }
        return;
      }
      resolve((bodyProp ?? {}) as Record<string, unknown>);
      return;
    }
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf-8');
        resolve(raw ? (JSON.parse(raw) as Record<string, unknown>) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

async function verifyBearerFirebaseToken(
  req: IncomingMessage,
  env: Record<string, string | undefined>,
): Promise<{ valid: boolean; uid?: string }> {
  const authHeader = (req.headers.authorization ?? '').toString();
  if (!authHeader.startsWith('Bearer ')) return { valid: false };
  const idToken = authHeader.slice(7).trim();
  const apiKey = (resolveAllSecrets(env).FIREBASE_WEB_API_KEY ?? '').trim();
  if (!idToken || !apiKey) return { valid: false };

  try {
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
        signal: AbortSignal.timeout(5000),
      },
    );
    if (!res.ok) return { valid: false };
    const data = (await res.json()) as { users?: Array<{ localId?: string }> };
    const uid = data.users?.[0]?.localId;
    return uid ? { valid: true, uid } : { valid: false };
  } catch {
    return { valid: false };
  }
}

export async function handleFcmTokenRequest(
  req: IncomingMessage,
  res: ServerResponse,
  env: Record<string, string | undefined>,
) {
  const method = (req.method ?? 'POST').toUpperCase();
  const clientIp =
    (req.headers['x-forwarded-for'] ?? '').toString().split(',')[0]?.trim() ||
    req.socket?.remoteAddress ||
    'local';
  const rl = checkRateLimit(`fcm-token:${clientIp}`, 20, 60_000);
  if (!rl.allowed) {
    res.setHeader('Retry-After', String(rl.retryAfterSeconds));
    sendJson(res, 429, { ok: false, error: 'Too many token registration requests.' });
    return;
  }

  // Require authorization when Firebase Auth or Admin Auth is configured
  const fbConfigured = getPublicFirebaseWebConfig(env).configured;
  const adminConfigured = isAdminAuthConfigured(env).configured;
  let actorUid: string | undefined;

  if (fbConfigured || adminConfigured) {
    if (fbConfigured) {
      const fbUser = await verifyBearerFirebaseToken(req, env);
      if (fbUser.valid) {
        actorUid = fbUser.uid;
      }
    }
    if (!actorUid) {
      const adminAuth = await authenticateAdminRequest(req, env);
      if (adminAuth.authenticated) {
        actorUid = adminAuth.actor;
      }
    }
    if (!actorUid) {
      sendJson(res, 401, {
        ok: false,
        error: 'Authentication required to register or revoke caregiver push tokens.',
      });
      return;
    }
  }

  let body: Record<string, unknown>;
  try {
    body = await readJsonBody(req);
  } catch {
    sendJson(res, 400, { ok: false, error: 'Invalid JSON request body.' });
    return;
  }

  const slot = typeof body.slot === 'number' ? body.slot : Number(body.slot);
  if (!Number.isInteger(slot) || slot < 1 || slot > 4) {
    sendJson(res, 400, { ok: false, error: 'Caregiver slot must be 1, 2, 3, or 4.' });
    return;
  }

  if (method === 'DELETE') {
    const cleared = await clearStoredFcmToken(slot, env, undefined, actorUid);
    if (!cleared.ok) {
      sendJson(res, 503, { ok: false, error: cleared.error ?? 'Failed to revoke token.' });
      return;
    }
    recordAuditEvent(
      {
        action: 'emergency.fcm',
        actor: actorUid ?? 'local-user',
        integration: 'firebase',
        status: 'ok',
        detail: `Revoked FCM push token for caregiver slot ${slot}.`,
      },
      env,
    );
    sendJson(res, 200, { ok: true, slot, revoked: true });
    return;
  }

  if (method === 'POST') {
    if (body.notificationConsent !== true) {
      sendJson(res, 400, {
        ok: false,
        error: 'Caregiver notification consent is required before registering a push token.',
      });
      return;
    }

    const token = typeof body.fcmToken === 'string' ? body.fcmToken.trim() : '';
    if (!isValidFcmTokenFormat(token)) {
      sendJson(res, 400, { ok: false, error: 'Invalid FCM registration token format.' });
      return;
    }

    const saved = await saveStoredFcmToken({ slot, token, actorUid }, env);
    if (saved.ok === false) {
      sendJson(res, 503, { ok: false, error: saved.error });
      return;
    }
    recordAuditEvent(
      {
        action: 'emergency.fcm',
        actor: actorUid ?? 'local-user',
        integration: 'firebase',
        status: 'ok',
        detail: `Registered FCM push token for caregiver slot ${slot}.`,
      },
      env,
    );
    sendJson(res, 200, { ok: true, slot, updatedAt: saved.record.updatedAt });
    return;
  }

  res.setHeader('Allow', 'POST, DELETE');
  sendJson(res, 405, { ok: false, error: `Method ${method} not allowed.` });
}

export default function handler(req: IncomingMessage, res: ServerResponse) {
  return handleFcmTokenRequest(req, res, process.env);
}
