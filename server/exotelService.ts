import crypto from 'node:crypto';
import { resolveAllSecrets } from './secretStore.ts';

export interface ExotelConfig {
  configured: boolean;
  accountSid: string;
  apiKey: string;
  apiToken: string;
  callerId: string;
  appUrl: string;
  subdomain: string;
  webhookSecret: string;
  publicBaseUrl: string;
  missing: string[];
}

export function getExotelConfig(
  env: Record<string, string | undefined>,
): ExotelConfig {
  const secrets = resolveAllSecrets(env);
  const accountSid = secrets.EXOTEL_ACCOUNT_SID ?? '';
  const apiKey = secrets.EXOTEL_API_KEY ?? '';
  const apiToken = secrets.EXOTEL_API_TOKEN ?? '';
  const callerId = secrets.EXOTEL_CALLER_ID ?? '';
  const appUrl = secrets.EXOTEL_APP_URL ?? '';
  const subdomain = secrets.EXOTEL_SUBDOMAIN || 'api.exotel.com';
  const webhookSecret = secrets.EXOTEL_WEBHOOK_SECRET ?? '';
  const publicBaseUrl = (secrets.PUBLIC_APP_BASE_URL ?? '').replace(/\/+$/, '');

  const missing: string[] = [];
  if (!accountSid) missing.push('EXOTEL_ACCOUNT_SID');
  if (!apiKey) missing.push('EXOTEL_API_KEY');
  if (!apiToken) missing.push('EXOTEL_API_TOKEN');
  if (!callerId) missing.push('EXOTEL_CALLER_ID');
  if (!appUrl) missing.push('EXOTEL_APP_URL');
  if (!webhookSecret) missing.push('EXOTEL_WEBHOOK_SECRET');

  return {
    configured: missing.length === 0,
    accountSid,
    apiKey,
    apiToken,
    callerId,
    appUrl,
    subdomain,
    webhookSecret,
    publicBaseUrl,
    missing,
  };
}

export function signWebhookParams(
  emergencyId: string,
  slot: number,
  secret: string,
): string {
  return crypto
    .createHmac('sha256', secret)
    .update(`${emergencyId}:${slot}`)
    .digest('hex')
    .slice(0, 32);
}

