import crypto from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { handleFcmTokenRequest } from '../../api/fcm-token.ts';
import { sendFcmEmergencyPushes } from '../../server/fcmService.ts';
import {
  clearStoredFcmToken,
  isValidFcmTokenFormat,
  resolveStoredFcmToken,
  saveStoredFcmToken,
} from '../../server/fcmTokenStore.ts';
import { checkRateLimit, resetRateLimiterForTests } from '../../server/rateLimiter.ts';
import { isValidEmailAddress, sendResendEmergencyEmails } from '../../server/resendService.ts';
import { isValidTelegramChatId, sendTelegramEmergencyAlerts } from '../../server/telegramService.ts';

function createMockReqRes(method: string, body: unknown, headers: Record<string, string> = {}) {
  const req = {
    method,
    headers,
    body,
    socket: { remoteAddress: '127.0.0.1' },
  } as unknown as IncomingMessage;

  let statusCode = 200;
  let rawBody = '';
  const res = {
    setHeader: () => {},
    end: (chunk: string) => {
      rawBody = chunk;
    },
    get statusCode() {
      return statusCode;
    },
    set statusCode(code: number) {
      statusCode = code;
    },
  } as unknown as ServerResponse;

  return {
    req,
    res,
    getResult: () => ({
      statusCode,
      body: rawBody ? (JSON.parse(rawBody) as Record<string, unknown>) : {},
    }),
  };
}

describe('Free-tier emergency integrations & security guards', () => {
  afterEach(async () => {
    vi.restoreAllMocks();
    resetRateLimiterForTests();
    await clearStoredFcmToken(1, { VERCEL: '1' });
  });

  it('validates Telegram chat IDs and enforces caregiver consent', async () => {
    expect(isValidTelegramChatId('123456789')).toBe(true);
    expect(isValidTelegramChatId('-1001234567890')).toBe(true);
    expect(isValidTelegramChatId('abc')).toBe(false);

    const results = await sendTelegramEmergencyAlerts({
      caregivers: [
        { slot: 1, name: 'NoConsent', telegramChatId: '123456789', notificationConsent: false },
        { slot: 2, name: 'BadId', telegramChatId: 'bad-id', notificationConsent: true },
        { slot: 3, name: 'Valid', telegramChatId: '987654321', notificationConsent: true },
      ],
      messageText: 'Emergency test',
      testMode: true,
      env: {},
    });

    expect(results[0].status).toBe('skipped');
    expect(results[1].status).toBe('failed');
    expect(results[2].status).toBe('simulated');
  });

  it('dispatches Telegram Bot API message when configured and consented', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ ok: true, result: { message_id: 42 } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    const results = await sendTelegramEmergencyAlerts({
      caregivers: [
        { slot: 1, name: 'CG1', telegramChatId: '123456789', notificationConsent: true },
      ],
      messageText: 'SpeakEase Emergency',
      testMode: false,
      env: { TELEGRAM_BOT_TOKEN: '123:test-token' },
    });

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(results[0].status).toBe('accepted');
    expect(results[0].messageId).toBe(42);
  });

  it('validates email addresses and dispatches Resend emergency emails truthfully', async () => {
    expect(isValidEmailAddress('caregiver@example.com')).toBe(true);
    expect(isValidEmailAddress('invalid-email')).toBe(false);

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ id: 'email_123' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    const results = await sendResendEmergencyEmails({
      caregivers: [
        { slot: 1, name: 'CG1', email: 'caregiver@example.com', notificationConsent: true },
        { slot: 2, name: 'CG2', email: 'no-consent@example.com', notificationConsent: false },
      ],
      subject: 'SpeakEase Emergency',
      messageText: 'Emergency at 17.385, 78.486',
      testMode: false,
      env: {
        RESEND_API_KEY: 're_test_key',
        RESEND_FROM_EMAIL: 'alerts@speakease.app',
      },
    });

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(results[0].status).toBe('accepted');
    expect(results[0].emailId).toBe('email_123');
    expect(results[1].status).toBe('skipped');
  });

  it('enforces auth, consent, and token format on /api/fcm-token', async () => {
    expect(isValidFcmTokenFormat('short')).toBe(false);
    expect(isValidFcmTokenFormat('fcm_valid_token_example_1234567890')).toBe(true);

    // Unauthenticated rejected when Firebase/Admin auth is configured
    const unauth = createMockReqRes('POST', {
      slot: 1,
      fcmToken: 'fcm_valid_token_example_1234567890',
      notificationConsent: true,
    });
    await handleFcmTokenRequest(unauth.req, unauth.res, {
      SPEAKEASE_ADMIN_PASSWORD: 'strong-admin-password',
      VERCEL: '1',
    });
    expect(unauth.getResult().statusCode).toBe(401);

    // Missing consent rejected
    const noConsent = createMockReqRes('POST', {
      slot: 1,
      fcmToken: 'fcm_valid_token_example_1234567890',
      notificationConsent: false,
    });
    await handleFcmTokenRequest(noConsent.req, noConsent.res, { VERCEL: '1' });
    expect(noConsent.getResult().statusCode).toBe(400);

    // Valid local registration succeeds
    const valid = createMockReqRes('POST', {
      slot: 1,
      fcmToken: 'fcm_valid_token_example_1234567890',
      notificationConsent: true,
    });
    await handleFcmTokenRequest(valid.req, valid.res, {});
    expect(valid.getResult().statusCode).toBe(200);
    expect(await resolveStoredFcmToken(1)).toBe('fcm_valid_token_example_1234567890');
  });

  it('detects expired FCM tokens on UNREGISTERED response', async () => {
    const { privateKey } = crypto.generateKeyPairSync('rsa', {
      modulusLength: 2048,
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
      publicKeyEncoding: { type: 'spki', format: 'pem' },
    });

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('oauth2.googleapis.com')) {
        return new Response(JSON.stringify({ access_token: 'mock-oauth-token' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(
        JSON.stringify({ error: { status: 'UNREGISTERED', message: 'Token expired' } }),
        { status: 404, headers: { 'Content-Type': 'application/json' } },
      );
    });

    await saveStoredFcmToken(
      { slot: 1, token: 'expired_fcm_token_example_1234567890' },
      {},
    );

    const results = await sendFcmEmergencyPushes({
      caregivers: [
        {
          slot: 1,
          name: 'CG1',
          fcmToken: 'expired_fcm_token_example_1234567890',
          notificationConsent: true,
        },
      ],
      title: 'SpeakEase Emergency',
      body: 'Need help',
      testMode: false,
      env: {
        FIREBASE_PROJECT_ID: 'speakease-test',
        FIREBASE_SERVICE_ACCOUNT_JSON: JSON.stringify({
          client_email: 'sa@speakease-test.iam.gserviceaccount.com',
          private_key: privateKey,
        }),
        VERCEL: '1',
      },
    });

    expect(results[0].status).toBe('token-expired');
    expect(results[0].tokenExpired).toBe(true);
  });

  it('enforces rate limiting on emergency escalation requests', () => {
    for (let i = 0; i < 3; i++) {
      expect(checkRateLimit('test-ip', 3, 60_000, 1000).allowed).toBe(true);
    }
    const blocked = checkRateLimit('test-ip', 3, 60_000, 1000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);
  });
});
