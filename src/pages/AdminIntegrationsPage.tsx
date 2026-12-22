import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ClipboardList,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  Save,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { SystemSetupWizard } from '../components/SystemSetupWizard';
import { useApp } from '../context/useApp';
import {
  clearFirebaseSession,
  fetchPublicConfig,
  getFirebaseSession,
  signInWithFirebaseEmail,
  signUpWithFirebaseEmail,
  type PublicFirebaseConfig,
} from '../services/firebaseClient';
import {
  adminLogin,
  adminLogout,
  deleteAdminSecrets,
  fetchAdminConfig,
  saveAdminSecrets,
  validateAllIntegrationsApi,
  validateSingleIntegration,
  type AuditLogEntry,
  type IntegrationId,
  type IntegrationValidationResult,
  type SecretFieldMetadata,
  type ValidationAllReport,
} from '../services/integrationApi';

const INTEGRATION_GROUPS: Array<{
  id: IntegrationId;
  title: string;
  description: string;
}> = [
  {
    id: 'firebase',
    title: 'Firebase (Authentication, Cloud Firestore & FCM Web Push)',
    description:
      'Enables user/caregiver sign-in, Firestore caregiver sync, real-time emergency updates, and browser push notifications.',
  },
  {
    id: 'telegram',
    title: 'Telegram Bot API (Free Caregiver Emergency Alerts)',
    description:
      'Sends instant emergency alerts with OpenStreetMap location links to consenting caregivers via your @BotFather Telegram bot.',
  },
  {
    id: 'resend',
    title: 'Resend (Free Tier Emergency Email Notifications)',
    description:
      'Sends emergency email alerts with location details to consenting caregivers using your verified Resend sender domain.',
  },
  {
    id: 'msg91',
    title: 'MSG91 (Indian DLT SMS Delivery)',
    description:
      'Sends real SMS alerts using approved Indian DLT Sender IDs and Flow/Template IDs with emergency ID, GPS coordinates, and Google Maps link.',
  },
  {
    id: 'googleMaps',
    title: 'Google Maps (Optional)',
    description:
      'Direct Google Maps GPS links (https://www.google.com/maps?q=lat,lng) work without any API key. Add a key only if you need Geocoding/Static maps.',
  },
  {
    id: 'system',
    title: 'System & Webhook Callback URL',
    description:
      'Public HTTPS base URL reachable by Exotel status and DTMF webhooks.',
  },
];

// The 4 caregiver numbers explicitly requested by the user for sequential Exotel escalation.
// Loaded only on explicit user click — never hardcoded as fake defaults on fresh installs.
const PRESET_CAREGIVER_NUMBERS = [
  { slot: 1 as const, name: 'Caregiver 1', phone: '+916305511687' },
  { slot: 2 as const, name: 'Caregiver 2', phone: '+916304392273' },
  { slot: 3 as const, name: 'Caregiver 3', phone: '+919603456545' },
  { slot: 4 as const, name: 'Caregiver 4', phone: '+916305580609' },
];

