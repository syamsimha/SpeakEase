import type { FirebaseApp } from 'firebase/app';

/**
 * Lightweight Firebase Auth REST + lazy-loaded FCM Web Push client for SpeakEase.
 * - Fetches ONLY public Firebase Web config from /api/public-config at runtime.
 * - Dynamically imports firebase/app & firebase/messaging only when push is requested.
 * - Holds ID tokens strictly in memory (never localStorage or sessionStorage).
 */

export interface PublicFirebaseConfig {
  configured: boolean;
  projectId: string;
  apiKey: string;
  authDomain: string;
  appId: string;
  messagingSenderId?: string;
  vapidKey?: string;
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

async function getOrInitFirebaseApp(cfg: PublicFirebaseConfig): Promise<FirebaseApp> {
  const { getApps, initializeApp } = await import('firebase/app');
  const existing = getApps();
  if (existing.length > 0) return existing[0];
  const derivedSenderId = cfg.appId?.split(':')[1] || undefined;
  return initializeApp({
    apiKey: cfg.apiKey,
    authDomain: cfg.authDomain,
    projectId: cfg.projectId,
    appId: cfg.appId,
    messagingSenderId: cfg.messagingSenderId || derivedSenderId,
  });
}

export async function requestBrowserPushToken(): Promise<
  | { ok: true; token: string }
  | {
      ok: false;
      reason: 'unsupported' | 'insecure-context' | 'not-configured' | 'permission-denied' | 'failed';
      error: string;
    }
> {
  if (
    typeof window === 'undefined' ||
    !('Notification' in window) ||
    !('serviceWorker' in navigator)
  ) {
    return {
      ok: false,
      reason: 'unsupported',
      error: 'Browser notifications or service workers are not supported on this device.',
    };
  }

  if (!window.isSecureContext) {
    return {
      ok: false,
      reason: 'insecure-context',
      error: 'Browser push notifications require HTTPS (or localhost).',
    };
  }

  let publicCfg: { firebase: PublicFirebaseConfig };
  try {
    publicCfg = await fetchPublicConfig();
  } catch (err) {
    return {
      ok: false,
      reason: 'failed',
      error: err instanceof Error ? err.message : 'Could not fetch Firebase public config.',
    };
  }

  const fb = publicCfg.firebase;
  if (!fb.configured || !fb.vapidKey) {
    return {
      ok: false,
      reason: 'not-configured',
      error:
        'Firebase Web Push is not configured yet (missing FIREBASE_PROJECT_ID, FIREBASE_WEB_API_KEY, or FIREBASE_VAPID_KEY).',
    };
  }

  const { getMessaging, getToken, isSupported } = await import('firebase/messaging');
  const supported = await isSupported().catch(() => false);
  if (!supported) {
    return {
      ok: false,
      reason: 'unsupported',
      error: 'Firebase Cloud Messaging is not supported in this browser.',
    };
  }

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    return {
      ok: false,
      reason: 'permission-denied',
      error: 'Notification permission was denied by the user.',
    };
  }

  try {
    const app = await getOrInitFirebaseApp(fb);
    const messaging = getMessaging(app);
    const existingReg = await navigator.serviceWorker.getRegistration('/sw.js');
    if (!existingReg) {
      await navigator.serviceWorker.register('/sw.js');
    }
    const swRegistration = await navigator.serviceWorker.ready;
    const token = await getToken(messaging, {
      vapidKey: fb.vapidKey,
      serviceWorkerRegistration: swRegistration,
    });
    if (!token) {
      return {
        ok: false,
        reason: 'failed',
        error: 'FCM did not return a registration token.',
      };
    }
    return { ok: true, token };
  } catch (err) {
    return {
      ok: false,
      reason: 'failed',
      error: err instanceof Error ? err.message : 'Failed to generate FCM token.',
    };
  }
}

export async function subscribeForegroundFcmMessages(
  onAlert: (payload: { title: string; body: string }) => void,
): Promise<() => void> {
  const swHandler = (event: MessageEvent) => {
    const msg = event.data as
      | { type?: string; title?: string; body?: string }
      | undefined;
    if (msg?.type === 'SPEAKEASE_FCM_PUSH') {
      onAlert({
        title: msg.title ?? 'SpeakEase Emergency Alert',
        body: msg.body ?? '',
      });
    }
  };
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('message', swHandler);
  }

  let unsubFcm = () => {};
  try {
    const { getMessaging, isSupported, onMessage } = await import('firebase/messaging');
    const supported = await isSupported().catch(() => false);
    if (supported) {
      const { firebase } = await fetchPublicConfig();
      if (firebase.configured) {
        const app = await getOrInitFirebaseApp(firebase);
        const messaging = getMessaging(app);
        unsubFcm = onMessage(messaging, (payload) => {
          onAlert({
            title: payload.notification?.title ?? 'SpeakEase Emergency Alert',
            body: payload.notification?.body ?? '',
          });
        });
      }
    }
  } catch {
    // Keep service-worker message listener active even if onMessage fails
  }

  return () => {
    unsubFcm();
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.removeEventListener('message', swHandler);
    }
  };
}

export async function registerCaregiverFcmTokenApi(params: {
  slot: number;
  fcmToken: string;
  notificationConsent: boolean;
}): Promise<{ ok: boolean; error?: string }> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'Content-Type': 'application/json',
  };
  const session = getFirebaseSession();
  if (session?.idToken) {
    headers.Authorization = `Bearer ${session.idToken}`;
  }

  try {
    const res = await fetch('/api/fcm-token', {
      method: 'POST',
      headers,
      credentials: 'same-origin',
      body: JSON.stringify(params),
    });
    return (await res.json()) as { ok: boolean; error?: string };
  } catch {
    return { ok: false, error: 'Could not reach /api/fcm-token.' };
  }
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
