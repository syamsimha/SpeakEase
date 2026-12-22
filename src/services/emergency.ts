import type {
  CaregiverNotificationResult,
  CaregiverSlotNumber,
  EmergencyAlertState,
  EmergencyCaregiver,
  EmergencyLocation,
  EmergencyUserContact,
  SmsServiceStatus,
} from '../types';

export const EMPTY_CALL_STATUSES: Record<CaregiverSlotNumber, 'not-called' | 'dialer-opened'> = {
  1: 'not-called',
  2: 'not-called',
  3: 'not-called',
  4: 'not-called',
};

export function createInitialEmergencyAlertState(): EmergencyAlertState {
  return {
    status: 'idle',
    emergencyTypeId: '',
    emergencyTypeLabel: '',
    emergencyPhrase: '',
    triggeredAt: null,
    location: { status: 'idle' },
    notifications: [],
    callStatuses: { ...EMPTY_CALL_STATUSES },
    callQueueIndex: null,
  };
}

export function normalizePhoneNumber(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const hasLeadingPlus = trimmed.startsWith('+');
  const digits = trimmed.replace(/\D/g, '');
  if (!digits) return '';
  return hasLeadingPlus ? `+${digits}` : digits;
}

export function isValidPhoneNumber(raw: string): boolean {
  const cleaned = raw.trim();
  if (!cleaned) return false;
  if (/[^0-9+\-\s().]/.test(cleaned)) return false;
  const digits = cleaned.replace(/\D/g, '');
  return digits.length >= 7 && digits.length <= 15;
}

export function isValidEmail(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return true;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed) && trimmed.length <= 254;
}

export function isValidTelegramChatId(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return true;
  return /^-?\d{5,20}$/.test(trimmed);
}

export function buildOpenStreetMapUrl(coords: {
  latitude: number;
  longitude: number;
}): string {
  const lat = coords.latitude.toFixed(6);
  const lon = coords.longitude.toFixed(6);
  return `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=16/${lat}/${lon}`;
}

export function buildManualOsmUrl(address: string): string {
  const trimmed = address.trim();
  if (!trimmed) return '';
  return `https://www.openstreetmap.org/search?query=${encodeURIComponent(trimmed)}`;
}

export const buildGoogleMapsUrl = buildOpenStreetMapUrl;
export const buildManualMapsUrl = buildManualOsmUrl;

export function buildTelUrl(phone: string): string {
  const normalized = normalizePhoneNumber(phone);
  return normalized ? `tel:${normalized}` : '';
}

export function buildSmsShareUrl(phone: string, body: string): string {
  const normalized = normalizePhoneNumber(phone);
  if (!normalized) return '';
  return `sms:${normalized}?body=${encodeURIComponent(body)}`;
}

export function buildEmergencyMessageText(params: {
  emergencyTypeLabel: string;
  emergencyPhrase?: string;
  location: EmergencyLocation;
  userContact: EmergencyUserContact;
  triggeredAt?: number | null;
}): string {
  const lines: string[] = [
    `SpeakEase EMERGENCY: ${params.emergencyTypeLabel || 'Emergency Alert'}`,
  ];

  if (params.emergencyPhrase?.trim()) {
    lines.push(params.emergencyPhrase.trim());
  }

  const userName = params.userContact.name.trim();
  const userPhone = params.userContact.phone.trim();
  if (userName || userPhone) {
    lines.push(`User: ${[userName, userPhone].filter(Boolean).join(' - ')}`);
  }

  if (
    params.location.status === 'detected' &&
    typeof params.location.latitude === 'number' &&
    typeof params.location.longitude === 'number'
  ) {
    const acc =
      typeof params.location.accuracy === 'number'
        ? ` (+/-${Math.round(params.location.accuracy)}m)`
        : '';
    lines.push(
      `Location: ${params.location.latitude.toFixed(6)}, ${params.location.longitude.toFixed(6)}${acc}`,
    );
    if (params.location.mapsUrl) {
      lines.push(`Map: ${params.location.mapsUrl}`);
    }
  } else if (
    params.location.status === 'manual' &&
    params.location.manualAddress?.trim()
  ) {
    lines.push(`Location (manual): ${params.location.manualAddress.trim()}`);
    if (params.location.mapsUrl) {
      lines.push(`Map: ${params.location.mapsUrl}`);
    }
  } else {
    lines.push('Location: Unavailable (GPS not shared)');
  }

  if (params.triggeredAt) {
    lines.push(`Time: ${new Date(params.triggeredAt).toISOString()}`);
  }

  return lines.join('\n');
}

