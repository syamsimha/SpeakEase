import {
  AlertTriangle,
  CheckCircle2,
  FlaskConical,
  Loader2,
  Play,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { useState } from 'react';
import { useApp } from '../context/useApp';
import { detectCurrentLocation } from '../services/emergency';
import {
  fetchBackendHealth,
  startEmergencyEscalationApi,
  toggleProductionModeApi,
  validateAllIntegrationsApi,
  type EscalationRecord,
  type ValidationAllReport,
} from '../services/integrationApi';

type StepState = 'pending' | 'running' | 'pass' | 'warn' | 'fail';

interface WizardStep {
  id: number;
  title: string;
  state: StepState;
  detail: string;
}

const INITIAL_STEPS: WizardStep[] = [
  { id: 1, title: 'Check backend', state: 'pending', detail: 'Not checked yet' },
  { id: 2, title: 'Check database', state: 'pending', detail: 'Not checked yet' },
  { id: 3, title: 'Check authentication', state: 'pending', detail: 'Not checked yet' },
  { id: 4, title: 'Validate API credentials', state: 'pending', detail: 'Not checked yet' },
  { id: 5, title: 'Check Telegram Bot configuration', state: 'pending', detail: 'Not checked yet' },
  { id: 6, title: 'Check Resend email configuration', state: 'pending', detail: 'Not checked yet' },
  { id: 7, title: 'Check caregiver records', state: 'pending', detail: 'Not checked yet' },
  { id: 8, title: 'Test GPS permissions', state: 'pending', detail: 'Not checked yet' },
  { id: 9, title: 'Run test-mode emergency', state: 'pending', detail: 'Not run yet' },
  { id: 10, title: 'Display production readiness report', state: 'pending', detail: 'Waiting for checks' },
];

export function SystemSetupWizard({
  authenticated,
  productionModeEnabled,
  onProductionChanged,
  onReportGenerated,
}: {
  authenticated: boolean;
  productionModeEnabled: boolean;
  onProductionChanged: (enabled: boolean) => void;
  onReportGenerated: (report: ValidationAllReport) => void;
}) {
  const { emergencyNetwork, storageAvailable, showToast } = useApp();
  const [steps, setSteps] = useState<WizardStep[]>(INITIAL_STEPS);
  const [running, setRunning] = useState(false);
  const [testEmergency, setTestEmergency] = useState<EscalationRecord | null>(null);
  const [readinessReport, setReadinessReport] = useState<{
    ready: boolean;
    blockers: string[];
    report?: ValidationAllReport;
  } | null>(null);
  const [enablingProd, setEnablingProd] = useState(false);

  const updateStep = (id: number, state: StepState, detail: string) => {
    setSteps((prev) =>
      prev.map((s) => (s.id === id ? { ...s, state, detail } : s)),
    );
  };

  const runFullWizard = async () => {
    setRunning(true);
    setReadinessReport(null);
    const blockers: string[] = [];

    // 1. Check backend
    updateStep(1, 'running', 'Contacting /api/health…');
    const health = await fetchBackendHealth();
    if (health.ok) {
      updateStep(1, 'pass', 'Backend API is reachable.');
    } else {
      updateStep(1, 'fail', health.error ?? 'Backend unreachable.');
      blockers.push('Backend API (/api/health) is not reachable.');
    }

    // 2. Check database
    updateStep(2, 'running', 'Checking IndexedDB & Firestore…');
    if (storageAvailable) {
      updateStep(
        2,
        health.firebaseConfigured ? 'pass' : 'warn',
        health.firebaseConfigured
          ? 'Local IndexedDB ready and Firebase project configured.'
          : 'Local IndexedDB ready. Cloud Firestore credentials not configured yet.',
      );
      if (!health.firebaseConfigured) {
        blockers.push('Firebase credentials missing for Cloud Firestore.');
      }
    } else {
      updateStep(2, 'fail', 'Local IndexedDB storage is unavailable.');
      blockers.push('Local IndexedDB storage unavailable.');
    }

    // 3. Check authentication
    updateStep(3, 'running', 'Checking administrator authentication…');
    if (health.adminAuth?.configured && authenticated) {
      updateStep(3, 'pass', 'Admin authentication verified.');
    } else if (health.adminAuth?.configured) {
      updateStep(3, 'warn', 'Admin auth configured, but please sign in above.');
      blockers.push('Sign in as administrator to run live credential checks.');
    } else {
      updateStep(3, 'fail', 'SPEAKEASE_ADMIN_PASSWORD or Firebase Admin not configured.');
      blockers.push('Configure SPEAKEASE_ADMIN_PASSWORD or Firebase Admin auth.');
    }

    // 4-6. Validate API credentials (Firebase, Telegram, Resend)
    let report: ValidationAllReport | undefined;
    if (authenticated && health.ok) {
      updateStep(4, 'running', 'Validating all saved API credentials…');
      updateStep(5, 'running', 'Checking Telegram Bot configuration…');
      updateStep(6, 'running', 'Checking Resend email configuration…');
      const valRes = await validateAllIntegrationsApi();
      if (valRes.ok && valRes.report) {
        report = valRes.report;
        onReportGenerated(report);
        const telegramRes = report.results.find((r) => r.integration === 'telegram');
        const resendRes = report.results.find((r) => r.integration === 'resend');

        updateStep(
          4,
          report.allCriticalPassed ? 'pass' : 'fail',
          report.allCriticalPassed
            ? 'All critical API credentials validated.'
            : `Missing or failed fields: ${report.missingCriticalFields.join(', ') || 'see report'}.`,
        );

        updateStep(
          5,
          telegramRes?.connected ? 'pass' : telegramRes?.configured ? 'fail' : 'warn',
          telegramRes?.message ?? 'Telegram check unavailable.',
        );
        if (!telegramRes?.connected) {
          blockers.push(`Telegram: ${telegramRes?.message ?? 'Not connected'}`);
        }

        updateStep(
          6,
          resendRes?.connected ? 'pass' : resendRes?.configured ? 'fail' : 'warn',
          resendRes?.message ?? 'Resend check unavailable.',
        );
        if (!resendRes?.connected) {
          blockers.push(`Resend: ${resendRes?.message ?? 'Not connected'}`);
        }
      } else {
        updateStep(4, 'fail', valRes.error ?? 'Validation request failed.');
        updateStep(5, 'fail', 'Skipped due to validation error.');
        updateStep(6, 'fail', 'Skipped due to validation error.');
        blockers.push(valRes.error ?? 'API credential validation failed.');
      }
    } else {
      updateStep(4, 'warn', 'Sign in as admin to validate server credentials.');
      updateStep(5, 'warn', 'Requires admin authentication.');
      updateStep(6, 'warn', 'Requires admin authentication.');
    }

    // 7. Check caregiver records
    updateStep(7, 'running', 'Checking registered caregiver slots…');
    const validCaregivers = emergencyNetwork.caregivers.filter(
      (c) => c.phone.trim().length > 0,
    );
    if (validCaregivers.length === 4) {
      updateStep(7, 'pass', 'All 4 caregivers registered.');
    } else if (validCaregivers.length > 0) {
      updateStep(
        7,
        'warn',
        `${validCaregivers.length} of 4 caregivers registered.`,
      );
      blockers.push(`Only ${validCaregivers.length} of 4 caregivers registered.`);
    } else {
      updateStep(7, 'fail', 'No caregivers registered yet.');
      blockers.push('Register all 4 caregivers before enabling production calling.');
    }

    // 8. Test GPS permissions (real browser geolocation, never dummy coords)
    updateStep(8, 'running', 'Requesting browser GPS permission…');
    const gpsLoc = await detectCurrentLocation(6000);
    if (
      gpsLoc.status === 'detected' &&
      typeof gpsLoc.latitude === 'number' &&
      typeof gpsLoc.longitude === 'number'
    ) {
      updateStep(
        8,
        'pass',
        `GPS ready: ${gpsLoc.latitude.toFixed(5)}, ${gpsLoc.longitude.toFixed(5)}.`,
      );
    } else {
      updateStep(
        8,
        'warn',
        gpsLoc.errorMessage ?? 'GPS permission denied or unavailable. Manual entry remains available.',
      );
    }

    // 9. Run safe test-mode emergency
    updateStep(9, 'running', 'Running TEST MODE dry-run emergency (no real call/SMS)…');
    try {
      const testRes = await startEmergencyEscalationApi({
        emergencyType: 'Setup Wizard Test',
        emergencyPhrase: 'Test mode verification — no real alert sent.',
        userContact: emergencyNetwork.userContact,
        location: gpsLoc,
        caregivers: emergencyNetwork.caregivers,
        testMode: true,
      });
      if (testRes.ok && testRes.record) {
        setTestEmergency(testRes.record);
        updateStep(
          9,
          'pass',
          `TEST MODE request ${testRes.record.emergencyId} created (no real calls/SMS sent).`,
        );
      } else {
        updateStep(9, 'fail', testRes.error ?? 'Test-mode emergency failed.');
        blockers.push('Test-mode emergency workflow failed.');
      }
    } catch {
      updateStep(9, 'fail', 'Could not reach /api/emergency-escalate.');
      blockers.push('Emergency escalation endpoint unreachable.');
    }

    // 10. Production readiness report
    const ready = blockers.length === 0 && Boolean(report?.allCriticalPassed);
    updateStep(
      10,
      ready ? 'pass' : 'warn',
      ready
        ? 'All critical requirements passed. Production mode can be enabled.'
        : `${blockers.length} blocker(s) remaining before production mode.`,
    );
    setReadinessReport({ ready, blockers, report });
    setRunning(false);
  };

  const handleRunTestEmergencyOnly = async () => {
    setRunning(true);
    const gpsLoc = await detectCurrentLocation(5000);
    const res = await startEmergencyEscalationApi({
      emergencyType: 'Manual Test Mode Emergency',
      emergencyPhrase: 'TEST MODE — no real call or SMS dispatched.',
      userContact: emergencyNetwork.userContact,
      location: gpsLoc,
      caregivers: emergencyNetwork.caregivers,
      testMode: true,
    });
    if (res.ok && res.record) {
      setTestEmergency(res.record);
      updateStep(
        9,
        'pass',
        `TEST MODE request ${res.record.emergencyId} created (no real calls/SMS sent).`,
      );
      showToast(`Test emergency ${res.record.emergencyId} created (TEST MODE).`, 'info');
    } else {
      showToast(res.error ?? 'Test emergency failed.', 'error');
    }
    setRunning(false);
  };

  const handleToggleProduction = async (enable: boolean) => {
    setEnablingProd(true);
    const res = await toggleProductionModeApi(enable);
    if (res.ok) {
      onProductionChanged(Boolean(res.productionModeEnabled));
      showToast(
        enable
          ? 'Production calling and SMS mode enabled.'
          : 'Switched back to safe TEST MODE.',
        enable ? 'success' : 'info',
      );
    } else {
      showToast(res.error ?? 'Cannot enable production mode yet.', 'error');
    }
    setEnablingProd(false);
  };

  const renderIcon = (state: StepState) => {
    if (state === 'running') {
      return <Loader2 className="h-5 w-5 animate-spin text-[var(--se-accent)] shrink-0" aria-hidden="true" />;
    }
    if (state === 'pass') {
      return <CheckCircle2 className="h-5 w-5 text-[var(--se-success)] shrink-0" aria-hidden="true" />;
    }
    if (state === 'warn') {
      return <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0" aria-hidden="true" />;
    }
    if (state === 'fail') {
      return <XCircle className="h-5 w-5 text-[var(--se-danger)] shrink-0" aria-hidden="true" />;
    }
    return <span className="h-5 w-5 rounded-full border-2 border-[var(--se-border)] shrink-0" aria-hidden="true" />;
  };

  return (
    <section
      aria-labelledby="setup-wizard-heading"
      className="se-card rounded-3xl border-2 border-[var(--se-border)] bg-[var(--se-surface)] p-5 shadow-xs space-y-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="setup-wizard-heading" className="text-xl font-extrabold text-[var(--se-text)]">
            One-Click System Setup Wizard
          </h2>
          <p className="mt-1 text-sm text-[var(--se-text-muted)]">
            Verifies backend, database, auth, Exotel, MSG91 DLT, caregivers, GPS, and runs a safe test-mode emergency.
          </p>
        </div>

        <span
          className={`rounded-full border px-3 py-1 text-xs font-extrabold ${
            productionModeEnabled
              ? 'border-emerald-400 bg-[var(--se-success-soft)] text-[var(--se-success)]'
              : 'border-amber-400 bg-amber-50 text-amber-950'
          }`}
        >
          {productionModeEnabled ? 'PRODUCTION MODE ACTIVE' : 'SAFE TEST MODE'}
        </span>
      </div>

      <div className="flex flex-wrap gap-2.5">
        <button
          type="button"
          onClick={() => void runFullWizard()}
          disabled={running}
          className="se-btn se-btn-primary se-btn-target inline-flex items-center gap-2 rounded-xl bg-[var(--se-accent)] px-5 py-2.5 text-sm font-bold text-[var(--se-accent-text)] hover:bg-[var(--se-accent-hover)] disabled:opacity-60"
        >
          {running ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <Play className="h-4 w-4" aria-hidden="true" />
          )}
          <span>Validate Configuration</span>
        </button>

        <button
          type="button"
          onClick={() => void handleRunTestEmergencyOnly()}
          disabled={running}
          className="se-btn se-btn-target inline-flex items-center gap-2 rounded-xl border border-[var(--se-border)] bg-[var(--se-surface-soft)] px-4 py-2.5 text-sm font-bold text-[var(--se-text)] hover:bg-blue-100 disabled:opacity-60"
        >
          <FlaskConical className="h-4 w-4" aria-hidden="true" />
          <span>Run Test Emergency</span>
        </button>

        {productionModeEnabled ? (
          <button
            type="button"
            onClick={() => void handleToggleProduction(false)}
            disabled={enablingProd}
            className="se-btn se-btn-target inline-flex items-center gap-2 rounded-xl border border-amber-400 bg-amber-50 px-4 py-2.5 text-sm font-bold text-amber-950"
          >
            Disable Production Mode
          </button>
        ) : (
          <button
            type="button"
            onClick={() => void handleToggleProduction(true)}
            disabled={enablingProd || !authenticated}
            className="se-btn se-btn-target inline-flex items-center gap-2 rounded-xl border-2 border-emerald-500 bg-[var(--se-success-soft)] px-4 py-2.5 text-sm font-extrabold text-[var(--se-success)] disabled:opacity-50"
          >
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            <span>Enable Production Mode</span>
          </button>
        )}
      </div>

      <ol className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
        {steps.map((step) => (
          <li
            key={step.id}
            className="flex items-start gap-3 rounded-2xl border border-[var(--se-border)] bg-[var(--se-surface-soft)] p-3"
          >
            {renderIcon(step.state)}
            <div className="min-w-0">
              <p className="text-sm font-bold text-[var(--se-text)]">
                {step.id}. {step.title}
              </p>
              <p className="text-xs text-[var(--se-text-muted)] break-words">
                {step.detail}
              </p>
            </div>
          </li>
        ))}
      </ol>

      {testEmergency && (
        <div className="rounded-2xl border border-blue-300 bg-blue-50 p-3.5 text-xs text-blue-950 space-y-1">
          <p className="font-extrabold">
            Last Test-Mode Emergency: {testEmergency.emergencyId} (TEST MODE — NO REAL CALL OR SMS SENT)
          </p>
          <p>
            Status: {testEmergency.escalationStatus} · Attempts: {testEmergency.attemptCount} · Created:{' '}
            {new Date(testEmergency.createdAt).toLocaleString()}
          </p>
        </div>
      )}

      {readinessReport && (
        <div
          role="region"
          aria-label="Production Readiness Report"
          className={`rounded-2xl border-2 p-4 space-y-2 ${
            readinessReport.ready
              ? 'border-emerald-400 bg-[var(--se-success-soft)] text-[var(--se-success)]'
              : 'border-amber-400 bg-amber-50 text-amber-950'
          }`}
        >
          <p className="text-base font-extrabold">
            {readinessReport.ready
              ? 'Production Readiness: READY — All critical checks passed.'
              : 'Production Readiness: NOT READY — Complete the remaining items below.'}
          </p>
          {readinessReport.blockers.length > 0 && (
            <ul className="list-disc pl-5 text-sm space-y-1">
              {readinessReport.blockers.map((blocker, i) => (
                <li key={i}>{blocker}</li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
