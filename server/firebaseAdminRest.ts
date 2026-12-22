import crypto from 'node:crypto';
import { resolveAllSecrets } from './secretStore.ts';

interface ServiceAccountJson {
  project_id?: string;
  client_email?: string;
  private_key?: string;
  token_uri?: string;
}

interface CachedToken {
  accessToken: string;
  expiresAt: number;
  clientEmail: string;
}

let tokenCache: CachedToken | null = null;

function parseServiceAccount(
  raw: string | undefined,
): { ok: true; data: ServiceAccountJson } | { ok: false; error: string } {
  if (!raw?.trim()) {
    return { ok: false, error: 'FIREBASE_SERVICE_ACCOUNT_JSON is not configured.' };
  }
  try {
    const parsed = JSON.parse(raw) as ServiceAccountJson;
    if (!parsed.client_email || !parsed.private_key) {
      return {
        ok: false,
        error: 'Service Account JSON is missing client_email or private_key.',
      };
    }
    return { ok: true, data: parsed };
  } catch {
    return {
      ok: false,
      error: 'FIREBASE_SERVICE_ACCOUNT_JSON is not valid JSON.',
    };
  }
}

export async function getFirestoreAccessToken(
  env: Record<string, string | undefined>,
  fetchImpl: typeof fetch = fetch,
): Promise<{ ok: true; accessToken: string; projectId: string } | { ok: false; error: string }> {
  const secrets = resolveAllSecrets(env);
  const projectId = secrets.FIREBASE_PROJECT_ID ?? '';
  const saResult = parseServiceAccount(secrets.FIREBASE_SERVICE_ACCOUNT_JSON);
  if (saResult.ok === false) return { ok: false, error: saResult.error };

  const sa = saResult.data;
  const resolvedProjectId = projectId || sa.project_id || '';
  if (!resolvedProjectId) {
    return { ok: false, error: 'FIREBASE_PROJECT_ID is missing.' };
  }

  if (
    tokenCache &&
    tokenCache.clientEmail === sa.client_email &&
    Date.now() < tokenCache.expiresAt - 60_000
  ) {
    return { ok: true, accessToken: tokenCache.accessToken, projectId: resolvedProjectId };
  }

  try {
    const nowSec = Math.floor(Date.now() / 1000);
    const tokenUri = sa.token_uri || 'https://oauth2.googleapis.com/token';
    const header = Buffer.from(
      JSON.stringify({ alg: 'RS256', typ: 'JWT' }),
    ).toString('base64url');
    const claimSet = Buffer.from(
      JSON.stringify({
        iss: sa.client_email,
        scope: 'https://www.googleapis.com/auth/datastore',
        aud: tokenUri,
        exp: nowSec + 3600,
        iat: nowSec,
      }),
    ).toString('base64url');

    const unsignedJwt = `${header}.${claimSet}`;
    const signer = crypto.createSign('RSA-SHA256');
    signer.update(unsignedJwt);
    const signature = signer.sign(sa.private_key!).toString('base64url');
    const assertion = `${unsignedJwt}.${signature}`;

    const body = new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    });

    const response = await fetchImpl(tokenUri, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
      signal: AbortSignal.timeout(8000),
    });

    const data = (await response.json()) as {
      access_token?: string;
      expires_in?: number;
      error_description?: string;
      error?: string;
    };

    if (!response.ok || !data.access_token) {
      return {
        ok: false,
        error:
          data.error_description ||
          data.error ||
          `Google OAuth token exchange failed (HTTP ${response.status}).`,
      };
    }

    tokenCache = {
      accessToken: data.access_token,
      expiresAt: Date.now() + (data.expires_in ?? 3600) * 1000,
      clientEmail: sa.client_email!,
    };

    return {
      ok: true,
      accessToken: data.access_token,
      projectId: resolvedProjectId,
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? `Failed to mint Firebase OAuth token: ${err.message}`
          : 'Failed to mint Firebase OAuth token.',
    };
  }
}

function toFirestoreValue(value: unknown): Record<string, unknown> {
  if (value === null || value === undefined) return { nullValue: null };
  if (typeof value === 'boolean') return { booleanValue: value };
  if (typeof value === 'number') {
    return Number.isInteger(value)
      ? { integerValue: String(value) }
      : { doubleValue: value };
  }
  if (typeof value === 'string') return { stringValue: value };
  if (Array.isArray(value)) {
    return { arrayValue: { values: value.map(toFirestoreValue) } };
  }
  if (typeof value === 'object') {
    const fields: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        fields[k] = toFirestoreValue(v);
      }
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(value) };
}

export async function writeFirestoreDocument(
  collection: string,
  documentId: string,
  payload: Record<string, unknown>,
  env: Record<string, string | undefined>,
  fetchImpl: typeof fetch = fetch,
): Promise<{ ok: boolean; error?: string }> {
  const tokenResult = await getFirestoreAccessToken(env, fetchImpl);
  if (tokenResult.ok === false) return { ok: false, error: tokenResult.error };

  const fields: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(payload)) {
    if (v !== undefined) {
      fields[k] = toFirestoreValue(v);
    }
  }

  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(tokenResult.projectId)}/databases/(default)/documents/${encodeURIComponent(collection)}/${encodeURIComponent(documentId)}`;

  try {
    const response = await fetchImpl(url, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${tokenResult.accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ fields }),
      signal: AbortSignal.timeout(8000),
    });

    if (!response.ok) {
      const errText = await response.text();
      return {
        ok: false,
        error: `Firestore write failed (HTTP ${response.status}): ${errText.slice(0, 200)}`,
      };
    }

    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? `Firestore network error: ${err.message}`
          : 'Firestore network error.',
    };
  }
}

export async function testFirestoreRead(
  env: Record<string, string | undefined>,
  fetchImpl: typeof fetch = fetch,
): Promise<{ ok: boolean; projectId?: string; message: string }> {
  const tokenResult = await getFirestoreAccessToken(env, fetchImpl);
  if (tokenResult.ok === false) {
    return { ok: false, message: tokenResult.error };
  }

  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(tokenResult.projectId)}/databases/(default)/documents/emergencyRequests?pageSize=1`;
  try {
    const response = await fetchImpl(url, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${tokenResult.accessToken}`,
      },
      signal: AbortSignal.timeout(8000),
    });
    if (response.ok) {
      return {
        ok: true,
        projectId: tokenResult.projectId,
        message: `Connected to Cloud Firestore (${tokenResult.projectId}).`,
      };
    }
    const text = await response.text();
    return {
      ok: false,
      projectId: tokenResult.projectId,
      message: `Firestore returned HTTP ${response.status}: ${text.slice(0, 200)}`,
    };
  } catch (err) {
    return {
      ok: false,
      projectId: tokenResult.projectId,
      message:
        err instanceof Error
          ? `Firestore connection failed: ${err.message}`
          : 'Firestore connection failed.',
    };
  }
}
