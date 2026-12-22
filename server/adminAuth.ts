import crypto from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import { resolveAllSecrets } from './secretStore.ts';

export interface AdminAuthResult {
  authenticated: boolean;
  configured: boolean;
  actor?: string;
  method?: 'admin-session' | 'firebase-id-token';
  error?: string;
}

const SESSION_COOKIE_NAME = 'se_admin_session';
const SESSION_TTL_MS = 8 * 60 * 60 * 1000; // 8 hours

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const cookies: Record<string, string> = {};
  if (!cookieHeader) return cookies;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) cookies[key] = decodeURIComponent(val);
  }
  return cookies;
}

function getSigningSecret(env: Record<string, string | undefined>): string | null {
  const master = (env.SPEAKEASE_MASTER_KEY ?? '').trim();
  const password = (env.SPEAKEASE_ADMIN_PASSWORD ?? '').trim();
  if (master) return master;
  if (password) return crypto.createHash('sha256').update(`se-session:${password}`).digest('hex');
  return null;
}

function safeEquals(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf-8');
  const bufB = Buffer.from(b, 'utf-8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function isAdminAuthConfigured(
  env: Record<string, string | undefined>,
): { configured: boolean; modes: string[] } {
  const modes: string[] = [];
  if ((env.SPEAKEASE_ADMIN_PASSWORD ?? '').trim().length >= 8) {
    modes.push('admin-password');
  }
  const secrets = resolveAllSecrets(env);
  if (
    secrets.FIREBASE_PROJECT_ID &&
    secrets.FIREBASE_WEB_API_KEY &&
    ((env.SPEAKEASE_ADMIN_EMAILS ?? '').trim() ||
      (env.SPEAKEASE_ADMIN_UIDS ?? '').trim())
  ) {
    modes.push('firebase-admin');
  }
  return { configured: modes.length > 0, modes };
}

export function createAdminSessionToken(
  actor: string,
  env: Record<string, string | undefined>,
): { token: string; expiresAt: number } | null {
  const secret = getSigningSecret(env);
  if (!secret) return null;
  const expiresAt = Date.now() + SESSION_TTL_MS;
  const payload = Buffer.from(
    JSON.stringify({ actor, expiresAt }),
    'utf-8',
  ).toString('base64url');
  const signature = crypto
    .createHmac('sha256', secret)
    .update(payload)
    .digest('base64url');
  return { token: `${payload}.${signature}`, expiresAt };
}

export function verifyAdminPassword(
  password: string,
  env: Record<string, string | undefined>,
): boolean {
  const expected = (env.SPEAKEASE_ADMIN_PASSWORD ?? '').trim();
  if (expected.length < 8) return false;
  return safeEquals(password, expected);
}

export function verifyAdminSessionToken(
  token: string,
  env: Record<string, string | undefined>,
): { valid: boolean; actor?: string } {
  const secret = getSigningSecret(env);
  if (!secret || !token) return { valid: false };
  const parts = token.split('.');
  if (parts.length !== 2) return { valid: false };
  const [payload, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(payload)
    .digest('base64url');
  if (!safeEquals(sig, expectedSig)) return { valid: false };
  try {
    const parsed = JSON.parse(
      Buffer.from(payload, 'base64url').toString('utf-8'),
    ) as { actor?: string; expiresAt?: number };
    if (!parsed.expiresAt || Date.now() > parsed.expiresAt) {
      return { valid: false };
    }
    return { valid: true, actor: parsed.actor ?? 'admin' };
  } catch {
    return { valid: false };
  }
}

export function buildAdminSessionCookie(
  token: string,
  isHttps: boolean,
): string {
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'HttpOnly',
    'SameSite=Strict',
    'Path=/',
    `Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`,
  ];
  if (isHttps) parts.push('Secure');
  return parts.join('; ');
}

export function buildClearAdminCookie(): string {
  return `${SESSION_COOKIE_NAME}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0`;
}

async function verifyFirebaseAdminIdToken(
  idToken: string,
  env: Record<string, string | undefined>,
): Promise<{ valid: boolean; actor?: string; error?: string }> {
  const secrets = resolveAllSecrets(env);
  const apiKey = secrets.FIREBASE_WEB_API_KEY;
  if (!apiKey) return { valid: false, error: 'Firebase Web API Key is not configured.' };

  const adminEmails = (env.SPEAKEASE_ADMIN_EMAILS ?? '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  const adminUids = (env.SPEAKEASE_ADMIN_UIDS ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  try {
    const response = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
        signal: AbortSignal.timeout(8000),
      },
    );
    if (!response.ok) {
      return { valid: false, error: 'Firebase ID token verification failed.' };
    }
    const data = (await response.json()) as {
      users?: Array<{
        localId?: string;
        email?: string;
        customAttributes?: string;
      }>;
    };
    const user = data.users?.[0];
    if (!user?.localId) return { valid: false, error: 'Invalid Firebase user.' };

    let hasAdminClaim = false;
    if (user.customAttributes) {
      try {
        const claims = JSON.parse(user.customAttributes) as Record<string, unknown>;
        hasAdminClaim = claims.admin === true || claims.role === 'admin';
      } catch {
        hasAdminClaim = false;
      }
    }

    const emailAllowed =
      user.email && adminEmails.includes(user.email.toLowerCase());
    const uidAllowed = adminUids.includes(user.localId);

    if (!hasAdminClaim && !emailAllowed && !uidAllowed) {
      return {
        valid: false,
        error: 'Signed-in Firebase user is not authorized as an administrator.',
      };
    }

    return { valid: true, actor: user.email || user.localId };
  } catch {
    return { valid: false, error: 'Could not reach Firebase Auth to verify token.' };
  }
}

export async function authenticateAdminRequest(
  req: IncomingMessage,
  env: Record<string, string | undefined>,
): Promise<AdminAuthResult> {
  const status = isAdminAuthConfigured(env);
  if (!status.configured) {
    return {
      authenticated: false,
      configured: false,
      error:
        'Administrator authentication is not configured. Set SPEAKEASE_ADMIN_PASSWORD (min 8 chars) OR configure Firebase Auth with SPEAKEASE_ADMIN_EMAILS / SPEAKEASE_ADMIN_UIDS in server environment variables.',
    };
  }

  const cookies = parseCookies(req.headers.cookie);
  const cookieToken = cookies[SESSION_COOKIE_NAME];
  if (cookieToken) {
    const verified = verifyAdminSessionToken(cookieToken, env);
    if (verified.valid) {
      return {
        authenticated: true,
        configured: true,
        actor: verified.actor,
        method: 'admin-session',
      };
    }
  }

  const authHeader = req.headers.authorization ?? '';
  if (authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim();
    // Try server-issued admin session token first
    const sessionCheck = verifyAdminSessionToken(bearer, env);
    if (sessionCheck.valid) {
      return {
        authenticated: true,
        configured: true,
        actor: sessionCheck.actor,
        method: 'admin-session',
      };
    }
    // Otherwise attempt Firebase Admin ID token verification
    const firebaseCheck = await verifyFirebaseAdminIdToken(bearer, env);
    if (firebaseCheck.valid) {
      return {
        authenticated: true,
        configured: true,
        actor: firebaseCheck.actor,
        method: 'firebase-id-token',
      };
    }
    return {
      authenticated: false,
      configured: true,
      error: firebaseCheck.error ?? 'Invalid or expired authorization token.',
    };
  }

  return {
    authenticated: false,
    configured: true,
    error: 'Administrator authentication required.',
  };
}
