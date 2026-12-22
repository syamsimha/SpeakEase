import { resolveAllSecrets } from './secretStore.ts';

export interface TelegramConfig {
  configured: boolean;
  botToken: string;
  missing: string[];
}

export interface TelegramCaregiverTarget {
  slot: number;
  name: string;
  telegramChatId?: string;
  notificationConsent?: boolean;
}

export interface TelegramRecipientResult {
  slot: number;
  name: string;
  chatId: string;
  status: 'accepted' | 'failed' | 'not-configured' | 'skipped' | 'simulated';
  messageId?: number;
  error?: string;
}

export function isValidTelegramChatId(raw: string): boolean {
  const trimmed = raw.trim();
  return /^-?\d{5,20}$/.test(trimmed);
}

export function getTelegramConfig(
  env: Record<string, string | undefined>,
): TelegramConfig {
  const secrets = resolveAllSecrets(env);
  const botToken = (secrets.TELEGRAM_BOT_TOKEN ?? '').trim();
  const missing: string[] = [];
  if (!botToken) {
    missing.push('TELEGRAM_BOT_TOKEN');
  }
  return {
    configured: Boolean(botToken),
    botToken,
    missing,
  };
}

export async function validateTelegramConnection(
  env: Record<string, string | undefined>,
): Promise<{
  connected: boolean;
  configured: boolean;
  botUsername?: string;
  error?: string;
  missing?: string[];
}> {
  const cfg = getTelegramConfig(env);
  if (!cfg.configured) {
    return {
      connected: false,
      configured: false,
      missing: cfg.missing,
      error: 'Telegram Bot Token is not configured.',
    };
  }

  try {
    const res = await fetch(`https://api.telegram.org/bot${cfg.botToken}/getMe`, {
      method: 'GET',
      signal: AbortSignal.timeout(8000),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      result?: { username?: string };
      description?: string;
    };
    if (!res.ok || !data.ok) {
      return {
        connected: false,
        configured: true,
        error: data.description || `Telegram getMe failed (${res.status}).`,
      };
    }
    return {
      connected: true,
      configured: true,
      botUsername: data.result?.username,
    };
  } catch (err) {
    return {
      connected: false,
      configured: true,
      error: err instanceof Error ? err.message : 'Network error reaching Telegram Bot API.',
    };
  }
}

export async function sendTelegramEmergencyAlerts(params: {
  caregivers: TelegramCaregiverTarget[];
  messageText: string;
  testMode: boolean;
  env: Record<string, string | undefined>;
  fetchImpl?: typeof fetch;
}): Promise<TelegramRecipientResult[]> {
  const cfg = getTelegramConfig(params.env);
  const results: TelegramRecipientResult[] = [];

  for (const cg of params.caregivers) {
    const chatId = (cg.telegramChatId ?? '').trim();
    if (!cg.notificationConsent) {
      results.push({
        slot: cg.slot,
        name: cg.name,
        chatId,
        status: 'skipped',
        error: 'Caregiver notification consent not granted.',
      });
      continue;
    }

    if (!chatId) {
      results.push({
        slot: cg.slot,
        name: cg.name,
        chatId: '',
        status: 'skipped',
        error: 'No Telegram chat ID configured for caregiver.',
      });
      continue;
    }

    if (!isValidTelegramChatId(chatId)) {
      results.push({
        slot: cg.slot,
        name: cg.name,
        chatId,
        status: 'failed',
        error: 'Invalid Telegram chat ID format (expected numeric ID).',
      });
      continue;
    }

    if (params.testMode) {
      results.push({
        slot: cg.slot,
        name: cg.name,
        chatId,
        status: 'simulated',
      });
      continue;
    }

    if (!cfg.configured) {
      results.push({
        slot: cg.slot,
        name: cg.name,
        chatId,
        status: 'not-configured',
        error: 'TELEGRAM_BOT_TOKEN is not configured on the server.',
      });
      continue;
    }

    try {
      const fetchFn = params.fetchImpl ?? fetch;
      const response = await fetchFn(
        `https://api.telegram.org/bot${cfg.botToken}/sendMessage`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            chat_id: chatId,
            text: params.messageText.slice(0, 4000),
            disable_web_page_preview: false,
          }),
          signal: AbortSignal.timeout(8000),
        },
      );
      const data = (await response.json()) as {
        ok?: boolean;
        result?: { message_id?: number };
        description?: string;
      };
      if (response.ok && data.ok) {
        results.push({
          slot: cg.slot,
          name: cg.name,
          chatId,
          status: 'accepted',
          messageId: data.result?.message_id,
        });
      } else {
        results.push({
          slot: cg.slot,
          name: cg.name,
          chatId,
          status: 'failed',
          error: data.description || `Telegram API error (${response.status}).`,
        });
      }
    } catch (err) {
      results.push({
        slot: cg.slot,
        name: cg.name,
        chatId,
        status: 'failed',
        error: err instanceof Error ? err.message : 'Telegram request failed.',
      });
    }
  }

  return results;
}
