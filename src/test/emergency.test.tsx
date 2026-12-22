import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  formatEmergencySmsBody,
  handleEmergencyAlertPost,
  handleEmergencyStatus,
} from '../../server/emergencyApiHandler';
import App from '../App';
import {
  buildGoogleMapsUrl,
  buildManualMapsUrl,
  buildSmsShareUrl,
  buildTelUrl,
  deriveMultiChannelWorkflowStatus,
  deriveOverallChannelError,
  isValidPhoneNumber,
  normalizePhoneNumber,
} from '../services/emergency';
import {
  createDefaultEmergencyNetwork,
  loadInitialData,
  resetDBConnectionForTests,
  saveEmergencyNetwork,
} from '../services/storage';

describe('Emergency utility helpers', () => {
  it('validates and normalizes phone numbers', () => {
    expect(isValidPhoneNumber('+919876543210')).toBe(true);
    expect(isValidPhoneNumber('+1 (555) 234-5678')).toBe(true);
    expect(isValidPhoneNumber('abc123')).toBe(false);
    expect(isValidPhoneNumber('123')).toBe(false);
    expect(normalizePhoneNumber('+91 98765-43210')).toBe('+919876543210');
  });

  it('generates Google Maps, tel:, and sms: links accurately', () => {
    expect(
      buildGoogleMapsUrl({ latitude: 17.385044, longitude: 78.486671 }),
    ).toBe(
      'https://www.openstreetmap.org/?mlat=17.385044&mlon=78.486671#map=16/17.385044/78.486671',
    );
    expect(buildManualMapsUrl('Madhapur, Hyderabad')).toBe(
      'https://www.openstreetmap.org/search?query=Madhapur%2C%20Hyderabad',
    );
    expect(buildTelUrl('+91 98765-43210')).toBe('tel:+919876543210');
    expect(buildSmsShareUrl('+919876543210', 'Help now')).toContain(
      'sms:+919876543210?body=Help%20now',
    );
  });
});

