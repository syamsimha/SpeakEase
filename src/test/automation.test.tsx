import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { resetDBConnectionForTests } from '../services/storage';

describe('SpeakEase API & Integration Manager and Setup Wizard', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(async () => {
    await resetDBConnectionForTests();
    await new Promise<void>((resolve) => {
      const req = indexedDB.deleteDatabase('speakease-db');
      req.onsuccess = () => resolve();
      req.onerror = () => resolve();
      req.onblocked = () => resolve();
    });
    window.history.pushState({}, '', '/admin/integrations');

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = (init?.method ?? 'GET').toUpperCase();

      if (url.includes('/api/health')) {
        return new Response(
          JSON.stringify({
            ok: true,
            service: 'speakease-backend',
            adminAuth: { configured: true, modes: ['admin-password'] },
            encryptedStore: { available: false, reason: 'SPEAKEASE_MASTER_KEY is not configured.' },
            firebaseConfigured: false,
            exotelConfigured: false,
            msg91Configured: false,
            productionModeEnabled: false,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }

      if (url.includes('/api/public-config')) {
        return new Response(
          JSON.stringify({
            firebase: { configured: false, projectId: '', apiKey: '', authDomain: '', appId: '' },
            productionModeEnabled: false,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }

      if (url.includes('/api/admin-config')) {
        if (method === 'GET') {
          return new Response(
            JSON.stringify({
              ok: true,
              authenticated: false,
              authConfigured: true,
              authModes: ['admin-password'],
              encryptedStore: {
                available: false,
                reason: 'SPEAKEASE_MASTER_KEY is not configured on the server.',
              },
              productionModeEnabled: false,
              error: 'Administrator authentication required.',
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        }
      }

      if (url.includes('/api/emergency-escalate')) {
        return new Response(
          JSON.stringify({
            ok: true,
            duplicate: false,
            productionModeActive: false,
            record: {
              emergencyId: 'SE-20261222-TEST01',
              testMode: true,
              emergencyType: 'Setup Wizard Test',
              emergencyPhrase: 'Test mode verification.',
              userContact: { name: '', phone: '' },
              location: { status: 'unavailable' },
              escalationStatus: 'test-mode',
              currentSlot: 1,
              currentCycle: 1,
              maxCycles: 2,
              attemptCount: 1,
              callTimeoutSeconds: 20,
              callAttempts: [
                {
                  attemptNumber: 1,
                  cycle: 1,
                  slot: 1,
                  name: 'Caregiver 1',
                  phone: '',
                  startedAt: new Date().toISOString(),
                  updatedAt: new Date().toISOString(),
                  outcome: 'test-mode',
                  error: 'TEST MODE dry-run — no real outbound call placed.',
                },
              ],
              acceptedBy: null,
              smsProvider: 'msg91',
              smsResults: [],
              bridgeState: {
                status: 'idle',
                message: 'Waiting for acceptance.',
                updatedAt: new Date().toISOString(),
              },
              firestoreSynced: false,
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }

      return originalFetch(input, init);
    }) as typeof fetch;
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('requires admin login, explains missing master key, and runs 10-step setup wizard honestly', async () => {
    const user = userEvent.setup();
    render(<App />);

    expect(
      await screen.findByRole('heading', { name: 'SpeakEase API & Integration Manager' }),
    ).toBeInTheDocument();

    expect(
      await screen.findByText('Administrator Authentication Required'),
    ).toBeInTheDocument();

    expect(
      screen.getByText(/SPEAKEASE_MASTER_KEY is not configured/i),
    ).toBeInTheDocument();

    // Run 10-step setup wizard
    await user.click(screen.getByRole('button', { name: 'Validate Configuration' }));

    await waitFor(() => {
      expect(
        screen.getByText(/Production Readiness: NOT READY/i),
      ).toBeInTheDocument();
    });
    expect(
      screen.getAllByText(/SE-20261222-TEST01/i).length,
    ).toBeGreaterThanOrEqual(1);
  });
});