export function detectCurrentLocation(
  timeoutMs = 10000,
): Promise<EmergencyLocation> {
  return new Promise((resolve) => {
    if (
      typeof navigator === 'undefined' ||
      !navigator.geolocation ||
      typeof navigator.geolocation.getCurrentPosition !== 'function'
    ) {
      resolve({
        status: 'unavailable',
        errorMessage: 'Geolocation is not supported on this device or browser.',
        updatedAt: Date.now(),
      });
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const { latitude, longitude, accuracy } = position.coords;
        resolve({
          status: 'detected',
          latitude,
          longitude,
          accuracy,
          mapsUrl: buildGoogleMapsUrl({ latitude, longitude }),
          updatedAt: Date.now(),
        });
      },
      (error) => {
        const isDenied = error.code === 1;
        resolve({
          status: isDenied ? 'denied' : 'unavailable',
          errorMessage: isDenied
            ? 'Location permission was denied. Please enter your location manually.'
            : error.message ||
              'Unable to detect GPS location. Please enter your location manually.',
          updatedAt: Date.now(),
        });
      },
      {
        enableHighAccuracy: true,
        timeout: timeoutMs,
        maximumAge: 30000,
      },
    );
  });
}

export async function fetchSmsServiceStatus(): Promise<SmsServiceStatus> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return {
      checked: true,
      configured: false,
      provider: null,
      message: 'Device is offline. SMS notifications cannot be sent right now.',
    };
  }

  try {
    const response = await fetch('/api/emergency-alert', {
      method: 'GET',
      headers: { Accept: 'application/json' },
      cache: 'no-store',
    });
    if (!response.ok) {
      return {
        checked: true,
        configured: false,
        provider: null,
        message: `SMS service check failed (HTTP ${response.status}).`,
      };
    }
    const data = (await response.json()) as Partial<SmsServiceStatus>;
    return {
      checked: true,
      configured: Boolean(data.configured),
      provider: typeof data.provider === 'string' ? data.provider : null,
      message: typeof data.message === 'string' ? data.message : undefined,
    };
  } catch {
    return {
      checked: true,
      configured: false,
      provider: null,
      message:
        'Emergency SMS backend endpoint is unreachable. Use direct Call or Phone SMS buttons below.',
    };
  }
}

export interface SendEmergencyAlertsResponse {
  httpOk: boolean;
  configured: boolean;
  results: CaregiverNotificationResult[];
  error?: string;
}

export async function sendEmergencyAlerts(params: {
  emergencyTypeLabel: string;
  emergencyPhrase: string;
  location: EmergencyLocation;
  userContact: EmergencyUserContact;
  caregivers: EmergencyCaregiver[];
  triggeredAt: number;
}): Promise<SendEmergencyAlertsResponse> {
  const registered = params.caregivers.filter((c) => c.phone.trim().length > 0);
  const unregisteredResults: CaregiverNotificationResult[] = params.caregivers
    .filter((c) => c.phone.trim().length === 0)
    .map((c) => ({
      slot: c.slot,
      name: c.name.trim() || `Caregiver ${c.slot}`,
      phone: '',
      status: 'skipped',
      error: 'No mobile number registered for this slot.',
      attemptedAt: Date.now(),
    }));

  if (registered.length === 0) {
    return {
      httpOk: false,
      configured: false,
      results: unregisteredResults,
      error: 'No caregiver phone numbers are registered yet.',
    };
  }

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    const offlineResults: CaregiverNotificationResult[] = params.caregivers.map(
      (c) => ({
        slot: c.slot,
        name: c.name.trim() || `Caregiver ${c.slot}`,
        phone: c.phone.trim(),
        status: c.phone.trim() ? 'offline' : 'skipped',
        error: c.phone.trim()
          ? 'You are offline. SMS notification could not be sent.'
          : 'No mobile number registered for this slot.',
        attemptedAt: Date.now(),
      }),
    );
    return {
      httpOk: false,
      configured: false,
      results: offlineResults,
      error: 'You are offline. Use the Call buttons to dial caregivers directly.',
    };
  }

  try {
    const response = await fetch('/api/emergency-alert', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        emergencyType: params.emergencyTypeLabel,
        emergencyPhrase: params.emergencyPhrase,
        location: params.location,
        userContact: params.userContact,
        caregivers: params.caregivers.map((c) => ({
          slot: c.slot,
          name: c.name.trim(),
          phone: c.phone.trim(),
        })),
        triggeredAt: new Date(params.triggeredAt).toISOString(),
      }),
    });

    const contentType = response.headers.get('content-type') ?? '';
    if (!contentType.includes('application/json')) {
      const unreachableResults: CaregiverNotificationResult[] =
        params.caregivers.map((c) => ({
          slot: c.slot,
          name: c.name.trim() || `Caregiver ${c.slot}`,
          phone: c.phone.trim(),
          status: c.phone.trim() ? 'not-configured' : 'skipped',
          error: c.phone.trim()
            ? 'SMS API endpoint returned an unexpected response. Verify backend deployment.'
            : 'No mobile number registered for this slot.',
          attemptedAt: Date.now(),
        }));
      return {
        httpOk: false,
        configured: false,
        results: unreachableResults,
        error:
          'Emergency SMS API endpoint is not available in this environment. Use Call or Phone SMS buttons below.',
      };
    }

    const data = (await response.json()) as {
      ok?: boolean;
      configured?: boolean;
      error?: string;
      results?: CaregiverNotificationResult[];
    };

    const serverResults: CaregiverNotificationResult[] = Array.isArray(data.results)
      ? data.results.map((r) => ({
          slot: r.slot,
          name: r.name || `Caregiver ${r.slot}`,
          phone: r.phone ?? '',
          status: r.status,
          providerMessageId: r.providerMessageId,
          error: r.error,
          attemptedAt: r.attemptedAt ?? Date.now(),
        }))
      : params.caregivers.map((c) => ({
          slot: c.slot,
          name: c.name.trim() || `Caregiver ${c.slot}`,
          phone: c.phone.trim(),
          status: c.phone.trim()
            ? data.configured === false
              ? 'not-configured'
              : 'failed'
            : 'skipped',
          error: c.phone.trim()
            ? data.error || 'SMS delivery failed.'
            : 'No mobile number registered for this slot.',
          attemptedAt: Date.now(),
        }));

    return {
      httpOk: response.ok && Boolean(data.ok),
      configured: Boolean(data.configured),
      results: serverResults,
      error: data.error,
    };
  } catch (err) {
    const failedResults: CaregiverNotificationResult[] = params.caregivers.map(
      (c) => ({
        slot: c.slot,
        name: c.name.trim() || `Caregiver ${c.slot}`,
        phone: c.phone.trim(),
        status: c.phone.trim() ? 'failed' : 'skipped',
        error: c.phone.trim()
          ? err instanceof Error
            ? err.message
            : 'Could not reach emergency SMS backend.'
          : 'No mobile number registered for this slot.',
        attemptedAt: Date.now(),
      }),
    );

    return {
      httpOk: false,
      configured: false,
      results: failedResults,
      error:
        'Could not reach emergency SMS backend. Use Call or Phone SMS buttons below.',
    };
  }
}