export function AdminIntegrationsPage() {
  const { showToast, saveEmergencyCaregiver, emergencyNetwork } = useApp();

  const [loading, setLoading] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);
  const [actor, setActor] = useState('');
  const [authConfigured, setAuthConfigured] = useState(false);
  const [storeStatus, setStoreStatus] = useState<{ available: boolean; reason?: string }>({
    available: false,
  });
  const [productionModeEnabled, setProductionModeEnabled] = useState(false);
  const [fields, setFields] = useState<SecretFieldMetadata[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [draftValues, setDraftValues] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [validationResults, setValidationResults] = useState<
    Record<string, IntegrationValidationResult>
  >({});
  const [masterReport, setMasterReport] = useState<ValidationAllReport | null>(null);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  // Admin Login Form
  const [adminPassword, setAdminPassword] = useState('');
  const [loggingIn, setLoggingIn] = useState(false);

  // Firebase User / Caregiver Auth panel
  const [publicFb, setPublicFb] = useState<PublicFirebaseConfig | null>(null);
  const [fbEmail, setFbEmail] = useState('');
  const [fbPassword, setFbPassword] = useState('');
  const [fbSessionEmail, setFbSessionEmail] = useState(
    () => getFirebaseSession()?.email ?? '',
  );
  const [fbStatusMsg, setFbStatusMsg] = useState('');

  const loadConfig = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchAdminConfig();
      setAuthenticated(Boolean(data.authenticated));
      setActor(data.actor ?? '');
      setAuthConfigured(Boolean(data.authConfigured));
      setStoreStatus(data.encryptedStore ?? { available: false });
      setProductionModeEnabled(Boolean(data.productionModeEnabled));
      if (data.fields) setFields(data.fields);
      if (data.auditLogs) setAuditLogs(data.auditLogs);
      setErrorMsg(data.authenticated ? '' : data.error ?? '');
    } catch {
      setErrorMsg('Could not reach /api/admin-config backend endpoint.');
    }
    try {
      const pub = await fetchPublicConfig();
      setPublicFb(pub.firebase);
    } catch {
      setPublicFb(null);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    // Load initial server status on mount
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadConfig();
  }, [loadConfig]);

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setLoggingIn(true);
    setErrorMsg('');
    const res = await adminLogin(adminPassword);
    setAdminPassword('');
    if (res.ok) {
      showToast('Administrator session started.', 'success');
      await loadConfig();
    } else {
      setErrorMsg(res.error ?? 'Authentication failed.');
    }
    setLoggingIn(false);
  };

  const handleLogout = async () => {
    await adminLogout();
    setAuthenticated(false);
    setFields([]);
    setDraftValues({});
    showToast('Signed out of Admin Manager.', 'info');
  };

  const handleSaveAll = async () => {
    const payload: Record<string, string> = {};
    for (const [key, value] of Object.entries(draftValues)) {
      if (value.trim()) payload[key] = value.trim();
    }
    if (Object.keys(payload).length === 0) {
      showToast('Enter at least one credential value to save.', 'info');
      return;
    }

    setSaving(true);
    setErrorMsg('');
    const res = await saveAdminSecrets(payload);
    if (res.ok) {
      setDraftValues({});
      if (res.fields) setFields(res.fields);
      if (res.auditLogs) setAuditLogs(res.auditLogs);
      showToast(
        `Saved ${res.updatedKeys?.length ?? 0} credential(s) securely (masked in UI).`,
        'success',
      );
    } else {
      setErrorMsg(res.error ?? 'Failed to save credentials securely.');
      showToast(res.error ?? 'Save failed.', 'error');
    }
    setSaving(false);
  };

  const handleDeleteKey = async (key: string) => {
    const res = await deleteAdminSecrets([key]);
    if (res.ok) {
      if (res.fields) setFields(res.fields);
      if (res.auditLogs) setAuditLogs(res.auditLogs);
      showToast(`Deleted ${key} from encrypted store.`, 'info');
    } else {
      showToast(res.error ?? `Failed to delete ${key}.`, 'error');
    }
  };

  const handleTestOne = async (integration: IntegrationId) => {
    setTestingId(integration);
    const res = await validateSingleIntegration(integration);
    if (res.ok && res.result) {
      setValidationResults((prev) => ({
        ...prev,
        [integration]: res.result!,
      }));
      showToast(
        res.result.connected
          ? `${res.result.name}: Connected`
          : `${res.result.name}: ${res.result.status}`,
        res.result.connected ? 'success' : 'error',
      );
    } else {
      showToast(res.error ?? 'Validation failed.', 'error');
    }
    setTestingId(null);
  };

  const handleValidateAll = async () => {
    setTestingId('all');
    const res = await validateAllIntegrationsApi();
    if (res.ok && res.report) {
      setMasterReport(res.report);
      const nextMap: Record<string, IntegrationValidationResult> = {};
      for (const r of res.report.results) {
        nextMap[r.integration] = r;
      }
      setValidationResults(nextMap);
      showToast(
        res.report.allCriticalPassed
          ? 'All critical integrations validated!'
          : 'Some integrations failed or are missing credentials.',
        res.report.allCriticalPassed ? 'success' : 'error',
      );
    } else {
      showToast(res.error ?? 'Validation failed.', 'error');
    }
    setTestingId(null);
  };

  const handleLoadFourCaregivers = async () => {
    for (const cg of PRESET_CAREGIVER_NUMBERS) {
      await saveEmergencyCaregiver(cg);
    }
    showToast(
      'Loaded your 4 sequential caregiver numbers into the Emergency Network.',
      'success',
    );
  };

  const handleFirebaseSignIn = async (mode: 'signin' | 'signup') => {
    if (!publicFb?.apiKey) return;
    setFbStatusMsg('Contacting Firebase Auth…');
    const res =
      mode === 'signin'
        ? await signInWithFirebaseEmail(publicFb.apiKey, fbEmail.trim(), fbPassword)
        : await signUpWithFirebaseEmail(publicFb.apiKey, fbEmail.trim(), fbPassword);
    setFbPassword('');
    if (res.ok === true) {
      setFbSessionEmail(res.session.email);
      setFbStatusMsg(`Signed in as ${res.session.email} (in-memory session).`);
      await loadConfig();
    } else {
      setFbStatusMsg(res.error);
    }
  };

  const renderStatusPill = (result?: IntegrationValidationResult) => {
    if (!result) return null;
    if (result.connected && result.status === 'optional-ok') {
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-blue-300 bg-blue-50 px-2.5 py-0.5 text-xs font-bold text-blue-900">
          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
          Optional (Works without key)
        </span>
      );
    }
    if (result.connected) {
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400 bg-[var(--se-success-soft)] px-2.5 py-0.5 text-xs font-bold text-[var(--se-success)]">
          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
          Connected
        </span>
      );
    }
    if (result.status === 'not-configured') {
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-amber-400 bg-amber-50 px-2.5 py-0.5 text-xs font-bold text-amber-950">
          <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
          Not Configured
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-red-400 bg-[var(--se-danger-soft)] px-2.5 py-0.5 text-xs font-bold text-[var(--se-danger)]">
        <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
        Failed
      </span>
    );
  };

  return (
    <div className="space-y-6">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/settings"
          className="se-btn se-btn-target inline-flex items-center gap-2 rounded-xl border border-[var(--se-border)] bg-[var(--se-surface)] px-4 py-2 font-bold text-[var(--se-text)] hover:bg-[var(--se-surface-soft)]"
        >
          <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          <span>Back to Settings</span>
        </Link>

        <div className="flex flex-wrap gap-2">
          <Link
            to="/emergency"
            className="se-btn se-btn-target inline-flex items-center gap-2 rounded-xl border border-red-300 bg-[var(--se-danger-soft)] px-4 py-2 text-sm font-bold text-red-900"
          >
            Emergency Dashboard
          </Link>
          {authenticated && (
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="se-btn se-btn-target inline-flex items-center gap-2 rounded-xl border border-[var(--se-border)] bg-[var(--se-surface)] px-4 py-2 text-sm font-bold text-[var(--se-text)]"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span>Sign Out ({actor})</span>
            </button>
          )}
        </div>
      </div>

      {/* Header */}
      <section className="se-card rounded-3xl border-2 border-[var(--se-border)] bg-[var(--se-surface)] p-5 shadow-xs space-y-3">
        <div className="flex items-start gap-3">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[var(--se-surface-soft)] text-[var(--se-accent)] border border-[var(--se-border)]">
            <KeyRound className="h-6 w-6" aria-hidden="true" />
          </span>
          <div>
            <h1 className="text-2xl font-extrabold text-[var(--se-text)] sm:text-3xl">
              SpeakEase API &amp; Integration Manager
            </h1>
            <p className="mt-1 text-sm text-[var(--se-text-muted)]">
              Secure server-side configuration for Firebase, Exotel sequential calling, MSG91 DLT SMS, and Google Maps. Secrets are never stored in browser storage or returned to the client.
            </p>
          </div>
        </div>

        <div className="flex items-start gap-2.5 rounded-2xl border border-[var(--se-border)] bg-[var(--se-surface-soft)] p-3 text-xs text-[var(--se-text-muted)]">
          <Lock className="h-4 w-4 shrink-0 text-[var(--se-accent)] mt-0.5" aria-hidden="true" />
          <p>
            All secrets are submitted to the backend over HTTPS (use localhost only for local dev), encrypted server-side with AES-256-GCM using <code className="font-mono">SPEAKEASE_MASTER_KEY</code>, and never written to <code className="font-mono">localStorage</code>, <code className="font-mono">sessionStorage</code>, or Git.
          </p>
        </div>
      </section>

      {loading && (
        <div className="flex items-center gap-2 rounded-2xl border border-[var(--se-border)] bg-[var(--se-surface)] p-5 text-sm font-semibold">
          <Loader2 className="h-5 w-5 animate-spin text-[var(--se-accent)]" aria-hidden="true" />
          <span>Checking backend security &amp; integration status…</span>
        </div>
      )}

      {/* Store unavailable explanation */}
      {!loading && !storeStatus.available && (
        <div
          role="alert"
          className="rounded-2xl border-2 border-amber-400 bg-amber-50 p-4 text-sm text-amber-950 space-y-1.5"
        >
          <p className="flex items-center gap-2 font-extrabold">
            <ShieldAlert className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span>Encrypted Server Secret Store Unavailable</span>
          </p>
          <p>{storeStatus.reason}</p>
        </div>
      )}

      {/* Admin Login Gate */}
      {!loading && !authenticated && (
        <section
          aria-labelledby="admin-login-heading"
          className="se-card rounded-3xl border-2 border-[var(--se-border)] bg-[var(--se-surface)] p-5 shadow-xs space-y-4"
        >
          <h2 id="admin-login-heading" className="text-lg font-extrabold text-[var(--se-text)]">
            Administrator Authentication Required
          </h2>

          {!authConfigured ? (
            <div className="rounded-2xl border border-red-300 bg-[var(--se-danger-soft)] p-4 text-sm text-red-950 space-y-2">
              <p className="font-bold">
                Admin authentication is not yet configured on the server.
              </p>
              <p>
                Copy <code className="font-mono">.env.example</code> to <code className="font-mono">.env</code> and set{' '}
                <code className="font-mono">SPEAKEASE_ADMIN_PASSWORD</code> (8+ characters) and{' '}
                <code className="font-mono">SPEAKEASE_MASTER_KEY</code> (32-byte hex/base64), then restart the server.
              </p>
            </div>
          ) : (
            <form onSubmit={(e) => void handleLogin(e)} className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <div className="flex-1">
                <label
                  htmlFor="admin-password-input"
                  className="mb-1 block text-sm font-semibold text-[var(--se-text-muted)]"
                >
                  Administrator Password
                </label>
                <input
                  id="admin-password-input"
                  type="password"
                  autoComplete="current-password"
                  value={adminPassword}
                  onChange={(e) => setAdminPassword(e.target.value)}
                  className="w-full rounded-xl border border-[var(--se-border)] bg-[var(--se-surface)] px-4 py-2.5 text-base text-[var(--se-text)]"
                />
              </div>
              <button
                type="submit"
                disabled={loggingIn || !adminPassword}
                className="se-btn se-btn-primary se-btn-target rounded-xl bg-[var(--se-accent)] px-6 py-2.5 text-sm font-bold text-[var(--se-accent-text)] disabled:opacity-50"
              >
                {loggingIn ? 'Signing in…' : 'Sign In as Admin'}
              </button>
            </form>
          )}

          {errorMsg && (
            <p role="alert" className="text-sm font-semibold text-[var(--se-danger)]">
              {errorMsg}
            </p>
          )}
        </section>
      )}

      {/* Authenticated Secret Configuration Manager */}
      {authenticated && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() => void handleSaveAll()}
                disabled={saving || !storeStatus.available}
                className="se-btn se-btn-primary se-btn-target inline-flex items-center gap-2 rounded-xl bg-[var(--se-accent)] px-5 py-2.5 text-sm font-bold text-[var(--se-accent-text)] disabled:opacity-50"
              >
                {saving ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Save className="h-4 w-4" aria-hidden="true" />
                )}
                <span>Save Configuration</span>
              </button>

              <button
                type="button"
                onClick={() => void handleValidateAll()}
                disabled={testingId === 'all'}
                className="se-btn se-btn-target inline-flex items-center gap-2 rounded-xl border-2 border-[var(--se-accent)] bg-[var(--se-surface)] px-5 py-2.5 text-sm font-extrabold text-[var(--se-accent)] hover:bg-[var(--se-surface-soft)] disabled:opacity-50"
              >
                {testingId === 'all' ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                )}
                <span>Validate All Integrations</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => void handleLoadFourCaregivers()}
              className="se-btn se-btn-target inline-flex items-center gap-2 rounded-xl border border-[var(--se-border)] bg-[var(--se-surface-soft)] px-4 py-2.5 text-sm font-bold text-[var(--se-text)] hover:bg-blue-100"
            >
              <UserCheck className="h-4 w-4" aria-hidden="true" />
              <span>
                Load 4 Caregiver Sequence ({emergencyNetwork.caregivers.filter((c) => c.phone).length}/4 saved)
              </span>
            </button>
          </div>

          {errorMsg && (
            <p
              role="alert"
              className="rounded-xl border border-red-300 bg-[var(--se-danger-soft)] px-4 py-3 text-sm font-semibold text-[var(--se-danger)]"
            >
              {errorMsg}
            </p>
          )}

          {/* Master Validation Report */}
          {masterReport && (
            <section
              aria-label="Configuration Validation Report"
              className={`rounded-3xl border-2 p-5 space-y-3 ${
                masterReport.allCriticalPassed
                  ? 'border-emerald-400 bg-[var(--se-success-soft)]'
                  : 'border-amber-400 bg-amber-50'
              }`}
            >
              <h2 className="text-lg font-extrabold text-[var(--se-text)]">
                Integration Configuration Report
              </h2>
              <p className="text-xs text-[var(--se-text-muted)]">
                Checked at {new Date(masterReport.checkedAt).toLocaleString()}
              </p>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {masterReport.results.map((r) => (
                  <div
                    key={r.integration}
                    className="rounded-2xl border border-[var(--se-border)] bg-white p-3 space-y-1"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-bold text-slate-950">{r.name}</span>
                      {renderStatusPill(r)}
                    </div>
                    <p className="text-xs text-slate-700">{r.message}</p>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Credential Groups */}
          <div className="space-y-5">
            {INTEGRATION_GROUPS.map((group) => {
              const groupFields = fields.filter((f) => f.integration === group.id);
              const valResult = validationResults[group.id];
              return (
                <section
                  key={group.id}
                  aria-labelledby={`group-${group.id}-heading`}
                  className="se-card rounded-3xl border border-[var(--se-border)] bg-[var(--se-surface)] p-5 shadow-xs space-y-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--se-border)] pb-3">
                    <div>
                      <h2
                        id={`group-${group.id}-heading`}
                        className="text-lg font-extrabold text-[var(--se-text)]"
                      >
                        {group.title}
                      </h2>
                      <p className="text-sm text-[var(--se-text-muted)]">
                        {group.description}
                      </p>
                    </div>
                    {group.id !== 'system' && (
                      <div className="flex items-center gap-2">
                        {renderStatusPill(valResult)}
                        <button
                          type="button"
                          onClick={() => void handleTestOne(group.id)}
                          disabled={testingId === group.id}
                          className="se-btn se-btn-target inline-flex items-center gap-1.5 rounded-xl border border-[var(--se-border)] bg-[var(--se-surface-soft)] px-4 py-2 text-sm font-bold text-[var(--se-text)] hover:bg-blue-100 disabled:opacity-50"
                        >
                          {testingId === group.id ? (
                            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                          ) : (
                            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                          )}
                          <span>Test Connection</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {valResult && (
                    <p className="rounded-xl border border-[var(--se-border)] bg-[var(--se-surface-soft)] px-3.5 py-2 text-xs font-semibold text-[var(--se-text)]">
                      {valResult.message}
                    </p>
                  )}

                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    {groupFields.map((field) => {
                      const inputId = `secret-${field.key}`;
                      return (
                        <div
                          key={field.key}
                          className={field.multiline ? 'md:col-span-2' : ''}
                        >
                          <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                            <label
                              htmlFor={inputId}
                              className="text-sm font-bold text-[var(--se-text)]"
                            >
                              {field.label}{' '}
                              {field.required && (
                                <span className="text-[var(--se-danger)]">*</span>
                              )}
                            </label>
                            <div className="flex items-center gap-2">
                              {field.configured ? (
                                <span className="rounded-full bg-[var(--se-success-soft)] border border-emerald-300 px-2 py-0.5 text-[11px] font-bold text-[var(--se-success)]">
                                  Saved ({field.source})
                                </span>
                              ) : (
                                <span className="rounded-full bg-slate-100 border border-slate-300 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                                  Missing
                                </span>
                              )}
                              {field.source === 'encrypted-store' && (
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteKey(field.key)}
                                  aria-label={`Delete ${field.key}`}
                                  className="inline-flex items-center gap-1 rounded-lg border border-red-300 bg-[var(--se-danger-soft)] px-2 py-0.5 text-[11px] font-bold text-[var(--se-danger)]"
                                >
                                  <Trash2 className="h-3 w-3" aria-hidden="true" />
                                  <span>Delete</span>
                                </button>
                              )}
                            </div>
                          </div>

                          <p className="mb-1.5 text-xs text-[var(--se-text-muted)]">
                            {field.description}
                            {field.configured && field.maskedValue && (
                              <>
                                {' '}
                                Current: <code className="font-mono font-bold">{field.maskedValue}</code>
                              </>
                            )}
                          </p>

                          {field.multiline ? (
                            <textarea
                              id={inputId}
                              rows={3}
                              value={draftValues[field.key] ?? ''}
                              onChange={(e) =>
                                setDraftValues((prev) => ({
                                  ...prev,
                                  [field.key]: e.target.value,
                                }))
                              }
                              placeholder={
                                field.configured
                                  ? 'Enter new value to replace saved secret…'
                                  : field.placeholder ?? ''
                              }
                              className="w-full rounded-xl border border-[var(--se-border)] bg-[var(--se-surface)] px-3.5 py-2 font-mono text-xs text-[var(--se-text)]"
                            />
                          ) : (
                            <input
                              id={inputId}
                              type={field.sensitive ? 'password' : 'text'}
                              autoComplete="new-password"
                              value={draftValues[field.key] ?? ''}
                              onChange={(e) =>
                                setDraftValues((prev) => ({
                                  ...prev,
                                  [field.key]: e.target.value,
                                }))
                              }
                              placeholder={
                                field.configured
                                  ? 'Enter new value to replace saved secret…'
                                  : field.placeholder ?? ''
                              }
                              className="w-full rounded-xl border border-[var(--se-border)] bg-[var(--se-surface)] px-3.5 py-2.5 text-sm text-[var(--se-text)]"
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </div>
        </>
      )}

      {/* Guided 10-Step One-Click System Setup Wizard */}
      <SystemSetupWizard
        authenticated={authenticated}
        productionModeEnabled={productionModeEnabled}
        onProductionChanged={setProductionModeEnabled}
        onReportGenerated={(report) => {
          setMasterReport(report);
          const nextMap: Record<string, IntegrationValidationResult> = {};
          for (const r of report.results) nextMap[r.integration] = r;
          setValidationResults(nextMap);
        }}
      />

      {/* Firebase User / Caregiver Auth Panel */}
      <section
        aria-labelledby="firebase-auth-heading"
        className="se-card rounded-3xl border border-[var(--se-border)] bg-[var(--se-surface)] p-5 shadow-xs space-y-4"
      >
        <h2 id="firebase-auth-heading" className="text-lg font-extrabold text-[var(--se-text)]">
          Firebase User &amp; Caregiver Authentication
        </h2>
        {!publicFb?.configured ? (
          <p className="text-sm text-[var(--se-text-muted)]">
            Firebase Web configuration is not set yet. Add <code className="font-mono">FIREBASE_PROJECT_ID</code> and <code className="font-mono">FIREBASE_WEB_API_KEY</code> above to enable live Firebase sign-in.
          </p>
        ) : fbSessionEmail ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-300 bg-[var(--se-success-soft)] p-3.5">
            <p className="text-sm font-bold text-[var(--se-success)]">
              Signed in to Firebase as {fbSessionEmail} (in-memory session)
            </p>
            <button
              type="button"
              onClick={() => {
                clearFirebaseSession();
                setFbSessionEmail('');
                setFbStatusMsg('Signed out.');
              }}
              className="se-btn rounded-xl border border-emerald-500 bg-white px-3.5 py-1.5 text-xs font-bold text-emerald-900"
            >
              Sign Out
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <input
                type="email"
                placeholder="User or caregiver email"
                aria-label="Firebase account email"
                value={fbEmail}
                onChange={(e) => setFbEmail(e.target.value)}
                className="rounded-xl border border-[var(--se-border)] bg-[var(--se-surface)] px-3.5 py-2.5 text-sm text-[var(--se-text)]"
              />
              <input
                type="password"
                placeholder="Password"
                aria-label="Firebase account password"
                value={fbPassword}
                onChange={(e) => setFbPassword(e.target.value)}
                className="rounded-xl border border-[var(--se-border)] bg-[var(--se-surface)] px-3.5 py-2.5 text-sm text-[var(--se-text)]"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void handleFirebaseSignIn('signin')}
                className="se-btn se-btn-primary se-btn-target rounded-xl bg-[var(--se-accent)] px-4 py-2 text-sm font-bold text-[var(--se-accent-text)]"
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => void handleFirebaseSignIn('signup')}
                className="se-btn se-btn-target rounded-xl border border-[var(--se-border)] bg-[var(--se-surface)] px-4 py-2 text-sm font-bold text-[var(--se-text)]"
              >
                Register Account
              </button>
            </div>
            {fbStatusMsg && (
              <p className="text-xs font-semibold text-[var(--se-text-muted)]">
                {fbStatusMsg}
              </p>
            )}
          </div>
        )}
      </section>

      {/* Audit Log Viewer */}
      {authenticated && (
        <section
          aria-labelledby="audit-logs-heading"
          className="se-card rounded-3xl border border-[var(--se-border)] bg-[var(--se-surface)] p-5 shadow-xs space-y-3"
        >
          <h2
            id="audit-logs-heading"
            className="flex items-center gap-2 text-lg font-extrabold text-[var(--se-text)]"
          >
            <ClipboardList className="h-5 w-5 text-[var(--se-accent)]" aria-hidden="true" />
            <span>Configuration &amp; Emergency Audit Log</span>
          </h2>
          {auditLogs.length === 0 ? (
            <p className="text-sm text-[var(--se-text-muted)]">No audit events recorded yet.</p>
          ) : (
            <ul className="space-y-2 max-h-72 overflow-y-auto">
              {auditLogs.map((log) => (
                <li
                  key={log.id}
                  className="rounded-xl border border-[var(--se-border)] bg-[var(--se-surface-soft)] px-3.5 py-2 text-xs space-y-0.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono font-bold text-[var(--se-text)]">
                      {log.action}
                      {log.fields && log.fields.length > 0
                        ? ` [${log.fields.join(', ')}]`
                        : ''}
                    </span>
                    <span className="text-[var(--se-text-muted)]">
                      {new Date(log.timestamp).toLocaleString()} · {log.actor}
                    </span>
                  </div>
                  <p className="text-[var(--se-text-muted)]">{log.detail}</p>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
