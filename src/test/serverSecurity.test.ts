// @vitest-environment node
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { afterAll, describe, expect, it, vi } from 'vitest';
import {
  createAdminSessionToken,
  verifyAdminPassword,
  verifyAdminSessionToken,
} from '../../server/adminAuth.js';
import {
  createAndStartEmergencyEscalation,
  processExotelWebhookEvent,
} from '../../server/escalationEngine.js';
import {
  signWebhookParams,
  verifyWebhookSignature,
} from '../../server/exotelService.js';
import { sendMsg91EmergencySms } from '../../server/msg91Service.js';
import {
  isEncryptedStoreAvailable,
  maskSecretValue,
  upsertSecrets,
} from '../../server/secretStore.js';

const DATA_DIR = path.resolve(process.cwd(), 'data');

describe('Server security, secret store, and auth', () => {
  afterAll(() => {
    try {
      if (fs.existsSync(DATA_DIR)) {
        fs.rmSync(DATA_DIR, { recursive: true, force: true });
      }
    } catch {
      // Ignore cleanup errors
    }
  });

  it('refuses insecure plaintext storage when SPEAKEASE_MASTER_KEY is missing', () => {
    const avail = isEncryptedStoreAvailable({});
    expect(avail.available).toBe(false);
    const res = upsertSecrets({}, { MSG91_AUTH_KEY: 'should-not-save' });
    expect(res.ok).toBe(false);
    expect(res.error).toContain('SPEAKEASE_MASTER_KEY');
  });

  it('masks sensitive secret values safely', () => {
    expect(maskSecretValue('super-secret-token-9876', true)).toBe('••••••••9876');
    expect(maskSecretValue('abcd', true)).toBe('••••');
    expect(maskSecretValue('short-id', false)).toBe('short-id');
  });

  it('verifies admin password and HMAC session tokens', () => {
    const env = {
      SPEAKEASE_ADMIN_PASSWORD: 'StrongTestPassword123!',
      SPEAKEASE_MASTER_KEY: crypto.randomBytes(32).toString('hex'),
    };
    expect(verifyAdminPassword('wrong', env)).toBe(false);
    expect(verifyAdminPassword('StrongTestPassword123!', env)).toBe(true);

    const session = createAdminSessionToken('admin', env);
    expect(session).not.toBeNull();
    expect(verifyAdminSessionToken(session!.token, env).valid).toBe(true);
    expect(verifyAdminSessionToken(`${session!.token}tampered`, env).valid).toBe(false);
  });

  it('verifies Exotel HMAC webhook signatures strictly', () => {
    const sig = signWebhookParams('SE-TEST-001', 1, 'webhook-secret-xyz');
    expect(verifyWebhookSignature('SE-TEST-001', 1, sig, 'webhook-secret-xyz')).toBe(true);
    expect(verifyWebhookSignature('SE-TEST-001', 2, sig, 'webhook-secret-xyz')).toBe(false);
    expect(verifyWebhookSignature('SE-TEST-001', 1, 'bad-sig', 'webhook-secret-xyz')).toBe(false);
  });
});

