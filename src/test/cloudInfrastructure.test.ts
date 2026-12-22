import crypto from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createAndStartEmergencyEscalation,
  resetEscalationMemoryForTests,
} from '../../server/escalationEngine.ts';
import {
  clearStoredFcmToken,
  resetFcmTokenMemoryForTests,
  resolveStoredFcmToken,
  saveStoredFcmToken,
} from '../../server/fcmTokenStore.ts';
import {
  deleteFirestoreDocument,
  readFirestoreDocument,
  resetFirebaseAccessTokenCacheForTests,
  writeFirestoreDocument,
} from '../../server/firebaseAdminRest.ts';
import {
  checkDistributedRateLimit,
  resetRateLimiterForTests,
} from '../../server/rateLimiter.ts';

function makeServiceAccountEnv() {
  const { privateKey } = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    publicKeyEncoding: { type: 'spki', format: 'pem' },
  });
  return {
    FIREBASE_PROJECT_ID: 'speakease-prod',
    FIREBASE_SERVICE_ACCOUNT_JSON: JSON.stringify({
      client_email: 'sa@speakease-prod.iam.gserviceaccount.com',
      private_key: privateKey,
    }),
  };
}

describe('Cloud infrastructure: Firestore persistence & Upstash rate limiting', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    resetRateLimiterForTests();
    resetFcmTokenMemoryForTests();
    resetFirebaseAccessTokenCacheForTests();
    resetEscalationMemoryForTests();
  });

  it('performs Firestore write, read, and delete operations via REST', async () => {
    const env = makeServiceAccountEnv();
    const mockFetch = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('oauth2.googleapis.com')) {
        return new Response(JSON.stringify({ access_token: 'mock-access-token' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (init?.method === 'PATCH') {
        return new Response(JSON.stringify({ name: 'doc' }), { status: 200 });
      }
      if (init?.method === 'GET') {
        return new Response(
          JSON.stringify({
            fields: {
              slot: { integerValue: '1' },
              token: { stringValue: 'fcm_firestore_token_1234567890' },
            },
          }),
          { status: 200 },
        );
      }
      if (init?.method === 'DELETE') {
        return new Response('{}', { status: 200 });
      }
      return new Response('{}', { status: 404 });
    });

    const writeRes = await writeFirestoreDocument(
      'caregiverPushTokens',
      'slot-1',
      { slot: 1, token: 'fcm_firestore_token_1234567890' },
      env,
      mockFetch as unknown as typeof fetch,
    );
    expect(writeRes.ok).toBe(true);

    const readRes = await readFirestoreDocument<{ slot: number; token: string }>(
      'caregiverPushTokens',
      'slot-1',
      env,
      mockFetch as unknown as typeof fetch,
    );
    expect(readRes.ok).toBe(true);
    if (readRes.ok) {
      expect(readRes.data?.token).toBe('fcm_firestore_token_1234567890');
    }

    const delRes = await deleteFirestoreDocument(
      'caregiverPushTokens',
      'slot-1',
      env,
      mockFetch as unknown as typeof fetch,
    );
    expect(delRes.ok).toBe(true);
  });

  it('fails explicitly in production when Firestore FCM persistence fails', async () => {
    const env = { ...makeServiceAccountEnv(), VERCEL: '1' };
    const failingFetch = vi.fn(async (input: string | URL | Request) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('oauth2.googleapis.com')) {
        return new Response(JSON.stringify({ access_token: 'mock-access-token' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response('Firestore Unavailable', { status: 503 });
    });

    const saved = await saveStoredFcmToken(
      { slot: 2, token: 'fcm_token_prod_test_1234567890' },
      env,
      failingFetch as unknown as typeof fetch,
    );
    expect(saved.ok).toBe(false);

    const cleared = await clearStoredFcmToken(
      2,
      env,
      failingFetch as unknown as typeof fetch,
    );
    expect(cleared.ok).toBe(false);
  });

  it('resolves stored FCM tokens from Firestore when memory is cold', async () => {
    const env = { ...makeServiceAccountEnv(), VERCEL: '1' };
    const mockFetch = vi.fn(async (input: string | URL | Request) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('oauth2.googleapis.com')) {
        return new Response(JSON.stringify({ access_token: 'mock-access-token' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(
        JSON.stringify({
          fields: {
            slot: { integerValue: '3' },
            token: { stringValue: 'fcm_cold_start_token_1234567890' },
          },
        }),
        { status: 200 },
      );
    });

    const token = await resolveStoredFcmToken(
      3,
      env,
      mockFetch as unknown as typeof fetch,
    );
    expect(token).toBe('fcm_cold_start_token_1234567890');
  });

  it('uses atomic Upstash Redis Lua rate limiting when configured', async () => {
    let count = 0;
    const mockFetch = vi.fn(async () => {
      count += 1;
      return new Response(JSON.stringify({ result: [count, 59000] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    const env = {
      VERCEL: '1',
      UPSTASH_REDIS_REST_URL: 'https://test.upstash.io',
      UPSTASH_REDIS_REST_TOKEN: 'test-token',
    };

    const r1 = await checkDistributedRateLimit({
      key: 'ip-1',
      maxRequests: 2,
      windowMs: 60_000,
      env,
      failClosedOnProductionError: true,
      fetchImpl: mockFetch as unknown as typeof fetch,
    });
    const r2 = await checkDistributedRateLimit({
      key: 'ip-1',
      maxRequests: 2,
      windowMs: 60_000,
      env,
      failClosedOnProductionError: true,
      fetchImpl: mockFetch as unknown as typeof fetch,
    });
    const r3 = await checkDistributedRateLimit({
      key: 'ip-1',
      maxRequests: 2,
      windowMs: 60_000,
      env,
      failClosedOnProductionError: true,
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    expect(r1.allowed).toBe(true);
    expect(r1.source).toBe('upstash');
    expect(r2.allowed).toBe(true);
    expect(r3.allowed).toBe(false);
    expect(r3.retryAfterSeconds).toBeGreaterThan(0);
  });

  it('fails closed in production when Upstash Redis is unavailable', async () => {
    const failingFetch = vi.fn(async () => {
      throw new Error('Redis connection refused');
    });

    const res = await checkDistributedRateLimit({
      key: 'ip-2',
      maxRequests: 10,
      windowMs: 60_000,
      env: {
        VERCEL: '1',
        UPSTASH_REDIS_REST_URL: 'https://test.upstash.io',
        UPSTASH_REDIS_REST_TOKEN: 'test-token',
      },
      failClosedOnProductionError: true,
      fetchImpl: failingFetch as unknown as typeof fetch,
    });

    expect(res.allowed).toBe(false);
    expect(res.unavailable).toBe(true);
  });

  it('falls back to in-memory rate limiting in local development', async () => {
    const res = await checkDistributedRateLimit({
      key: 'local-ip',
      maxRequests: 2,
      windowMs: 60_000,
      env: {},
      failClosedOnProductionError: true,
    });
    expect(res.allowed).toBe(true);
    expect(res.source).toBe('memory');
  });

  it('prevents duplicate emergencies across simulated cold starts and concurrent requests without re-sending notifications', async () => {
    const env = {
      ...makeServiceAccountEnv(),
      VERCEL: '1',
      SPEAKEASE_PRODUCTION_MODE: 'true',
      TELEGRAM_BOT_TOKEN: '123:test-token',
    };

    const firestoreDocs = new Map<string, { fields: Record<string, unknown>; updateTime: string }>();
    let notificationCount = 0;

    const mockFetch = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('oauth2.googleapis.com')) {
        return new Response(JSON.stringify({ access_token: 'mock-access-token' }), {
          status: 200,
        });
      }
      if (url.includes('api.telegram.org')) {
        notificationCount += 1;
        return new Response(JSON.stringify({ ok: true, result: { message_id: notificationCount } }), {
          status: 200,
        });
      }
      if (url.includes('firestore.googleapis.com')) {
        const parsedUrl = new URL(url);
        const docKey = parsedUrl.pathname.split('/documents/')[1] ?? '';
        const method = (init?.method ?? 'GET').toUpperCase();

        if (method === 'PATCH') {
          const body = JSON.parse(String(init?.body ?? '{}')) as { fields: Record<string, unknown> };
          if (parsedUrl.searchParams.get('currentDocument.exists') === 'false') {
            if (firestoreDocs.has(docKey)) {
              return new Response('ALREADY_EXISTS', { status: 409 });
            }
            const updateTime = new Date().toISOString();
            firestoreDocs.set(docKey, { fields: body.fields, updateTime });
            return new Response(JSON.stringify({ updateTime }), { status: 200 });
          }
          const updateTime = new Date().toISOString();
          firestoreDocs.set(docKey, { fields: body.fields, updateTime });
          return new Response(JSON.stringify({ updateTime }), { status: 200 });
        }

        if (method === 'GET') {
          const found = firestoreDocs.get(docKey);
          if (!found) return new Response('Not Found', { status: 404 });
          return new Response(JSON.stringify(found), { status: 200 });
        }
      }
      return new Response('{}', { status: 404 });
    });

    const baseParams = {
      emergencyType: 'Medical Emergency',
      emergencyPhrase: 'Need urgent help.',
      userContact: { name: 'Ravi', phone: '+919000000001' },
      location: { status: 'detected', latitude: 17.385, longitude: 78.486 },
      caregivers: [
        {
          slot: 1,
          name: 'CG1',
          phone: '+919876543210',
          telegramChatId: '123456789',
          notificationConsent: true,
        },
      ],
      env,
      fetchImpl: mockFetch as unknown as typeof fetch,
    };

    // Concurrent requests: only 1 creates the record, the other gets duplicate=true
    const [r1, r2] = await Promise.all([
      createAndStartEmergencyEscalation(baseParams),
      createAndStartEmergencyEscalation(baseParams),
    ]);
    expect(Number(r1.duplicate) + Number(r2.duplicate)).toBe(1);
    const winnerId = (r1.duplicate ? r2 : r1).record!.emergencyId;

    // Simulate cold start on a completely new Vercel instance
    resetEscalationMemoryForTests();

    const afterColdStart = await createAndStartEmergencyEscalation(baseParams);
    expect(afterColdStart.duplicate).toBe(true);
    expect(afterColdStart.record?.emergencyId).toBe(winnerId);

    // Telegram notification was only dispatched ONCE for the winning request
    expect(notificationCount).toBe(1);
  });

  it('fails explicitly on Firestore timeout in production instead of falling back to memory', async () => {
    const env = {
      ...makeServiceAccountEnv(),
      VERCEL: '1',
      SPEAKEASE_PRODUCTION_MODE: 'true',
    };

    const timeoutFetch = vi.fn(async (input: string | URL | Request) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('oauth2.googleapis.com')) {
        return new Response(JSON.stringify({ access_token: 'mock-access-token' }), {
          status: 200,
        });
      }
      const err = new Error('The operation timed out');
      err.name = 'TimeoutError';
      throw err;
    });

    const res = await createAndStartEmergencyEscalation({
      emergencyType: 'Help',
      emergencyPhrase: 'Need help',
      userContact: { name: 'Ravi', phone: '+919000000002' },
      location: { status: 'unavailable' },
      caregivers: [],
      env,
      fetchImpl: timeoutFetch as unknown as typeof fetch,
    });

    expect(res.unavailable).toBe(true);
    expect(res.duplicate).toBe(false);
    expect(res.record).toBeUndefined();
  });
});
