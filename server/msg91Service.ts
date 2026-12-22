import { resolveAllSecrets } from './secretStore.ts';

export interface Msg91Config {
  configured: boolean;
  authKey: string;
  senderId: string;
  templateId: string;
  missing: string[];
}

export function getMsg91Config(
  env: Record<string, string | undefined>,
): Msg91Config {
  const secrets = resolveAllSecrets(env);
  const authKey = secrets.MSG91_AUTH_KEY ?? '';
  const senderId = secrets.MSG91_SENDER_ID ?? '';
  const templateId = secrets.MSG91_TEMPLATE_ID ?? '';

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

export interface Msg91RecipientResult {
  slot: number;
  name: string;
  phone: string;
  status: 'sent' | 'failed' | 'not-configured' | 'skipped';
  providerMessageId?: string;
  error?: string;
  attemptedAt: number;
}

function toMsg91Mobile(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10) return `91${digits}`;
  return digits;
}

export async function sendMsg91EmergencySms(params: {
  emergencyId: string;
  emergencyType: string;
  userName?: string;
  locationText: string;
  mapsUrl: string;
  caregivers: Array<{ slot: number; name: string; phone: string }>;
  env: Record<string, string | undefined>;
  fetchImpl?: typeof fetch;
}): Promise<{
  configured: boolean;
  results: Msg91RecipientResult[];
  error?: string;
}> {
  const cfg = getMsg91Config(params.env);
  const now = Date.now();

  if (!cfg.configured) {
    return {
      configured: false,
      error: `MSG91 is not configured (missing: ${cfg.missing.join(', ')}).`,
      results: params.caregivers.map((cg) => ({
        slot: cg.slot,
        name: cg.name || `Caregiver ${cg.slot}`,
        phone: cg.phone,
        status: cg.phone.trim() ? 'not-configured' : 'skipped',
        error: cg.phone.trim()
          ? `Missing MSG91 configuration: ${cfg.missing.join(', ')}.`
          : 'No mobile number registered for this slot.',
        attemptedAt: now,
      })),
    };
  }

  const fetchImpl = params.fetchImpl ?? fetch;
  const endpoint = 'https://control.msg91.com/api/v5/flow/';

  const results = await Promise.all(
    params.caregivers.map(async (cg): Promise<Msg91RecipientResult> => {
      const name = cg.name.trim() || `Caregiver ${cg.slot}`;
      const rawPhone = cg.phone.trim();
      if (!rawPhone) {
        return {
          slot: cg.slot,
          name,
          phone: '',
          status: 'skipped',
          error: 'No mobile number registered for this slot.',
          attemptedAt: Date.now(),
        };
      }

      const mobile = toMsg91Mobile(rawPhone);
      if (mobile.length < 10 || mobile.length > 15) {
        return {
          slot: cg.slot,
          name,
          phone: rawPhone,
          status: 'failed',
          error: 'Invalid mobile number format for MSG91.',
          attemptedAt: Date.now(),
        };
      }

      try {
        const response = await fetchImpl(endpoint, {
          method: 'POST',
          headers: {
            authkey: cfg.authKey,
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify({
            template_id: cfg.templateId,
            sender: cfg.senderId,
            short_url: '0',
            recipients: [
              {
                mobiles: mobile,
                emergency_id: params.emergencyId,
                emergency_type: params.emergencyType.slice(0, 60),
                user_name: (params.userName || 'SpeakEase User').slice(0, 50),
                location: params.locationText.slice(0, 120),
                maps_link: params.mapsUrl.slice(0, 180),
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
            slot: cg.slot,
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
            slot: cg.slot,
            name,
            phone: rawPhone,
            status: 'failed',
            error: 'MSG91 returned an unexpected response without a request ID.',
            attemptedAt: Date.now(),
          };
        }

        return {
          slot: cg.slot,
          name,
          phone: rawPhone,
          status: 'sent',
          providerMessageId: requestId,
          attemptedAt: Date.now(),
        };
      } catch (err) {
        return {
          slot: cg.slot,
          name,
          phone: rawPhone,
          status: 'failed',
          error:
            err instanceof Error
              ? `MSG91 request failed: ${err.message}`
              : 'MSG91 request failed.',
          attemptedAt: Date.now(),
        };
      }
    }),
  );

  return { configured: true, results };
}
