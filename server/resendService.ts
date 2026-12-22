import { resolveAllSecrets } from './secretStore.ts';

export interface ResendConfig {
  configured: boolean;
  apiKey: string;
  fromEmail: string;
  missing: string[];
  usingSandboxSender: boolean;
}

export interface ResendCaregiverTarget {
  slot: number;
  name: string;
  email?: string;
  notificationConsent?: boolean;
}

export interface ResendRecipientResult {
  slot: number;
  name: string;
  email: string;
  status: 'accepted' | 'failed' | 'not-configured' | 'skipped' | 'simulated';
  emailId?: string;
  error?: string;
}

export function isValidEmailAddress(raw: string): boolean {
  const trimmed = raw.trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed) && trimmed.length <= 254;
}

export function getResendConfig(
  env: Record<string, string | undefined>,
): ResendConfig {
  const secrets = resolveAllSecrets(env);
  const apiKey = (secrets.RESEND_API_KEY ?? '').trim();
  const fromEmail = (secrets.RESEND_FROM_EMAIL ?? '').trim();
  const missing: string[] = [];
  if (!apiKey) missing.push('RESEND_API_KEY');
  if (!fromEmail || !isValidEmailAddress(fromEmail)) missing.push('RESEND_FROM_EMAIL');

  const usingSandboxSender = fromEmail.toLowerCase().endsWith('@resend.dev');
  return {
    configured: missing.length === 0,
    apiKey,
    fromEmail,
    missing,
    usingSandboxSender,
  };
}

export async function validateResendConnection(
  env: Record<string, string | undefined>,
): Promise<{
  connected: boolean;
  configured: boolean;
  usingSandboxSender: boolean;
  error?: string;
  missing?: string[];
}> {
  const cfg = getResendConfig(env);
  if (!cfg.configured) {
    return {
      connected: false,
      configured: false,
      usingSandboxSender: cfg.usingSandboxSender,
      missing: cfg.missing,
      error: 'Resend API key or valid sender email is not configured.',
    };
  }

  try {
    const res = await fetch('https://api.resend.com/domains', {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${cfg.apiKey}`,
      },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { message?: string };
      return {
        connected: false,
        configured: true,
        usingSandboxSender: cfg.usingSandboxSender,
        error: body.message || `Resend validation failed (${res.status}).`,
      };
    }
    return {
      connected: true,
      configured: true,
      usingSandboxSender: cfg.usingSandboxSender,
    };
  } catch (err) {
    return {
      connected: false,
      configured: true,
      usingSandboxSender: cfg.usingSandboxSender,
      error: err instanceof Error ? err.message : 'Network error reaching Resend API.',
    };
  }
}

export async function sendResendEmergencyEmails(params: {
  caregivers: ResendCaregiverTarget[];
  subject: string;
  messageText: string;
  testMode: boolean;
  env: Record<string, string | undefined>;
}): Promise<ResendRecipientResult[]> {
  const cfg = getResendConfig(params.env);
  const results: ResendRecipientResult[] = [];

  for (const cg of params.caregivers) {
    const email = (cg.email ?? '').trim();
    if (!cg.notificationConsent) {
      results.push({
        slot: cg.slot,
        name: cg.name,
        email,
        status: 'skipped',
        error: 'Caregiver notification consent not granted.',
      });
      continue;
    }

    if (!email) {
      results.push({
        slot: cg.slot,
        name: cg.name,
        email: '',
        status: 'skipped',
        error: 'No email address configured for caregiver.',
      });
      continue;
    }

    if (!isValidEmailAddress(email)) {
      results.push({
        slot: cg.slot,
        name: cg.name,
        email,
        status: 'failed',
        error: 'Invalid email address format.',
      });
      continue;
    }

    if (params.testMode) {
      results.push({
        slot: cg.slot,
        name: cg.name,
        email,
        status: 'simulated',
      });
      continue;
    }

    if (!cfg.configured) {
      results.push({
        slot: cg.slot,
        name: cg.name,
        email,
        status: 'not-configured',
        error: `Missing Resend config: ${cfg.missing.join(', ')}`,
      });
      continue;
    }

    try {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${cfg.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: cfg.fromEmail,
          to: [email],
          subject: params.subject.slice(0, 180),
          text: params.messageText.slice(0, 8000),
        }),
        signal: AbortSignal.timeout(8000),
      });
      const data = (await response.json().catch(() => ({}))) as {
        id?: string;
        message?: string;
      };
      if (response.ok && data.id) {
        results.push({
          slot: cg.slot,
          name: cg.name,
          email,
          status: 'accepted',
          emailId: data.id,
        });
      } else {
        results.push({
          slot: cg.slot,
          name: cg.name,
          email,
          status: 'failed',
          error: data.message || `Resend API error (${response.status}).`,
        });
      }
    } catch (err) {
      results.push({
        slot: cg.slot,
        name: cg.name,
        email,
        status: 'failed',
        error: err instanceof Error ? err.message : 'Resend request failed.',
      });
    }
  }

  return results;
}