export function deriveOverallWorkflowStatus(
  results: CaregiverNotificationResult[],
): EmergencyAlertState['status'] {
  const attempted = results.filter((r) => r.status !== 'skipped');
  if (attempted.length === 0) return 'attention-needed';
  const sentCount = attempted.filter((r) => r.status === 'sent').length;
  if (sentCount === attempted.length) return 'active';
  if (sentCount > 0) return 'partial';
  return 'attention-needed';
}

export function deriveMultiChannelWorkflowStatus(
  smsResults: CaregiverNotificationResult[],
  channelResults?: {
    telegram?: Array<{ status: string }>;
    email?: Array<{ status: string }>;
    fcm?: Array<{ status: string }>;
    sms?: Array<{ status: string }>;
  },
): EmergencyAlertState['status'] {
  if (!channelResults) {
    return deriveOverallWorkflowStatus(smsResults);
  }

  const allEntries = [
    ...(channelResults.telegram ?? []),
    ...(channelResults.email ?? []),
    ...(channelResults.fcm ?? []),
    ...(channelResults.sms ?? []),
  ];
  const attempted = allEntries.filter((r) => r.status !== 'skipped');
  if (attempted.length === 0) {
    return 'attention-needed';
  }

  const isSuccess = (s: string) => s === 'accepted' || s === 'sent' || s === 'simulated';
  const successCount = attempted.filter((r) => isSuccess(r.status)).length;

  if (successCount === attempted.length) return 'active';
  if (successCount > 0) return 'partial';
  return 'attention-needed';
}

export function deriveOverallChannelError(
  channelResults: {
    telegram?: Array<{ status: string; error?: string }>;
    email?: Array<{ status: string; error?: string }>;
    fcm?: Array<{ status: string; error?: string }>;
    sms?: Array<{ status: string; error?: string }>;
  },
  overallStatus: EmergencyAlertState['status'],
): string | undefined {
  if (overallStatus === 'active' || overallStatus === 'partial') {
    return undefined;
  }

  const allEntries = [
    ...(channelResults.telegram ?? []),
    ...(channelResults.email ?? []),
    ...(channelResults.fcm ?? []),
    ...(channelResults.sms ?? []),
  ];
  const nonSkipped = allEntries.filter((r) => r.status !== 'skipped');
  if (nonSkipped.length === 0) {
    return 'No eligible caregiver destinations or notification consent granted.';
  }

  const failedErrors = nonSkipped
    .filter((r) => r.status === 'failed' && r.error)
    .map((r) => r.error as string);
  if (failedErrors.length > 0) {
    return `All emergency notification channels failed (${failedErrors[0]}).`;
  }

  return 'No notification channels are configured or able to deliver alerts.';
}
