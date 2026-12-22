/**
 * Lightweight Firebase Auth REST client for SpeakEase.
 * - Fetches ONLY public Firebase Web config from /api/public-config at runtime.
 * - Holds ID tokens strictly in memory (never localStorage or sessionStorage).
 */

export interface PublicFirebaseConfig {
  configured: boolean;
  projectId: string;
  apiKey: string;
  authDomain: string;
  appId: string;
}

export interface FirebaseAuthSession {
  uid: string;
  email: string;
  idToken: string;
  expiresAt: number;
}

let inMemorySession: FirebaseAuthSession | null = null;

export function getFirebaseSession(): FirebaseAuthSession | null {
  if (inMemorySession && Date.now() >= inMemorySession.expiresAt) {
    inMemorySession = null;
  }
  return inMemorySession;
}

export function clearFirebaseSession(): void {
  inMemorySession = null;
}

export async function fetchPublicConfig(): Promise<{
  firebase: PublicFirebaseConfig;
  productionModeEnabled: boolean;
}> {
  const response = await fetch('/api/public-config', {
    method: 'GET',
    headers: { Accept: 'application/json' },
    cache: 'no-store',
  });
  if (!response.ok) {
    throw new Error(`Failed to fetch public config (HTTP ${response.status}).`);
  }
  return (await response.json()) as {
    firebase: PublicFirebaseConfig;
    productionModeEnabled: boolean;
  };
}

export async function signInWithFirebaseEmail(
  apiKey: string,
  email: string,
  password: string,
): Promise<{ ok: true; session: FirebaseAuthSession } | { ok: false; error: string }> {
  try {
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, returnSecureToken: true }),
      },
    );
    const data = (await res.json()) as {
      localId?: string;
      email?: string;
      idToken?: string;
      expiresIn?: string;
      error?: { message?: string };
    };
    if (!res.ok || !data.idToken || !data.localId) {
      return {
        ok: false,
        error: data.error?.message || `Firebase sign-in failed (HTTP ${res.status}).`,
      };
    }
    const expiresInSec = Number.parseInt(data.expiresIn ?? '3600', 10) || 3600;
    const session: FirebaseAuthSession = {
      uid: data.localId,
      email: data.email ?? email,
      idToken: data.idToken,
      expiresAt: Date.now() + expiresInSec * 1000,
    };
    inMemorySession = session;
    return { ok: true, session };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : 'Network error contacting Firebase Auth.',
    };
  }
}

export async function signUpWithFirebaseEmail(
  apiKey: string,
  email: string,
  password: string,
): Promise<{ ok: true; session: FirebaseAuthSession } | { ok: false; error: string }> {
  try {
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, returnSecureToken: true }),
      },
    );
    const data = (await res.json()) as {
      localId?: string;
      email?: string;
      idToken?: string;
      expiresIn?: string;
      error?: { message?: string };
    };
    if (!res.ok || !data.idToken || !data.localId) {
      return {
        ok: false,
        error: data.error?.message || `Firebase sign-up failed (HTTP ${res.status}).`,
      };
    }
    const expiresInSec = Number.parseInt(data.expiresIn ?? '3600', 10) || 3600;
    const session: FirebaseAuthSession = {
      uid: data.localId,
      email: data.email ?? email,
      idToken: data.idToken,
      expiresAt: Date.now() + expiresInSec * 1000,
    };
    inMemorySession = session;
    return { ok: true, session };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : 'Network error contacting Firebase Auth.',
    };
  }
}
