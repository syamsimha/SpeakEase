/**
 * Server-side emergency SMS handler shared by:
 * - Vercel Serverless Function (`api/emergency-alert.ts`)
 * - Vite dev server middleware (`vite.config.ts`)
 *
 * Supports MSG91 (primary) and legacy Twilio fallback strictly from server env.
 */

export interface IncomingCaregiver {
  slot: number;
  name?: string;
  phone: string;
}

export interface IncomingLocation {
  status?: string;
  latitude?: number;
  longitude?: number;
  accuracy?: number;
  manualAddress?: string;
  mapsUrl?: string;
}

export interface IncomingUserContact {
  name?: string;
  phone?: string;
}

export interface IncomingAlertPayload {
  emergencyType?: string;
  emergencyPhrase?: string;
  location?: IncomingLocation;
  userContact?: IncomingUserContact;
  caregivers?: IncomingCaregiver[];
  triggeredAt?: string;
}

export interface ServerNotificationResult {
  slot: number;
  name: string;
  phone: string;
  status: 'sent' | 'failed' | 'not-configured' | 'skipped';
  providerMessageId?: string;
  error?: string;
  attemptedAt: number;
}

export interface ServerResponsePayload {
  statusCode: number;
  body: Record<string, unknown>;
}

export interface SmsProviderEnv {
  MSG91_AUTH_KEY?: string;
  MSG91_SENDER_ID?: string;
  MSG91_TEMPLATE_ID?: string;
  TWILIO_ACCOUNT_SID?: string;
  TWILIO_AUTH_TOKEN?: string;
  TWILIO_FROM_NUMBER?: string;
  EMERGENCY_SMS_DEFAULT_COUNTRY_CODE?: string;
}

function getLocalMsg91Config(env: SmsProviderEnv): {
  configured: boolean;
  authKey: string;
  senderId: string;
  templateId: string;
  missing: string[];
} {
  const authKey = (env.MSG91_AUTH_KEY ?? '').trim();
  const senderId = (env.MSG91_SENDER_ID ?? '').trim();
  const templateId = (env.MSG91_TEMPLATE_ID ?? '').trim();
  const missing: string[] = [];
  if (!authKey) missing.push('MSG91_AUTH_KEY');
  if (!senderId) missing.push('MSG91_SENDER_ID');
  if (!templateId) missing.push('MSG91_TEMPLATE_ID');
  return {
    configured: missing.length === 0,
    authKey,
    senderId,
    templateId,
    missing,
  };
}

function getTwilioConfig(env: SmsProviderEnv): {
  configured: boolean;
  accountSid: string;
  authToken: string;
  fromNumber: string;
  defaultCountryCode: string;
} {
  const accountSid = (env.TWILIO_ACCOUNT_SID ?? '').trim();
  const authToken = (env.TWILIO_AUTH_TOKEN ?? '').trim();
  const fromNumber = (env.TWILIO_FROM_NUMBER ?? '').trim();
  const defaultCountryCode = (
    env.EMERGENCY_SMS_DEFAULT_COUNTRY_CODE ?? ''
  ).trim();

  return {
    configured: Boolean(accountSid && authToken && fromNumber),
    accountSid,
    authToken,
    fromNumber,
    defaultCountryCode,
  };
}

export function normalizePhoneForSms(
  raw: string,
  defaultCountryCode = '',
): string {
  const cleaned = raw.trim().replace(/[^\d+]/g, '');
  if (!cleaned) return '';
  if (cleaned.startsWith('+')) {
    return `+${cleaned.slice(1).replace(/\D/g, '')}`;
  }
  const digits = cleaned.replace(/\D/g, '');
  if (!digits) return '';
  if (defaultCountryCode && /^\+\d{1,4}$/.test(defaultCountryCode) && digits.length === 10) {
    return `${defaultCountryCode}${digits}`;
  }
  return digits.startsWith('00') ? `+${digits.slice(2)}` : `+${digits}`;
}

export function isValidSmsPhone(phone: string): boolean {
  const digits = phone.replace(/\D/g, '');
  return digits.length >= 7 && digits.length <= 15;
}