export function verifyWebhookSignature(
  emergencyId: string,
  slot: number,
  providedSig: string,
  secret: string,
): boolean {
  if (!secret || !providedSig) return false;
  const expected = signWebhookParams(emergencyId, slot, secret);
  const bufA = Buffer.from(providedSig, 'utf-8');
  const bufB = Buffer.from(expected, 'utf-8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function buildExotelCallbackUrl(
  cfg: ExotelConfig,
  emergencyId: string,
  slot: number,
): string {
  if (!cfg.publicBaseUrl) return '';
  const sig = signWebhookParams(emergencyId, slot, cfg.webhookSecret);
  const params = new URLSearchParams({
    reqId: emergencyId,
    slot: String(slot),
    sig,
  });
  return `${cfg.publicBaseUrl}/api/exotel-webhook?${params.toString()}`;
}

export interface ExotelCallResult {
  ok: boolean;
  callSid?: string;
  status?: string;
  error?: string;
}

export async function initiateExotelFlowCall(params: {
  emergencyId: string;
  slot: number;
  toPhone: string;
  timeoutSeconds?: number;
  customField?: string;
  env: Record<string, string | undefined>;
  fetchImpl?: typeof fetch;
}): Promise<ExotelCallResult> {
  const cfg = getExotelConfig(params.env);
  if (!cfg.configured) {
    return {
      ok: false,
      error: `Exotel not configured (missing: ${cfg.missing.join(', ')}).`,
    };
  }

  const fetchImpl = params.fetchImpl ?? fetch;
  const timeoutSec = params.timeoutSeconds ?? 20;
  const callbackUrl = buildExotelCallbackUrl(cfg, params.emergencyId, params.slot);
  const endpoint = `https://${cfg.subdomain}/v1/Accounts/${encodeURIComponent(cfg.accountSid)}/Calls/connect.json`;
  const auth = Buffer.from(`${cfg.apiKey}:${cfg.apiToken}`).toString('base64');

  const form = new URLSearchParams({
    From: params.toPhone,
    CallerId: cfg.callerId,
    Url: cfg.appUrl,
    CallType: 'trans',
    Timeout: String(timeoutSec),
    TimeOut: String(timeoutSec),
    CustomField: params.customField ?? `${params.emergencyId}|slot:${params.slot}`,
  });

  if (callbackUrl) {
    form.set('StatusCallback', callbackUrl);
    form.set('StatusCallbackEvents[0]', 'terminal');
    form.set('StatusCallbackContentType', 'application/json');
  }

  try {
    const response = await fetchImpl(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: form.toString(),
      signal: AbortSignal.timeout(10_000),
    });

    const text = await response.text();
    let parsed: Record<string, unknown> = {};
    try {
      parsed = text ? (JSON.parse(text) as Record<string, unknown>) : {};
    } catch {
      parsed = {};
    }

    if (!response.ok) {
      const restEx = parsed.RestException as Record<string, unknown> | undefined;
      const message =
        (typeof restEx?.Message === 'string' && restEx.Message) ||
        `Exotel API error (HTTP ${response.status}).`;
      return { ok: false, error: message };
    }

    const call = (parsed.Call ?? parsed) as Record<string, unknown>;
    const sid = typeof call.Sid === 'string' ? call.Sid : '';
    const status = typeof call.Status === 'string' ? call.Status : 'queued';

    if (!sid) {
      return {
        ok: false,
        error: 'Exotel returned success without a Call Sid.',
      };
    }

    return { ok: true, callSid: sid, status };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? `Exotel call request failed: ${err.message}`
          : 'Exotel call request failed.',
    };
  }
}

export async function initiateExotelTwoWayBridge(params: {
  emergencyId: string;
  caregiverPhone: string;
  userPhone: string;
  env: Record<string, string | undefined>;
  fetchImpl?: typeof fetch;
}): Promise<ExotelCallResult> {
  const cfg = getExotelConfig(params.env);
  if (!cfg.configured) {
    return {
      ok: false,
      error: `Exotel not configured (missing: ${cfg.missing.join(', ')}).`,
    };
  }

  const fetchImpl = params.fetchImpl ?? fetch;
  const endpoint = `https://${cfg.subdomain}/v1/Accounts/${encodeURIComponent(cfg.accountSid)}/Calls/connect.json`;
  const auth = Buffer.from(`${cfg.apiKey}:${cfg.apiToken}`).toString('base64');

  const form = new URLSearchParams({
    From: params.caregiverPhone,
    To: params.userPhone,
    CallerId: cfg.callerId,
    CallType: 'trans',
    Timeout: '30',
    CustomField: `${params.emergencyId}|bridge`,
  });

  try {
    const response = await fetchImpl(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: form.toString(),
      signal: AbortSignal.timeout(10_000),
    });

    const text = await response.text();
    let parsed: Record<string, unknown> = {};
    try {
      parsed = text ? (JSON.parse(text) as Record<string, unknown>) : {};
    } catch {
      parsed = {};
    }

    if (!response.ok) {
      const restEx = parsed.RestException as Record<string, unknown> | undefined;
      return {
        ok: false,
        error:
          (typeof restEx?.Message === 'string' && restEx.Message) ||
          `Exotel bridge error (HTTP ${response.status}).`,
      };
    }

    const call = (parsed.Call ?? parsed) as Record<string, unknown>;
    const sid = typeof call.Sid === 'string' ? call.Sid : '';
    return sid
      ? { ok: true, callSid: sid, status: String(call.Status ?? 'bridging') }
      : { ok: false, error: 'Exotel bridge returned no Call Sid.' };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? `Exotel bridge failed: ${err.message}`
          : 'Exotel bridge failed.',
    };
  }
}