describe('MSG91 DLT SMS service', () => {
  it('reports not-configured honestly when DLT credentials are missing', async () => {
    const res = await sendMsg91EmergencySms({
      emergencyId: 'SE-20261222-TEST',
      emergencyType: 'Emergency! Help me now',
      locationText: '17.385044, 78.486671',
      mapsUrl: 'https://www.google.com/maps?q=17.385044,78.486671',
      caregivers: [{ slot: 1, name: 'CG1', phone: '+916305511687' }],
      env: {},
    });
    expect(res.configured).toBe(false);
    expect(res.results[0].status).toBe('not-configured');
  });

  it('sends DLT Flow SMS with emergency ID and Google Maps link when configured', async () => {
    const capturedBodies: string[] = [];
    const mockFetch = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      capturedBodies.push(String(init?.body ?? ''));
      return new Response(
        JSON.stringify({ type: 'success', message: 'msg91-req-123' }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    });

    const res = await sendMsg91EmergencySms({
      emergencyId: 'SE-20261222-DLT1',
      emergencyType: 'Hard to Breathe',
      userName: 'Asha',
      locationText: '17.385044, 78.486671',
      mapsUrl: 'https://www.google.com/maps?q=17.385044,78.486671',
      caregivers: [{ slot: 1, name: 'CG1', phone: '+916305511687' }],
      env: {
        MSG91_AUTH_KEY: 'test-auth-key',
        MSG91_SENDER_ID: 'SPKEAS',
        MSG91_TEMPLATE_ID: 'tmpl-123',
      },
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    expect(res.configured).toBe(true);
    expect(res.results[0].status).toBe('sent');
    expect(res.results[0].providerMessageId).toBe('msg91-req-123');
    expect(capturedBodies[0]).toContain('SE-20261222-DLT1');
    expect(capturedBodies[0]).toContain('https://www.google.com/maps?q=17.385044,78.486671');
  });
});

describe('Exotel sequential escalation state machine', () => {
  it('does NOT accept on answered call without DTMF 1, escalates on no-answer, and stops only on DTMF 1', async () => {
    const webhookSecret = 'test-wh-secret-999';
    const env: Record<string, string | undefined> = {
      SPEAKEASE_PRODUCTION_MODE: 'true',
      EXOTEL_ACCOUNT_SID: 'exotel-sid',
      EXOTEL_API_KEY: 'exotel-key',
      EXOTEL_API_TOKEN: 'exotel-token',
      EXOTEL_CALLER_ID: '08012345678',
      EXOTEL_APP_URL: 'http://my.exotel.com/sid/exoml/start_voice/123',
      EXOTEL_WEBHOOK_SECRET: webhookSecret,
      MSG91_AUTH_KEY: 'msg91-key',
      MSG91_SENDER_ID: 'SPKEAS',
      MSG91_TEMPLATE_ID: 'tmpl-999',
    };

    let callCount = 0;
    const mockFetch = vi.fn(async (url: string | URL | Request) => {
      const u = String(url);
      if (u.includes('msg91.com')) {
        return new Response(
          JSON.stringify({ type: 'success', message: 'sms-ok-1' }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      callCount += 1;
      return new Response(
        JSON.stringify({ Call: { Sid: `EX_CALL_${callCount}`, Status: 'in-progress' } }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    });

    const created = await createAndStartEmergencyEscalation({
      emergencyType: 'Medical Emergency',
      emergencyPhrase: 'Need urgent help.',
      userContact: { name: 'Ravi', phone: '+919000000001' },
      location: { status: 'detected', latitude: 17.385, longitude: 78.486 },
      caregivers: [
        { slot: 1, name: 'CG1', phone: '+916305511687' },
        { slot: 2, name: 'CG2', phone: '+916304392273' },
        { slot: 3, name: 'CG3', phone: '+919603456545' },
        { slot: 4, name: 'CG4', phone: '+916305580609' },
      ],
      env,
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    expect(created.duplicate).toBe(false);
    expect(created.record.currentSlot).toBe(1);
    const id = created.record.emergencyId;

    // Duplicate prevention returns same emergencyId within 30s window
    const dup = await createAndStartEmergencyEscalation({
      emergencyType: 'Medical Emergency',
      emergencyPhrase: 'Need urgent help.',
      userContact: { name: 'Ravi', phone: '+919000000001' },
      location: { status: 'detected', latitude: 17.385, longitude: 78.486 },
      caregivers: [{ slot: 1, name: 'CG1', phone: '+916305511687' }],
      env,
      fetchImpl: mockFetch as unknown as typeof fetch,
    });
    expect(dup.duplicate).toBe(true);
    expect(dup.record.emergencyId).toBe(id);

    // Invalid webhook signature MUST be rejected
    const badWh = await processExotelWebhookEvent({
      emergencyId: id,
      slot: 1,
      signature: 'invalid',
      digits: '1',
      env,
      fetchImpl: mockFetch as unknown as typeof fetch,
    });
    expect(badWh.statusCode).toBe(403);

    // Answered call WITHOUT pressing 1 MUST NOT mark accepted
    const sig1 = signWebhookParams(id, 1, webhookSecret);
    const answeredNoDtmf = await processExotelWebhookEvent({
      emergencyId: id,
      slot: 1,
      signature: sig1,
      callStatus: 'in-progress',
      env,
      fetchImpl: mockFetch as unknown as typeof fetch,
    });
    expect(answeredNoDtmf.body.status).toBe('answered-awaiting-dtmf');

    // No-answer on slot 1 escalates to Caregiver 2
    const noAns1 = await processExotelWebhookEvent({
      emergencyId: id,
      slot: 1,
      signature: sig1,
      callStatus: 'no-answer',
      env,
      fetchImpl: mockFetch as unknown as typeof fetch,
    });
    expect(noAns1.body.currentSlot).toBe(2);

    // DTMF "1" from Caregiver 2 accepts and stops escalation
    const sig2 = signWebhookParams(id, 2, webhookSecret);
    const accepted = await processExotelWebhookEvent({
      emergencyId: id,
      slot: 2,
      signature: sig2,
      digits: '1',
      env,
      fetchImpl: mockFetch as unknown as typeof fetch,
    });
    expect(accepted.body.status).toBe('accepted');
    expect((accepted.body.acceptedBy as { slot: number }).slot).toBe(2);
  });
});