function sanitizeText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function buildMapsUrlFromLocation(location?: IncomingLocation): string {
  if (!location) return '';
  if (
    typeof location.latitude === 'number' &&
    Number.isFinite(location.latitude) &&
    typeof location.longitude === 'number' &&
    Number.isFinite(location.longitude)
  ) {
    return `https://www.google.com/maps?q=${location.latitude.toFixed(6)},${location.longitude.toFixed(6)}`;
  }
  const manual = sanitizeText(location.manualAddress, 240);
  if (manual) {
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(manual)}`;
  }
  return '';
}

export function formatEmergencySmsBody(payload: IncomingAlertPayload): string {
  const emergencyType =
    sanitizeText(payload.emergencyType, 120) || 'Emergency Alert';
  const emergencyPhrase = sanitizeText(payload.emergencyPhrase, 240);
  const userName = sanitizeText(payload.userContact?.name, 80);
  const userPhone = sanitizeText(payload.userContact?.phone, 30);
  const mapsUrl = buildMapsUrlFromLocation(payload.location);
  const manualAddress = sanitizeText(payload.location?.manualAddress, 240);
  const hasCoords =
    typeof payload.location?.latitude === 'number' &&
    Number.isFinite(payload.location.latitude) &&
    typeof payload.location?.longitude === 'number' &&
    Number.isFinite(payload.location.longitude);

  const lines: string[] = [`SpeakEase EMERGENCY: ${emergencyType}`];
  if (emergencyPhrase) {
    lines.push(emergencyPhrase);
  }

  if (userName || userPhone) {
    const contactParts = [userName, userPhone].filter(Boolean).join(' - ');
    lines.push(`User: ${contactParts}`);
  }

  if (hasCoords && payload.location) {
    const lat = payload.location.latitude!.toFixed(6);
    const lng = payload.location.longitude!.toFixed(6);
    const acc =
      typeof payload.location.accuracy === 'number' &&
      Number.isFinite(payload.location.accuracy)
        ? ` (+/-${Math.round(payload.location.accuracy)}m)`
        : '';
    lines.push(`Location: ${lat}, ${lng}${acc}`);
    if (mapsUrl) {
      lines.push(`Map: ${mapsUrl}`);
    }
  } else if (manualAddress) {
    lines.push(`Location (manual): ${manualAddress}`);
    if (mapsUrl) {
      lines.push(`Map: ${mapsUrl}`);
    }
  } else {
    lines.push('Location: Unavailable (GPS not shared)');
  }

  if (payload.triggeredAt) {
    lines.push(`Time: ${sanitizeText(payload.triggeredAt, 40)}`);
  }

  return lines.join('\n');
}

export function handleEmergencyStatus(env: SmsProviderEnv): ServerResponsePayload {
  const msg91Cfg = getLocalMsg91Config(env);
  if (msg91Cfg.configured) {
    return {
      statusCode: 200,
      body: {
        configured: true,
        provider: 'msg91',
        message: 'MSG91 SMS service is configured and ready.',
      },
    };
  }
  const cfg = getTwilioConfig(env);
  if (!cfg.configured) {
    return {
      statusCode: 200,
      body: {
        configured: false,
        provider: null,
        message:
          'SMS service is not configured on the server. Set MSG91_AUTH_KEY, MSG91_SENDER_ID, and MSG91_TEMPLATE_ID in server environment variables.',
      },
    };
  }
  return {
    statusCode: 200,
    body: {
      configured: true,
      provider: 'twilio',
      message: 'SMS service is configured and ready.',
    },
  };
}

export async function handleEmergencyAlertPost(
  rawBody: unknown,
  env: SmsProviderEnv,
  fetchImpl: typeof fetch = fetch,
): Promise<ServerResponsePayload> {
  if (!rawBody || typeof rawBody !== 'object') {
    return {
      statusCode: 400,
      body: {
        ok: false,
        configured: false,
        error: 'Invalid request body. Expected JSON payload.',
      },
    };
  }

  const payload = rawBody as IncomingAlertPayload;
  const rawCaregivers = Array.isArray(payload.caregivers)
    ? payload.caregivers.slice(0, 4)
    : [];

  if (rawCaregivers.length === 0) {
    return {
      statusCode: 400,
      body: {
        ok: false,
        configured: getTwilioConfig(env).configured,
        error: 'At least one caregiver contact is required.',
      },
    };
  }

  const msg91Cfg = getLocalMsg91Config(env);
  const cfg = getTwilioConfig(env);
  const now = Date.now();

  if (msg91Cfg.configured) {
    const mapsUrl = buildMapsUrlFromLocation(payload.location);
    const locationText =
      typeof payload.location?.latitude === 'number' &&
      typeof payload.location?.longitude === 'number'
        ? `${payload.location.latitude.toFixed(6)}, ${payload.location.longitude.toFixed(6)}`
        : sanitizeText(payload.location?.manualAddress, 120) || 'Unavailable';
    const emergencyId = `SE-${now}`;
    const emergencyType = sanitizeText(payload.emergencyType, 60) || 'Emergency Alert';
    const userName = sanitizeText(payload.userContact?.name, 50) || 'SpeakEase User';

    const results: ServerNotificationResult[] = await Promise.all(
      rawCaregivers.map(async (cg, idx): Promise<ServerNotificationResult> => {
        const slot =
          typeof cg.slot === 'number' && cg.slot >= 1 && cg.slot <= 4 ? cg.slot : idx + 1;
        const name = sanitizeText(cg.name, 80) || `Caregiver ${slot}`;
        const rawPhone = sanitizeText(cg.phone, 30);
        if (!rawPhone) {
          return {
            slot,
            name,
            phone: '',
            status: 'skipped',
            error: 'No mobile number registered for this slot.',
            attemptedAt: Date.now(),
          };
        }
        const digits = rawPhone.replace(/\D/g, '');
        const mobile = digits.length === 10 ? `91${digits}` : digits;
        if (mobile.length < 10 || mobile.length > 15) {
          return {
            slot,
            name,
            phone: rawPhone,
            status: 'failed',
            error: 'Invalid mobile number format for MSG91.',
            attemptedAt: Date.now(),
          };
        }
        try {
          const response = await fetchImpl('https://control.msg91.com/api/v5/flow/', {
            method: 'POST',
            headers: {
              authkey: msg91Cfg.authKey,
              'Content-Type': 'application/json',
              Accept: 'application/json',
            },
            body: JSON.stringify({
              template_id: msg91Cfg.templateId,
              sender: msg91Cfg.senderId,
              short_url: '0',
              recipients: [
                {
                  mobiles: mobile,
                  emergency_id: emergencyId,
                  emergency_type: emergencyType,
                  user_name: userName,
                  location: locationText,
                  maps_link: mapsUrl.slice(0, 180),
                },
              ],
            }),
            signal: AbortSignal.timeout(8000),
          });
          const text = await response.text();
          let parsed: Record<string, unknown> = {};
          try {
            parsed = text ? (JSON.parse(text) as Record<string, unknown>) : {};
          } catch {
            parsed = {};
          }
          if (!response.ok || parsed.type === 'error') {
            return {
              slot,
              name,
              phone: rawPhone,
              status: 'failed',
              error:
                (typeof parsed.message === 'string' && parsed.message) ||
                `MSG91 rejected the SMS request (HTTP ${response.status}).`,
              attemptedAt: Date.now(),
            };
          }
          const requestId =
            typeof parsed.message === 'string' && parsed.message.trim()
              ? parsed.message.trim()
              : typeof parsed.request_id === 'string'
                ? parsed.request_id
                : '';
          if (!requestId) {
            return {
              slot,
              name,
              phone: rawPhone,
              status: 'failed',
              error: 'MSG91 returned an unexpected response without a request ID.',
              attemptedAt: Date.now(),
            };
          }
          return {
            slot,
            name,
            phone: rawPhone,
            status: 'sent',
            providerMessageId: requestId,
            attemptedAt: Date.now(),
          };
        } catch (err) {
          return {
            slot,
            name,
            phone: rawPhone,
            status: 'failed',
            error: err instanceof Error ? `MSG91 request failed: ${err.message}` : 'MSG91 request failed.',
            attemptedAt: Date.now(),
          };
        }
      }),
    );

    const anySent = results.some((r) => r.status === 'sent');
    return {
      statusCode: anySent ? 200 : 502,
      body: {
        ok: anySent,
        configured: true,
        provider: 'msg91',
        results,
        error: anySent
          ? undefined
          : 'MSG91 SMS delivery failed for all caregiver numbers.',
      },
    };
  }

  if (!cfg.configured) {
    const results: ServerNotificationResult[] = rawCaregivers.map((cg, idx) => {
      const slot =
        typeof cg.slot === 'number' && cg.slot >= 1 && cg.slot <= 4
          ? cg.slot
          : idx + 1;
      const phone = sanitizeText(cg.phone, 30);
      return {
        slot,
        name: sanitizeText(cg.name, 80) || `Caregiver ${slot}`,
        phone,
        status: phone ? 'not-configured' : 'skipped',
        error: phone
          ? `SMS provider is not configured on the server (missing ${msg91Cfg.missing.join(', ')}).`
          : 'No mobile number registered for this slot.',
        attemptedAt: now,
      };
    });

    return {
      statusCode: 503,
      body: {
        ok: false,
        configured: false,
        code: 'SMS_NOT_CONFIGURED',
        error:
          'SMS backend is not configured yet. Configure MSG91 (MSG91_AUTH_KEY, MSG91_SENDER_ID, MSG91_TEMPLATE_ID) on the server to send real SMS alerts.',
        results,
      },
    };
  }

  const messageBody = formatEmergencySmsBody(payload);
  const authHeader = `Basic ${btoa(`${cfg.accountSid}:${cfg.authToken}`)}`;
  const endpoint = `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(cfg.accountSid)}/Messages.json`;

  const results = await Promise.all(
    rawCaregivers.map(async (cg, idx): Promise<ServerNotificationResult> => {
      const slot =
        typeof cg.slot === 'number' && cg.slot >= 1 && cg.slot <= 4
          ? cg.slot
          : idx + 1;
      const name = sanitizeText(cg.name, 80) || `Caregiver ${slot}`;
      const rawPhone = sanitizeText(cg.phone, 30);

      if (!rawPhone) {
        return {
          slot,
          name,
          phone: '',
          status: 'skipped',
          error: 'No mobile number registered for this slot.',
          attemptedAt: Date.now(),
        };
      }

      const toPhone = normalizePhoneForSms(rawPhone, cfg.defaultCountryCode);
      if (!isValidSmsPhone(toPhone)) {
        return {
          slot,
          name,
          phone: rawPhone,
          status: 'failed',
          error: 'Invalid mobile number format. Use country code (e.g. +91... or +1...).',
          attemptedAt: Date.now(),
        };
      }

      try {
        const form = new URLSearchParams({
          To: toPhone,
          From: cfg.fromNumber,
          Body: messageBody,
        });

        const response = await fetchImpl(endpoint, {
          method: 'POST',
          headers: {
            Authorization: authHeader,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: form.toString(),
        });

        const responseText = await response.text();
        let parsed: Record<string, unknown> = {};
        try {
          parsed = responseText ? (JSON.parse(responseText) as Record<string, unknown>) : {};
        } catch {
          parsed = {};
        }

        if (!response.ok) {
          const twilioMessage =
            typeof parsed.message === 'string'
              ? parsed.message
              : `SMS provider rejected the request (HTTP ${response.status}).`;
          return {
            slot,
            name,
            phone: rawPhone,
            status: 'failed',
            error: twilioMessage,
            attemptedAt: Date.now(),
          };
        }

        const sid = typeof parsed.sid === 'string' ? parsed.sid : '';
        if (!sid) {
          return {
            slot,
            name,
            phone: rawPhone,
            status: 'failed',
            error: 'SMS provider returned an unexpected response without a message ID.',
            attemptedAt: Date.now(),
          };
        }

        return {
          slot,
          name,
          phone: rawPhone,
          status: 'sent',
          providerMessageId: sid,
          attemptedAt: Date.now(),
        };
      } catch (err) {
        return {
          slot,
          name,
          phone: rawPhone,
          status: 'failed',
          error:
            err instanceof Error
              ? err.message
              : 'Network error while contacting SMS provider.',
          attemptedAt: Date.now(),
        };
      }
    }),
  );

  const sentCount = results.filter((r) => r.status === 'sent').length;
  const ok = sentCount > 0;

  return {
    statusCode: ok ? 200 : 502,
    body: {
      ok,
      configured: true,
      sentCount,
      totalCount: results.filter((r) => r.status !== 'skipped').length,
      results,
    },
  };
}
