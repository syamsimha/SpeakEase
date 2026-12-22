import { getExotelConfig } from './exotelService.ts';
import { testFirestoreRead } from './firebaseAdminRest.ts';
import { getMsg91Config } from './msg91Service.ts';
import { validateResendConnection } from './resendService.ts';
import { resolveAllSecrets, type IntegrationId } from './secretStore.ts';
import { validateTelegramConnection } from './telegramService.ts';

export interface IntegrationValidationResult {
  integration: IntegrationId;
  name: string;
  configured: boolean;
  connected: boolean;
  status: 'connected' | 'not-configured' | 'failed' | 'optional-ok';
  message: string;
  missingFields: string[];
  checkedAt: string;
  details?: Record<string, unknown>;
}

export async function validateFirebase(
  env: Record<string, string | undefined>,
  fetchImpl: typeof fetch = fetch,
): Promise<IntegrationValidationResult> {
  const secrets = resolveAllSecrets(env);
  const projectId = secrets.FIREBASE_PROJECT_ID ?? '';
  const apiKey = secrets.FIREBASE_WEB_API_KEY ?? '';
  const hasServiceAccount = Boolean(secrets.FIREBASE_SERVICE_ACCOUNT_JSON);
  const missing: string[] = [];
  if (!projectId) missing.push('FIREBASE_PROJECT_ID');
  if (!apiKey) missing.push('FIREBASE_WEB_API_KEY');

  if (missing.length > 0 && !hasServiceAccount) {
    return {
      integration: 'firebase',
      name: 'Firebase (Auth & Cloud Firestore)',
      configured: false,
      connected: false,
      status: 'not-configured',
      message: `Missing required Firebase credentials: ${missing.join(', ')}.`,
      missingFields: missing,
      checkedAt: new Date().toISOString(),
    };
  }

  let authOk = false;
  let authMsg = '';
  if (apiKey) {
    try {
      // Invalid dummy token check verifies API key validity without modifying data
      const res = await fetchImpl(
        `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ idToken: 'speakease-key-probe' }),
          signal: AbortSignal.timeout(8000),
        },
      );
      const data = (await res.json()) as {
        error?: { message?: string };
      };
      const errMsg = data.error?.message ?? '';
      if (errMsg === 'INVALID_ID_TOKEN' || res.ok) {
        authOk = true;
        authMsg = 'Firebase Web API Key verified with Identity Toolkit.';
      } else {
        authOk = false;
        authMsg = errMsg || `Firebase Auth API check failed (HTTP ${res.status}).`;
      }
    } catch (err) {
      authOk = false;
      authMsg =
        err instanceof Error
          ? `Could not reach Firebase Auth: ${err.message}`
          : 'Could not reach Firebase Auth.';
    }
  }

  let firestoreOk = false;
  let firestoreMsg = 'Service Account JSON not provided (server-side Firestore sync skipped).';
  if (hasServiceAccount) {
    const fsCheck = await testFirestoreRead(env, fetchImpl);
    firestoreOk = fsCheck.ok;
    firestoreMsg = fsCheck.message;
  }

  const overallOk =
    (apiKey ? authOk : true) && (hasServiceAccount ? firestoreOk : authOk);

  return {
    integration: 'firebase',
    name: 'Firebase (Auth & Cloud Firestore)',
    configured: missing.length === 0,
    connected: overallOk,
    status: overallOk ? 'connected' : 'failed',
    message: `${authMsg} ${firestoreMsg}`.trim(),
    missingFields: missing,
    checkedAt: new Date().toISOString(),
    details: { authVerified: authOk, firestoreVerified: firestoreOk },
  };
}

export async function validateExotel(
  env: Record<string, string | undefined>,
  fetchImpl: typeof fetch = fetch,
): Promise<IntegrationValidationResult> {
  const cfg = getExotelConfig(env);
  if (!cfg.configured) {
    return {
      integration: 'exotel',
      name: 'Exotel (Automated Outbound Calling)',
      configured: false,
      connected: false,
      status: 'not-configured',
      message: `Missing required Exotel configuration: ${cfg.missing.join(', ')}.`,
      missingFields: cfg.missing,
      checkedAt: new Date().toISOString(),
    };
  }

  try {
    const auth = Buffer.from(`${cfg.apiKey}:${cfg.apiToken}`).toString('base64');
    const url = `https://${cfg.subdomain}/v1/Accounts/${encodeURIComponent(cfg.accountSid)}.json`;
    const res = await fetchImpl(url, {
      method: 'GET',
      headers: { Authorization: `Basic ${auth}`, Accept: 'application/json' },
      signal: AbortSignal.timeout(8000),
    });

    if (!res.ok) {
      const text = await res.text();
      return {
        integration: 'exotel',
        name: 'Exotel (Automated Outbound Calling)',
        configured: true,
        connected: false,
        status: 'failed',
        message: `Exotel authentication failed (HTTP ${res.status}): ${text.slice(0, 180)}`,
        missingFields: [],
        checkedAt: new Date().toISOString(),
      };
    }

    return {
      integration: 'exotel',
      name: 'Exotel (Automated Outbound Calling)',
      configured: true,
      connected: true,
      status: 'connected',
      message: cfg.publicBaseUrl
        ? 'Exotel account authenticated. Caller ID, Flow URL, and webhook secret configured.'
        : 'Exotel account authenticated. Note: set PUBLIC_APP_BASE_URL (HTTPS) for live webhook callbacks.',
      missingFields: cfg.publicBaseUrl ? [] : ['PUBLIC_APP_BASE_URL'],
      checkedAt: new Date().toISOString(),
    };
  } catch (err) {
    return {
      integration: 'exotel',
      name: 'Exotel (Automated Outbound Calling)',
      configured: true,
      connected: false,
      status: 'failed',
      message:
        err instanceof Error
          ? `Could not reach Exotel API: ${err.message}`
          : 'Could not reach Exotel API.',
      missingFields: [],
      checkedAt: new Date().toISOString(),
    };
  }
}

export async function validateMsg91(
  env: Record<string, string | undefined>,
  fetchImpl: typeof fetch = fetch,
): Promise<IntegrationValidationResult> {
  const cfg = getMsg91Config(env);
  if (!cfg.configured) {
    return {
      integration: 'msg91',
      name: 'MSG91 (Indian DLT SMS)',
      configured: false,
      connected: false,
      status: 'not-configured',
      message: `Missing required MSG91 DLT credentials: ${cfg.missing.join(', ')}.`,
      missingFields: cfg.missing,
      checkedAt: new Date().toISOString(),
    };
  }

  try {
    const res = await fetchImpl(
      'https://control.msg91.com/api/v5/user/getBalance',
      {
        method: 'GET',
        headers: { authkey: cfg.authKey, Accept: 'application/json' },
        signal: AbortSignal.timeout(8000),
      },
    );
    const text = await res.text();
    let parsed: Record<string, unknown> = {};
    try {
      parsed = text ? (JSON.parse(text) as Record<string, unknown>) : {};
    } catch {
      parsed = {};
    }

    if (!res.ok || parsed.type === 'error') {
      return {
        integration: 'msg91',
        name: 'MSG91 (Indian DLT SMS)',
        configured: true,
        connected: false,
        status: 'failed',
        message:
          (typeof parsed.message === 'string' && parsed.message) ||
          `MSG91 authentication failed (HTTP ${res.status}).`,
        missingFields: [],
        checkedAt: new Date().toISOString(),
      };
    }

    return {
      integration: 'msg91',
      name: 'MSG91 (Indian DLT SMS)',
      configured: true,
      connected: true,
      status: 'connected',
      message: `MSG91 Auth Key verified. DLT Sender ID (${cfg.senderId}) and Template ID configured.`,
      missingFields: [],
      checkedAt: new Date().toISOString(),
    };
  } catch (err) {
    return {
      integration: 'msg91',
      name: 'MSG91 (Indian DLT SMS)',
      configured: true,
      connected: false,
      status: 'failed',
      message:
        err instanceof Error
          ? `Could not reach MSG91 API: ${err.message}`
          : 'Could not reach MSG91 API.',
      missingFields: [],
      checkedAt: new Date().toISOString(),
    };
  }
}

export async function validateGoogleMaps(
  env: Record<string, string | undefined>,
  fetchImpl: typeof fetch = fetch,
): Promise<IntegrationValidationResult> {
  const secrets = resolveAllSecrets(env);
  const apiKey = secrets.GOOGLE_MAPS_API_KEY ?? '';

  if (!apiKey) {
    return {
      integration: 'googleMaps',
      name: 'Google Maps',
      configured: false,
      connected: true,
      status: 'optional-ok',
      message:
        'No API key configured. Direct Google Maps GPS links (https://www.google.com/maps?q=lat,lng) work without a key.',
      missingFields: [],
      checkedAt: new Date().toISOString(),
    };
  }

  try {
    const res = await fetchImpl(
      `https://maps.googleapis.com/maps/api/geocode/json?address=Hyderabad&key=${encodeURIComponent(apiKey)}`,
      { signal: AbortSignal.timeout(8000) },
    );
    const data = (await res.json()) as { status?: string; error_message?: string };
    if (res.ok && (data.status === 'OK' || data.status === 'ZERO_RESULTS')) {
      return {
        integration: 'googleMaps',
        name: 'Google Maps',
        configured: true,
        connected: true,
        status: 'connected',
        message: 'Google Maps API key verified with Geocoding API.',
        missingFields: [],
        checkedAt: new Date().toISOString(),
      };
    }
    return {
      integration: 'googleMaps',
      name: 'Google Maps',
      configured: true,
      connected: false,
      status: 'failed',
      message:
        data.error_message ||
        `Google Maps API rejected key (status: ${data.status ?? res.status}).`,
      missingFields: [],
      checkedAt: new Date().toISOString(),
    };
  } catch (err) {
    return {
      integration: 'googleMaps',
      name: 'Google Maps',
      configured: true,
      connected: false,
      status: 'failed',
      message:
        err instanceof Error
          ? `Could not reach Google Maps API: ${err.message}`
          : 'Could not reach Google Maps API.',
      missingFields: [],
      checkedAt: new Date().toISOString(),
    };
  }
}

export async function validateTelegram(
  env: Record<string, string | undefined>,
): Promise<IntegrationValidationResult> {
  const res = await validateTelegramConnection(env);
  return {
    integration: 'telegram',
    name: 'Telegram Bot API',
    configured: res.configured,
    connected: res.connected,
    status: !res.configured ? 'not-configured' : res.connected ? 'connected' : 'failed',
    message: res.connected
      ? `Connected to Telegram bot${res.botUsername ? ` @${res.botUsername}` : ''}.`
      : res.error || 'Telegram Bot verification failed.',
    missingFields: res.missing ?? [],
    checkedAt: new Date().toISOString(),
  };
}

export async function validateResend(
  env: Record<string, string | undefined>,
): Promise<IntegrationValidationResult> {
  const res = await validateResendConnection(env);
  return {
    integration: 'resend',
    name: 'Resend Email API',
    configured: res.configured,
    connected: res.connected,
    status: !res.configured ? 'not-configured' : res.connected ? 'connected' : 'failed',
    message: res.connected
      ? res.usingSandboxSender
        ? 'Connected to Resend (sandbox sender @resend.dev — only delivers to your verified Resend account email).'
        : 'Connected to Resend Email API.'
      : res.error || 'Resend verification failed.',
    missingFields: res.missing ?? [],
    checkedAt: new Date().toISOString(),
  };
}

export async function validateIntegrationById(
  id: IntegrationId,
  env: Record<string, string | undefined>,
  fetchImpl: typeof fetch = fetch,
): Promise<IntegrationValidationResult> {
  switch (id) {
    case 'firebase':
      return validateFirebase(env, fetchImpl);
    case 'telegram':
      return validateTelegram(env);
    case 'resend':
      return validateResend(env);
    case 'exotel':
      return validateExotel(env, fetchImpl);
    case 'msg91':
      return validateMsg91(env, fetchImpl);
    case 'googleMaps':
    default:
      return validateGoogleMaps(env, fetchImpl);
  }
}

export async function validateAllIntegrations(
  env: Record<string, string | undefined>,
  fetchImpl: typeof fetch = fetch,
): Promise<{
  checkedAt: string;
  allCriticalPassed: boolean;
  results: IntegrationValidationResult[];
  missingCriticalFields: string[];
}> {
  const results = await Promise.all([
    validateFirebase(env, fetchImpl),
    validateTelegram(env),
    validateResend(env),
  ]);

  const criticalIds: IntegrationId[] = ['firebase', 'telegram', 'resend'];
  const criticalResults = results.filter((r) => criticalIds.includes(r.integration));
  const allCriticalPassed = criticalResults.every((r) => r.connected);
  const missingCriticalFields = Array.from(
    new Set(criticalResults.flatMap((r) => r.missingFields)),
  );

  return {
    checkedAt: new Date().toISOString(),
    allCriticalPassed,
    results,
    missingCriticalFields,
  };
}