describe('Emergency backend SMS API handler', () => {
  it('reports not configured honestly when Twilio env vars are missing', async () => {
    const status = handleEmergencyStatus({});
    expect(status.statusCode).toBe(200);
    expect(status.body.configured).toBe(false);

    const res = await handleEmergencyAlertPost(
      {
        emergencyType: 'Emergency! Help me now',
        caregivers: [{ slot: 1, name: 'Test One', phone: '+919876543210' }],
      },
      {},
    );

    expect(res.statusCode).toBe(503);
    expect(res.body.ok).toBe(false);
    expect(res.body.configured).toBe(false);
    const results = res.body.results as Array<{ status: string }>;
    expect(results[0].status).toBe('not-configured');
  });

  it('sends SMS via Twilio API to all four caregivers and reports honest per-slot results', async () => {
    const calls: Array<{ url: string; body: string }> = [];
    const mockFetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const bodyStr = String(init?.body ?? '');
      calls.push({ url: String(input), body: bodyStr });
      if (calls.length === 4) {
        return new Response(JSON.stringify({ message: 'Invalid To number' }), {
          status: 400,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify({ sid: `SM_TEST_${calls.length}` }), {
        status: 201,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    const smsBody = formatEmergencySmsBody({
      emergencyType: 'Hard to Breathe',
      emergencyPhrase: 'I am having trouble breathing.',
      location: {
        status: 'detected',
        latitude: 17.448293,
        longitude: 78.391485,
        accuracy: 12,
      },
      userContact: { name: 'Asha', phone: '+919000000000' },
    });
    expect(smsBody).toContain('Hard to Breathe');
    expect(smsBody).toContain('17.448293, 78.391485');
    expect(smsBody).toContain('https://www.google.com/maps?q=17.448293,78.391485');
    expect(smsBody).toContain('Asha - +919000000000');

    const res = await handleEmergencyAlertPost(
      {
        emergencyType: 'Hard to Breathe',
        emergencyPhrase: 'I am having trouble breathing.',
        location: {
          status: 'detected',
          latitude: 17.448293,
          longitude: 78.391485,
          accuracy: 12,
        },
        userContact: { name: 'Asha', phone: '+919000000000' },
        caregivers: [
          { slot: 1, name: 'CG One', phone: '+919111111111' },
          { slot: 2, name: 'CG Two', phone: '+919222222222' },
          { slot: 3, name: 'CG Three', phone: '+919333333333' },
          { slot: 4, name: 'CG Four', phone: '+919444444444' },
        ],
      },
      {
        TWILIO_ACCOUNT_SID: 'ACtest123',
        TWILIO_AUTH_TOKEN: 'token123',
        TWILIO_FROM_NUMBER: '+15550001111',
      },
      mockFetch as unknown as typeof fetch,
    );

    expect(mockFetch).toHaveBeenCalledTimes(4);
    expect(res.statusCode).toBe(200);
    expect(res.body.sentCount).toBe(3);
    const results = res.body.results as Array<{
      slot: number;
      status: string;
      providerMessageId?: string;
    }>;
    expect(results[0].status).toBe('sent');
    expect(results[0].providerMessageId).toBe('SM_TEST_1');
    expect(results[1].status).toBe('sent');
    expect(results[2].status).toBe('sent');
    expect(results[3].status).toBe('failed');
  });
});

describe('4-Member Emergency Caregiver Network UI workflows', () => {
  const originalFetch = globalThis.fetch;
  const originalGeolocation = navigator.geolocation;

  beforeEach(async () => {
    await resetDBConnectionForTests();
    await new Promise<void>((resolve) => {
      const req = indexedDB.deleteDatabase('speakease-db');
      req.onsuccess = () => resolve();
      req.onerror = () => resolve();
      req.onblocked = () => resolve();
    });
    window.history.pushState({}, '', '/');

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes('/api/emergency-alert')) {
        if ((init?.method ?? 'GET').toUpperCase() === 'GET') {
          return new Response(
            JSON.stringify({
              configured: false,
              provider: null,
              message: 'SMS backend not configured.',
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        }
        const body = JSON.parse(String(init?.body ?? '{}'));
        const caregivers = (body.caregivers ?? []) as Array<{
          slot: number;
          name: string;
          phone: string;
        }>;
        return new Response(
          JSON.stringify({
            ok: false,
            configured: false,
            error: 'SMS backend is not configured yet.',
            results: caregivers.map((c) => ({
              slot: c.slot,
              name: c.name || `Caregiver ${c.slot}`,
              phone: c.phone,
              status: c.phone ? 'not-configured' : 'skipped',
              error: c.phone ? 'Missing Twilio env vars.' : 'Not registered.',
              attemptedAt: Date.now(),
            })),
          }),
          { status: 503, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return originalFetch(input, init);
    }) as typeof fetch;
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: originalGeolocation,
    });
  });

  it('registers, validates, persists, and updates all 4 caregivers', async () => {
    const user = userEvent.setup();
    const { unmount } = render(<App />);

    expect(await screen.findByText('Welcome to SpeakEase')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Continue/i }));

    await user.click(screen.getAllByRole('link', { name: /Caregiver/i })[0]);
    expect(
      await screen.findByRole('heading', {
        name: '4-Member Emergency Caregiver Network',
      }),
    ).toBeInTheDocument();

    // Validation check on Caregiver 1
    await user.type(screen.getByLabelText('Caregiver 1 — Name'), 'Ananya');
    await user.type(screen.getByLabelText('Caregiver 1 — Mobile Number'), 'invalid');
    await user.click(screen.getByRole('button', { name: 'Save Contact (Caregiver 1)' }));
    expect(
      await screen.findByText(/Please enter a valid mobile number/i),
    ).toBeInTheDocument();

    // Register all 4 caregivers (test values only)
    const testContacts = [
      { slot: 1, name: 'Ananya', phone: '+919111100001' },
      { slot: 2, name: 'Rohan', phone: '+919222200002' },
      { slot: 3, name: 'Meera', phone: '+919333300003' },
      { slot: 4, name: 'Vikram', phone: '+919444400004' },
    ];

    const cg1Phone = screen.getByLabelText('Caregiver 1 — Mobile Number');
    await user.clear(cg1Phone);
    await user.type(cg1Phone, testContacts[0].phone);
    await user.click(screen.getByRole('button', { name: 'Save Contact (Caregiver 1)' }));

    for (const c of testContacts.slice(1)) {
      await user.type(screen.getByLabelText(`Caregiver ${c.slot} — Name`), c.name);
      await user.type(
        screen.getByLabelText(`Caregiver ${c.slot} — Mobile Number`),
        c.phone,
      );
      await user.click(
        screen.getByRole('button', { name: `Save Contact (Caregiver ${c.slot})` }),
      );
    }

    // Update Caregiver 2
    await user.click(screen.getByRole('button', { name: 'Edit Contact: Caregiver 2' }));
    const cg2Phone = screen.getByLabelText('Caregiver 2 — Mobile Number');
    await user.clear(cg2Phone);
    await user.type(cg2Phone, '+919999900002');
    await user.click(screen.getByRole('button', { name: 'Save Contact (Caregiver 2)' }));

    // Reload and verify persistence of all 4 slots
    unmount();
    await resetDBConnectionForTests();
    window.history.pushState({}, '', '/emergency');
    render(<App />);

    expect(
      await screen.findByRole('heading', { name: 'Emergency Caregiver Dashboard' }),
    ).toBeInTheDocument();
    expect(await screen.findByText('Ananya')).toBeInTheDocument();
    expect(screen.getByText('Rohan')).toBeInTheDocument();
    expect(screen.getByText('+919999900002')).toBeInTheDocument();
    expect(screen.getByText('Meera')).toBeInTheDocument();
    expect(screen.getByText('Vikram')).toBeInTheDocument();

    // Verify all 4 Call Caregiver tel: links
    expect(
      screen.getByRole('link', { name: /Call Caregiver 1: Ananya/i }),
    ).toHaveAttribute('href', 'tel:+919111100001');
    expect(
      screen.getByRole('link', { name: /Call Caregiver 2: Rohan/i }),
    ).toHaveAttribute('href', 'tel:+919999900002');
    expect(
      screen.getByRole('link', { name: /Call Caregiver 3: Meera/i }),
    ).toHaveAttribute('href', 'tel:+919333300003');
    expect(
      screen.getByRole('link', { name: /Call Caregiver 4: Vikram/i }),
    ).toHaveAttribute('href', 'tel:+919444400004');
  });

  it('triggers GPS detection, Google Maps link, honest SMS status, and Call All sequential helper', async () => {
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: {
        getCurrentPosition: vi.fn((success: PositionCallback) => {
          success({
            coords: {
              latitude: 17.385044,
              longitude: 78.486671,
              accuracy: 15,
              altitude: null,
              altitudeAccuracy: null,
              heading: null,
              speed: null,
              toJSON: () => ({}),
            },
            timestamp: Date.now(),
            toJSON: () => ({}),
          } as GeolocationPosition);
        }),
      },
    });

    const user = userEvent.setup();
    render(<App />);

    expect(await screen.findByText('Welcome to SpeakEase')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Continue/i }));

    // Add 2 caregivers quickly
    await user.click(screen.getByRole('link', { name: 'Emergency Dashboard' }));
    const manageButtons = await screen.findAllByRole('button', {
      name: 'Manage Caregiver Contacts',
    });
    await user.click(manageButtons[0]);
    await user.type(screen.getByLabelText('Caregiver 1 — Name'), 'Primary');
    await user.type(
      screen.getByLabelText('Caregiver 1 — Mobile Number'),
      '+919111100001',
    );
    await user.click(screen.getByRole('button', { name: 'Save Contact (Caregiver 1)' }));
    await user.type(screen.getByLabelText('Caregiver 2 — Name'), 'Secondary');
    await user.type(
      screen.getByLabelText('Caregiver 2 — Mobile Number'),
      '+919222200002',
    );
    await user.click(screen.getByRole('button', { name: 'Save Contact (Caregiver 2)' }));

    // Trigger all 4 emergency option buttons are visible
    for (const label of [
      'Emergency! Help me now',
      'Need Medical Attention',
      'Hard to Breathe',
      'Call Caregiver / Family',
    ]) {
      expect(
        screen.getByRole('button', { name: new RegExp(label, 'i') }),
      ).toBeInTheDocument();
    }

    // Trigger Need Medical Attention
    await user.click(
      screen.getByRole('button', { name: /Need Medical Attention/i }),
    );

    // GPS detected and Google Maps link generated
    expect(
      (await screen.findAllByText(/17\.385044, 78\.486671/)).length,
    ).toBeGreaterThanOrEqual(1);
    expect(
      screen.getByRole('link', { name: /Open in OpenStreetMap/i }),
    ).toHaveAttribute(
      'href',
      'https://www.openstreetmap.org/?mlat=17.385044&mlon=78.486671#map=16/17.385044/78.486671',
    );

    // Honest status — must NOT falsely claim SMS Sent
    await waitFor(() => {
      expect(screen.getByText(/0 \/ 2 SMS Sent/i)).toBeInTheDocument();
    });
    expect(screen.getAllByText('Not configured').length).toBeGreaterThanOrEqual(2);

    // Test Call All Caregivers sequential helper
    await user.click(screen.getByRole('button', { name: /Call All Caregivers/i }));
    const queueRegion = screen.getByRole('region', {
      name: 'Sequential Calling Helper',
    });
    expect(within(queueRegion).getByText(/Calling step 1 \/ 2/i)).toBeInTheDocument();
    expect(within(queueRegion).getByText(/Caregiver 1: Primary/i)).toBeInTheDocument();

    await user.click(within(queueRegion).getByRole('button', { name: 'Next Caregiver' }));
    expect(within(queueRegion).getByText(/Calling step 2 \/ 2/i)).toBeInTheDocument();
    expect(within(queueRegion).getByText(/Caregiver 2: Secondary/i)).toBeInTheDocument();
  });

  it('falls back to manual location entry when GPS permission is denied', async () => {
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: {
        getCurrentPosition: vi.fn(
          (_success: PositionCallback, error: PositionErrorCallback) => {
            error({
              code: 1,
              message: 'User denied Geolocation',
              PERMISSION_DENIED: 1,
              POSITION_UNAVAILABLE: 2,
              TIMEOUT: 3,
            } as GeolocationPositionError);
          },
        ),
      },
    });

    const user = userEvent.setup();
    render(<App />);

    expect(await screen.findByText('Welcome to SpeakEase')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Continue/i }));
    await user.click(screen.getByRole('link', { name: 'Emergency Dashboard' }));

    await user.click(await screen.findByRole('button', { name: /Hard to Breathe/i }));

    expect(
      (await screen.findAllByText(/GPS permission denied/i)).length,
    ).toBeGreaterThanOrEqual(1);

    const manualInput = screen.getByLabelText(
      /Manual location \/ address \/ landmark/i,
    );
    await user.type(manualInput, 'Apollo Hospital, Jubilee Hills');
    await user.click(screen.getByRole('button', { name: 'Save Manual Location' }));

    expect(
      await screen.findByRole('link', { name: /Open in OpenStreetMap/i }),
    ).toHaveAttribute(
      'href',
      'https://www.openstreetmap.org/search?query=Apollo%20Hospital%2C%20Jubilee%20Hills',
    );
  });

  it('separates channel errors from overall status for cases A, B, C, and D', () => {
    const caseAChannels = {
      telegram: [{ status: 'skipped' }],
      email: [{ status: 'skipped' }],
      fcm: [{ status: 'skipped' }],
      sms: [{ status: 'skipped' }],
    };
    const caseAStatus = deriveMultiChannelWorkflowStatus([], caseAChannels);
    expect(caseAStatus).toBe('attention-needed');
    expect(deriveOverallChannelError(caseAChannels, caseAStatus)).toBe(
      'No eligible caregiver destinations or notification consent granted.',
    );

    const caseBChannels = {
      telegram: [{ status: 'accepted' }],
      email: [{ status: 'accepted' }],
      fcm: [{ status: 'accepted' }],
      sms: [{ status: 'not-configured', error: 'Missing MSG91 configuration' }],
    };
    const caseBStatus = deriveMultiChannelWorkflowStatus([], caseBChannels);
    expect(caseBStatus).toBe('partial');
    expect(deriveOverallChannelError(caseBChannels, caseBStatus)).toBeUndefined();

    const caseCChannels = {
      telegram: [{ status: 'failed', error: 'Bot unreachable' }],
      email: [{ status: 'failed', error: 'Resend error' }],
      fcm: [{ status: 'failed', error: 'FCM error' }],
      sms: [{ status: 'not-configured', error: 'Missing MSG91 configuration' }],
    };
    const caseCStatus = deriveMultiChannelWorkflowStatus([], caseCChannels);
    expect(caseCStatus).toBe('attention-needed');
    expect(deriveOverallChannelError(caseCChannels, caseCStatus)).toContain(
      'All emergency notification channels failed',
    );

    const caseDStatus = deriveMultiChannelWorkflowStatus(
      [
        {
          slot: 1,
          name: 'Caregiver 1',
          phone: '+919000000099',
          status: 'not-configured',
          error: 'SMS backend is not configured yet.',
          attemptedAt: Date.now(),
        },
      ],
      caseBChannels,
    );
    expect(caseDStatus).toBe('partial');
  });

  it('persists caregiver email, telegramChatId, fcmToken, and notificationConsent across IndexedDB reloads', async () => {
    const net = createDefaultEmergencyNetwork();
    net.caregivers[0] = {
      slot: 1,
      name: 'Test Self',
      phone: '+919000000099',
      email: 'self@example.com',
      telegramChatId: '123456789',
      fcmToken: 'fcm-token-persisted-1234567890',
      notificationConsent: true,
    };
    const saved = await saveEmergencyNetwork(net);
    expect(saved).toBe(true);

    await resetDBConnectionForTests();
    const reloaded = await loadInitialData();
    const cg1 = reloaded.emergencyNetwork.caregivers[0];
    expect(cg1.name).toBe('Test Self');
    expect(cg1.phone).toBe('+919000000099');
    expect(cg1.email).toBe('self@example.com');
    expect(cg1.telegramChatId).toBe('123456789');
    expect(cg1.fcmToken).toBe('fcm-token-persisted-1234567890');
    expect(cg1.notificationConsent).toBe(true);
  });
});
