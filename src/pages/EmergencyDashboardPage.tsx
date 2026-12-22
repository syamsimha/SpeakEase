import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  ExternalLink,
  Loader2,
  MapPin,
  MessageSquare,
  Phone,
  PhoneCall,
  RefreshCw,
  RotateCcw,
  Send,
  Settings2,
  Square,
  Users,
  Volume2,
  XCircle,
} from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { CaregiverNetworkSection } from '../components/CaregiverNetworkSection';
import { EmergencyMap } from '../components/EmergencyMap';
import { SymbolIcon } from '../components/SymbolIcon';
import {
  getLocalizedItemLabel,
  getLocalizedItemPhrase,
  useApp,
} from '../context/useApp';
import {
  buildEmergencyMessageText,
  buildManualMapsUrl,
  buildSmsShareUrl,
  buildTelUrl,
} from '../services/emergency';
import {
  fetchEscalationById,
  initiateTwoWayBridgeApi,
  startEmergencyEscalationApi,
  type EscalationRecord,
} from '../services/integrationApi';
import type { EmergencyWorkflowStatus, NotificationStatus } from '../types';

function getWorkflowBadgeStyle(status: EmergencyWorkflowStatus): string {
  switch (status) {
    case 'active':
      return 'border-emerald-400 bg-[var(--se-success-soft)] text-[var(--se-success)]';
    case 'partial':
      return 'border-amber-400 bg-amber-50 text-amber-950';
    case 'locating':
    case 'notifying':
      return 'border-blue-400 bg-blue-50 text-blue-900';
    case 'attention-needed':
      return 'border-red-400 bg-[var(--se-danger-soft)] text-[var(--se-danger)]';
    default:
      return 'border-[var(--se-border)] bg-[var(--se-surface-soft)] text-[var(--se-text)]';
  }
}

function getNotifBadgeStyle(status: NotificationStatus): string {
  switch (status) {
    case 'sent':
      return 'border-emerald-400 bg-[var(--se-success-soft)] text-[var(--se-success)]';
    case 'sending':
      return 'border-blue-400 bg-blue-50 text-blue-900';
    case 'failed':
      return 'border-red-400 bg-[var(--se-danger-soft)] text-[var(--se-danger)]';
    case 'not-configured':
    case 'offline':
      return 'border-amber-400 bg-amber-50 text-amber-950';
    default:
      return 'border-[var(--se-border)] bg-[var(--se-surface-soft)] text-[var(--se-text-muted)]';
  }
}

export function EmergencyDashboardPage() {
  const {
    t,
    allBoardItems,
    preferences,
    isOnline,
    speech,
    emergencyNetwork,
    emergencyAlert,
    smsServiceStatus,
    refreshSmsServiceStatus,
    triggerEmergencyWorkflow,
    detectEmergencyLocation,
    setManualEmergencyLocation,
    retryEmergencyNotifications,
    markCaregiverDialerOpened,
    startCallAllQueue,
    setCallAllQueueIndex,
    clearEmergencyAlert,
    applyEscalationResult,
    showToast,
  } = useApp();

  const [manualInput, setManualInput] = useState(
    emergencyAlert.location.manualAddress ?? '',
  );
  const [showContactEditor, setShowContactEditor] = useState(false);
  const [escalation, setEscalation] = useState<EscalationRecord | null>(null);
  const [startingEscalation, setStartingEscalation] = useState(false);
  const [bridging, setBridging] = useState(false);

  const emergencyItems = useMemo(
    () => allBoardItems.filter((item) => item.category === 'emergency'),
    [allBoardItems],
  );

  const registeredCaregivers = useMemo(
    () =>
      emergencyNetwork.caregivers.filter(
        (c) => c.phone.trim().length > 0,
      ),
    [emergencyNetwork.caregivers],
  );

  useEffect(() => {
    void refreshSmsServiceStatus();
  }, [refreshSmsServiceStatus]);

  // Real-time polling for active Exotel escalation updates
  useEffect(() => {
    if (!escalation?.emergencyId) return;
    const isTerminal =
      escalation.escalationStatus === 'accepted' ||
      escalation.escalationStatus === 'unacknowledged' ||
      escalation.escalationStatus === 'test-mode' ||
      escalation.escalationStatus === 'blocked-not-configured';
    if (isTerminal) return;

    const timer = window.setInterval(() => {
      void fetchEscalationById(escalation.emergencyId).then((res) => {
        if (res.ok && res.record) {
          setEscalation(res.record);
        }
      });
    }, 5000);
    return () => window.clearInterval(timer);
  }, [escalation?.emergencyId, escalation?.escalationStatus]);

  const handleStartAutomatedEscalation = async (testMode = false) => {
    setStartingEscalation(true);
    try {
      const res = await startEmergencyEscalationApi({
        emergencyType:
          emergencyAlert.emergencyTypeLabel || 'Emergency! Help me now',
        emergencyPhrase:
          emergencyAlert.emergencyPhrase ||
          'This is an emergency. Please help me immediately.',
        userContact: emergencyNetwork.userContact,
        location: emergencyAlert.location,
        caregivers: emergencyNetwork.caregivers,
        testMode,
      });
      if (res.ok && res.record) {
        setEscalation(res.record);
        applyEscalationResult(res.record);
        showToast(
          res.record.testMode
            ? `Escalation ${res.record.emergencyId} started in SAFE TEST MODE.`
            : `Automated escalation ${res.record.emergencyId} started.`,
          res.record.testMode ? 'info' : 'success',
        );
      } else {
        showToast(res.error ?? 'Could not start escalation.', 'error');
      }
    } catch {
      showToast('Backend escalation endpoint unreachable.', 'error');
    }
    setStartingEscalation(false);
  };

  const handleTriggerBridge = async () => {
    if (!escalation?.emergencyId) return;
    setBridging(true);
    try {
      const res = await initiateTwoWayBridgeApi(escalation.emergencyId);
      if (res.record) setEscalation(res.record);
      showToast(
        res.ok
          ? 'Two-way phone bridge initiated via Exotel.'
          : res.error ?? 'Two-way bridge unavailable.',
        res.ok ? 'success' : 'error',
      );
    } catch {
      showToast('Could not reach backend bridge endpoint.', 'error');
    }
    setBridging(false);
  };

  const statusText = useMemo(() => {
    switch (emergencyAlert.status) {
      case 'locating':
        return t.emergency.statusLocating;
      case 'notifying':
        return t.emergency.statusNotifying;
      case 'active':
        return t.emergency.statusActive;
      case 'partial':
        return t.emergency.statusPartial;
      case 'attention-needed':
        return t.emergency.statusAttention;
      default:
        return t.emergency.statusIdle;
    }
  }, [emergencyAlert.status, t.emergency]);

  const getNotifLabel = (status: NotificationStatus): string => {
    switch (status) {
      case 'sending':
        return t.emergency.notifSending;
      case 'sent':
        return t.emergency.notifSent;
      case 'failed':
        return t.emergency.notifFailed;
      case 'not-configured':
        return t.emergency.notifNotConfigured;
      case 'offline':
        return t.emergency.notifOffline;
      case 'skipped':
        return t.emergency.notifSkipped;
      default:
        return t.emergency.notifIdle;
    }
  };

  const previewMessage = useMemo(
    () =>
      buildEmergencyMessageText({
        emergencyTypeLabel:
          emergencyAlert.emergencyTypeLabel || 'Emergency! Help me now',
        emergencyPhrase:
          emergencyAlert.emergencyPhrase ||
          'This is an emergency. Please help me immediately.',
        location: emergencyAlert.location,
        userContact: emergencyNetwork.userContact,
        triggeredAt: emergencyAlert.triggeredAt,
      }),
    [emergencyAlert, emergencyNetwork.userContact],
  );

  const handleTrigger = (item: {
    id: string;
    label: string;
    phrase: string;
  }) => {
    speech.speak(item.phrase);
    void triggerEmergencyWorkflow(item);
  };

  const handleSaveManualLocation = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = manualInput.trim();
    if (!trimmed) return;
    setManualEmergencyLocation(trimmed);
  };

  const handleManualLocationAndNotify = async () => {
    const trimmed = manualInput.trim();
    if (!trimmed) return;
    const manualLoc = {
      status: 'manual' as const,
      manualAddress: trimmed,
      mapsUrl: buildManualMapsUrl(trimmed),
      updatedAt: Date.now(),
    };
    setManualEmergencyLocation(trimmed);
    await retryEmergencyNotifications(manualLoc);
  };

  const handleCopyMessage = async () => {
    try {
      await navigator.clipboard.writeText(previewMessage);
      showToast(t.emergency.messageCopied, 'success');
    } catch {
      showToast(t.emergency.copyMessageBtn, 'info');
    }
  };

  const sentCount = emergencyAlert.notifications.filter(
    (n) => n.status === 'sent',
  ).length;
  const activeQueueIndex = emergencyAlert.callQueueIndex;
  const currentQueueCaregiver =
    activeQueueIndex !== null
      ? registeredCaregivers[activeQueueIndex] ?? null
      : null;

  const needsManualLocation =
    emergencyAlert.location.status === 'denied' ||
    emergencyAlert.location.status === 'unavailable' ||
    emergencyAlert.location.status === 'manual';

  return (
    <div className="space-y-6">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/home"
          className="se-btn se-btn-target inline-flex items-center gap-2 rounded-xl border border-[var(--se-border)] bg-[var(--se-surface)] px-4 py-2 font-bold text-[var(--se-text)] hover:bg-[var(--se-surface-soft)]"
        >
          <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          <span>{t.emergency.backHomeBtn}</span>
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/admin/integrations"
            className="se-btn se-btn-target inline-flex items-center gap-2 rounded-xl border border-[var(--se-border)] bg-[var(--se-surface)] px-4 py-2 text-sm font-bold text-[var(--se-text)] hover:bg-[var(--se-surface-soft)]"
          >
            <Settings2 className="h-4 w-4" aria-hidden="true" />
            <span>API &amp; Setup Manager</span>
          </Link>

          <button
            type="button"
            onClick={() => setShowContactEditor((prev) => !prev)}
            className="se-btn se-btn-target inline-flex items-center gap-2 rounded-xl border border-[var(--se-border)] bg-[var(--se-surface)] px-4 py-2 text-sm font-bold text-[var(--se-text)] hover:bg-[var(--se-surface-soft)]"
          >
            <Settings2 className="h-4 w-4" aria-hidden="true" />
            <span>
              {showContactEditor
                ? t.emergency.hideContactsBtn
                : t.emergency.manageContactsBtn}
            </span>
          </button>

          {emergencyAlert.status !== 'idle' && (
            <button
              type="button"
              onClick={() => {
                speech.stop();
                clearEmergencyAlert();
              }}
              className="se-btn se-btn-target inline-flex items-center gap-2 rounded-xl border border-[var(--se-border)] bg-[var(--se-surface)] px-4 py-2 text-sm font-bold text-[var(--se-text)] hover:bg-[var(--se-surface-soft)]"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              <span>{t.emergency.resetAlertBtn}</span>
            </button>
          )}
        </div>
      </div>

      {/* Header & Emergency Status Summary */}
      <section className="se-card rounded-3xl border-2 border-red-300 bg-[var(--se-surface)] p-5 shadow-xs space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-3">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[var(--se-danger-soft)] text-[var(--se-danger)] border border-red-200">
              <AlertTriangle className="h-7 w-7" aria-hidden="true" />
            </span>
            <div>
              <h1 className="text-2xl font-extrabold text-[var(--se-text)] sm:text-3xl">
                {t.emergency.dashboardTitle}
              </h1>
              <p className="mt-1 text-sm text-[var(--se-text-muted)]">
                {t.emergency.dashboardSubtitle}
              </p>
            </div>
          </div>

          <div
            role="status"
            aria-live="assertive"
            className={`inline-flex items-center gap-2 rounded-2xl border-2 px-4 py-2.5 text-sm font-extrabold shrink-0 ${getWorkflowBadgeStyle(emergencyAlert.status)}`}
          >
            {(emergencyAlert.status === 'locating' ||
              emergencyAlert.status === 'notifying') && (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            )}
            {emergencyAlert.status === 'active' && (
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            )}
            {emergencyAlert.status === 'attention-needed' && (
              <XCircle className="h-4 w-4" aria-hidden="true" />
            )}
            <span>
              {t.emergency.statusLabel}: {statusText}
            </span>
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-[var(--se-border)] bg-[var(--se-surface-soft)] p-3.5">
            <p className="text-xs font-bold uppercase tracking-wide text-[var(--se-text-muted)]">
              {t.emergency.activeTypeLabel}
            </p>
            <p className="mt-1 text-base font-extrabold text-[var(--se-text)]">
              {emergencyAlert.emergencyTypeLabel || t.emergency.noActiveAlert}
            </p>
          </div>

          <div className="rounded-2xl border border-[var(--se-border)] bg-[var(--se-surface-soft)] p-3.5">
            <p className="text-xs font-bold uppercase tracking-wide text-[var(--se-text-muted)]">
              {t.emergency.notificationsTitle}
            </p>
            <p className="mt-1 text-base font-extrabold text-[var(--se-text)]">
              {registeredCaregivers.length > 0
                ? `${sentCount} / ${registeredCaregivers.length} ${t.emergency.notifSent}`
                : t.emergency.noRegisteredPhone}
            </p>
          </div>

          <div className="rounded-2xl border border-[var(--se-border)] bg-[var(--se-surface-soft)] p-3.5">
            <p className="text-xs font-bold uppercase tracking-wide text-[var(--se-text-muted)]">
              {t.emergency.locationTitle}
            </p>
            <p className="mt-1 text-base font-extrabold text-[var(--se-text)]">
              {emergencyAlert.location.status === 'detected'
                ? t.emergency.locationDetected
                : emergencyAlert.location.status === 'manual'
                  ? t.emergency.locationManual
                  : emergencyAlert.location.status === 'detecting'
                    ? t.emergency.locationDetecting
                    : emergencyAlert.location.status === 'denied'
                      ? t.emergency.locationDenied
                      : emergencyAlert.location.status === 'unavailable'
                        ? t.emergency.locationUnavailable
                        : t.emergency.locationIdle}
            </p>
          </div>
        </div>

        {emergencyAlert.emergencyPhrase && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-red-400 bg-[var(--se-danger-soft)] p-4">
            <p className="text-lg font-extrabold text-red-950">
              {emergencyAlert.emergencyPhrase}
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => speech.speak(emergencyAlert.emergencyPhrase)}
                className="se-btn se-btn-target inline-flex items-center gap-1.5 rounded-xl bg-[var(--se-danger)] px-3.5 py-2 text-sm font-bold text-white hover:bg-[var(--se-danger-hover)]"
              >
                <Volume2 className="h-4 w-4" aria-hidden="true" />
                <span>{t.board.speakAgain}</span>
              </button>
              {speech.isSpeaking && (
                <button
                  type="button"
                  onClick={speech.stop}
                  className="se-btn se-btn-target inline-flex items-center gap-1.5 rounded-xl border border-red-400 bg-white px-3.5 py-2 text-sm font-bold text-red-900"
                >
                  <Square className="h-4 w-4 fill-current" aria-hidden="true" />
                  <span>{t.status.stopSpeaking}</span>
                </button>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Real-Time Automated Escalation & Exotel Calling Dashboard */}
      <section
        aria-labelledby="escalation-telemetry-heading"
        className="se-card rounded-3xl border-2 border-[var(--se-border)] bg-[var(--se-surface)] p-5 shadow-xs space-y-4"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2
              id="escalation-telemetry-heading"
              className="flex items-center gap-2 text-lg font-extrabold text-[var(--se-text)]"
            >
              <PhoneCall className="h-5 w-5 text-[var(--se-danger)]" aria-hidden="true" />
              <span>Automated Caregiver Alerts (Telegram + Resend Email + FCM Push)</span>
            </h2>
            <p className="text-xs text-[var(--se-text-muted)]">
              Dispatches instant alerts to consenting caregivers via free-tier channels. Native Call and SMS buttons below remain user-confirmed.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={startingEscalation}
              onClick={() => void handleStartAutomatedEscalation(false)}
              className="se-btn se-btn-target inline-flex items-center gap-2 rounded-xl bg-[var(--se-danger)] px-4 py-2 text-sm font-bold text-white hover:bg-[var(--se-danger-hover)] disabled:opacity-60"
            >
              {startingEscalation ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <PhoneCall className="h-4 w-4" aria-hidden="true" />
              )}
              <span>Start Escalation</span>
            </button>
            <button
              type="button"
              disabled={startingEscalation}
              onClick={() => void handleStartAutomatedEscalation(true)}
              className="se-btn se-btn-target rounded-xl border border-[var(--se-border)] bg-[var(--se-surface-soft)] px-4 py-2 text-sm font-bold text-[var(--se-text)] disabled:opacity-60"
            >
              Run Test Mode
            </button>
          </div>
        </div>

        {!escalation ? (
          <p className="rounded-xl border border-dashed border-[var(--se-border)] bg-[var(--se-surface-soft)] p-3.5 text-sm text-[var(--se-text-muted)]">
            No automated escalation record yet. In safe test mode (before production validation), no real calls or SMS are sent.
          </p>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-2xl border border-[var(--se-border)] bg-[var(--se-surface-soft)] p-3">
                <p className="text-[11px] font-bold uppercase text-[var(--se-text-muted)]">
                  Emergency ID
                </p>
                <p className="mt-0.5 font-mono text-sm font-extrabold text-[var(--se-text)]">
                  {escalation.emergencyId}
                </p>
                {escalation.testMode && (
                  <span className="mt-1 inline-block rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-950">
                    TEST MODE
                  </span>
                )}
              </div>

              <div className="rounded-2xl border border-[var(--se-border)] bg-[var(--se-surface-soft)] p-3">
                <p className="text-[11px] font-bold uppercase text-[var(--se-text-muted)]">
                  Escalation Status
                </p>
                <p className="mt-0.5 text-sm font-extrabold text-[var(--se-text)]">
                  {escalation.escalationStatus}
                </p>
                <p className="text-[11px] text-[var(--se-text-muted)]">
                  Cycle {escalation.currentCycle} / {escalation.maxCycles} · Attempts: {escalation.attemptCount}
                </p>
              </div>

              <div className="rounded-2xl border border-[var(--se-border)] bg-[var(--se-surface-soft)] p-3">
                <p className="text-[11px] font-bold uppercase text-[var(--se-text-muted)]">
                  Current Calling Caregiver
                </p>
                <p className="mt-0.5 text-sm font-extrabold text-[var(--se-text)]">
                  {escalation.currentSlot ? `Caregiver ${escalation.currentSlot}` : 'None'}
                </p>
                <p className="text-[11px] text-[var(--se-text-muted)]">
                  Created: {new Date(escalation.createdAt).toLocaleTimeString()}
                </p>
              </div>

              <div className="rounded-2xl border border-[var(--se-border)] bg-[var(--se-surface-soft)] p-3">
                <p className="text-[11px] font-bold uppercase text-[var(--se-text-muted)]">
                  Accepted Caregiver (Press 1)
                </p>
                <p className="mt-0.5 text-sm font-extrabold text-[var(--se-text)]">
                  {escalation.acceptedBy
                    ? `${escalation.acceptedBy.name} (${escalation.acceptedBy.phone})`
                    : 'Not accepted yet'}
                </p>
              </div>
            </div>

            {/* Two-Way Voice Bridge Panel */}
            {escalation.acceptedBy && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-emerald-400 bg-[var(--se-success-soft)] p-4">
                <div>
                  <p className="text-sm font-extrabold text-[var(--se-success)]">
                    Two-Way Voice Connection
                  </p>
                  <p className="text-xs text-[var(--se-text-muted)]">
                    {escalation.bridgeState.message}
                  </p>
                </div>
                {escalation.userContact.phone ? (
                  <button
                    type="button"
                    disabled={bridging}
                    onClick={() => void handleTriggerBridge()}
                    className="se-btn se-btn-target rounded-xl bg-[var(--se-success)] px-4 py-2 text-sm font-bold text-white disabled:opacity-60"
                  >
                    {bridging ? 'Connecting…' : 'Connect Two-Way Call Bridge'}
                  </button>
                ) : (
                  <span className="rounded-xl border border-amber-400 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-950">
                    No user phone registered — use direct phone call
                  </span>
                )}
              </div>
            )}

            {/* Channel Delivery Statuses (Telegram, Email, Push Notification, SMS) */}
            {((escalation.telegramResults && escalation.telegramResults.length > 0) ||
              (escalation.emailResults && escalation.emailResults.length > 0) ||
              (escalation.fcmResults && escalation.fcmResults.length > 0) ||
              (escalation.smsResults && escalation.smsResults.length > 0)) && (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
                {escalation.telegramResults && escalation.telegramResults.length > 0 && (
                  <div className="rounded-xl border border-[var(--se-border)] bg-[var(--se-surface-soft)] p-3 text-xs">
                    <p className="font-bold text-[var(--se-text)]">Telegram</p>
                    <ul className="mt-1 space-y-1">
                      {escalation.telegramResults.map((r) => (
                        <li key={r.slot}>
                          Slot {r.slot}: <strong>{r.status}</strong>
                          {r.error ? ` (${r.error})` : ''}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {escalation.emailResults && escalation.emailResults.length > 0 && (
                  <div className="rounded-xl border border-[var(--se-border)] bg-[var(--se-surface-soft)] p-3 text-xs">
                    <p className="font-bold text-[var(--se-text)]">Email</p>
                    <ul className="mt-1 space-y-1">
                      {escalation.emailResults.map((r) => (
                        <li key={r.slot}>
                          Slot {r.slot}: <strong>{r.status}</strong>
                          {r.error ? ` (${r.error})` : ''}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {escalation.fcmResults && escalation.fcmResults.length > 0 && (
                  <div className="rounded-xl border border-[var(--se-border)] bg-[var(--se-surface-soft)] p-3 text-xs">
                    <p className="font-bold text-[var(--se-text)]">Push Notification</p>
                    <ul className="mt-1 space-y-1">
                      {escalation.fcmResults.map((r) => (
                        <li key={r.slot}>
                          Slot {r.slot}: <strong>{r.status}</strong>
                          {r.error ? ` (${r.error})` : ''}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {escalation.smsResults && escalation.smsResults.length > 0 && (
                  <div className="rounded-xl border border-[var(--se-border)] bg-[var(--se-surface-soft)] p-3 text-xs">
                    <p className="font-bold text-[var(--se-text)]">SMS</p>
                    <ul className="mt-1 space-y-1">
                      {escalation.smsResults.map((r) => (
                        <li key={r.slot}>
                          Slot {r.slot}: <strong>{r.status}</strong>
                          {r.error ? ` (${r.error})` : ''}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}

            {escalation.callAttempts.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-xs font-bold uppercase text-[var(--se-text-muted)]">
                  Call Attempt Log
                </p>
                <ul className="space-y-1.5">
                  {escalation.callAttempts.map((attempt) => (
                    <li
                      key={`${attempt.attemptNumber}-${attempt.slot}`}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--se-border)] bg-[var(--se-surface-soft)] px-3 py-2 text-xs"
                    >
                      <span className="font-bold text-[var(--se-text)]">
                        #{attempt.attemptNumber} · Caregiver {attempt.slot}: {attempt.name} ({attempt.phone || 'no number'})
                      </span>
                      <span className="font-mono text-[var(--se-text-muted)]">
                        {attempt.outcome}
                        {attempt.dtmfReceived ? ` (DTMF: ${attempt.dtmfReceived})` : ''}
                        {attempt.error ? ` — ${attempt.error}` : ''}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Optional Inline Contact Registration Editor */}
      {showContactEditor && <CaregiverNetworkSection />}

      {/* 4 Existing Emergency Trigger Buttons */}
      <section
        aria-labelledby="emergency-triggers-heading"
        className="se-card rounded-3xl border border-[var(--se-border)] bg-[var(--se-surface)] p-5 shadow-xs space-y-4"
      >
        <div>
          <h2
            id="emergency-triggers-heading"
            className="text-lg font-extrabold text-[var(--se-text)]"
          >
            {t.emergency.triggerSectionTitle}
          </h2>
          <p className="text-sm text-[var(--se-text-muted)]">
            {t.emergency.triggerSectionDesc}
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {emergencyItems.map((item) => {
            const label = getLocalizedItemLabel(item, preferences.language);
            const phrase = getLocalizedItemPhrase(item, preferences.language);
            const isActive = emergencyAlert.emergencyTypeId === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleTrigger({ id: item.id, label, phrase })}
                className={`se-btn se-card-target se-transition flex flex-col items-start justify-between gap-3 rounded-2xl border-2 text-left ${
                  isActive
                    ? 'border-red-600 bg-red-100 shadow-sm'
                    : 'border-red-300 bg-[var(--se-danger-soft)] hover:bg-red-100'
                }`}
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span className="rounded-xl bg-white p-2.5 text-red-700 shadow-xs">
                    <SymbolIcon name={item.symbol} className="h-6 w-6" />
                  </span>
                  <Volume2 className="h-5 w-5 text-red-700" aria-hidden="true" />
                </div>
                <div>
                  <span className="block text-base font-extrabold text-red-950">
                    {label}
                  </span>
                  <span className="mt-1 block text-xs text-red-900">{phrase}</span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Location Detection & Google Maps Link */}
      <section
        aria-labelledby="emergency-location-heading"
        className="se-card rounded-3xl border border-[var(--se-border)] bg-[var(--se-surface)] p-5 shadow-xs space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2
            id="emergency-location-heading"
            className="flex items-center gap-2 text-lg font-extrabold text-[var(--se-text)]"
          >
            <MapPin className="h-5 w-5 text-[var(--se-accent)]" aria-hidden="true" />
            <span>{t.emergency.locationTitle}</span>
          </h2>

          <button
            type="button"
            onClick={() => void detectEmergencyLocation()}
            disabled={emergencyAlert.location.status === 'detecting'}
            className="se-btn se-btn-primary se-btn-target inline-flex items-center gap-2 rounded-xl bg-[var(--se-accent)] px-4 py-2 text-sm font-bold text-[var(--se-accent-text)] hover:bg-[var(--se-accent-hover)] disabled:opacity-60"
          >
            {emergencyAlert.location.status === 'detecting' ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
            )}
            <span>
              {emergencyAlert.location.status === 'detected'
                ? t.emergency.refreshLocationBtn
                : t.emergency.detectLocationBtn}
            </span>
          </button>
        </div>

        {/* Detected GPS Output */}
        {emergencyAlert.location.status === 'detected' &&
          typeof emergencyAlert.location.latitude === 'number' &&
          typeof emergencyAlert.location.longitude === 'number' && (
            <div className="rounded-2xl border border-emerald-300 bg-[var(--se-success-soft)] p-4 space-y-2">
              <p className="text-sm font-extrabold text-[var(--se-success)]">
                {t.emergency.locationDetected}
              </p>
              <p className="text-base font-bold text-[var(--se-text)]">
                {t.emergency.coordinatesLabel}:{' '}
                <span>
                  {emergencyAlert.location.latitude.toFixed(6)},{' '}
                  {emergencyAlert.location.longitude.toFixed(6)}
                </span>
              </p>
              {typeof emergencyAlert.location.accuracy === 'number' && (
                <p className="text-xs font-semibold text-[var(--se-text-muted)]">
                  {t.emergency.accuracyLabel}: ±
                  {Math.round(emergencyAlert.location.accuracy)} m
                </p>
              )}
              {emergencyAlert.location.mapsUrl && (
                <a
                  href={emergencyAlert.location.mapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="se-btn se-btn-target mt-2 inline-flex items-center gap-2 rounded-xl border border-emerald-500 bg-white px-4 py-2 text-sm font-bold text-emerald-900 hover:bg-emerald-50"
                >
                  <ExternalLink className="h-4 w-4" aria-hidden="true" />
                  <span>{t.emergency.openMapsBtn}</span>
                </a>
              )}
            </div>
          )}

        <EmergencyMap location={emergencyAlert.location} isOnline={isOnline} />

        {/* Manual Location Display */}
        {emergencyAlert.location.status === 'manual' &&
          emergencyAlert.location.manualAddress && (
            <div className="rounded-2xl border border-blue-300 bg-[var(--se-surface-soft)] p-4 space-y-2">
              <p className="text-sm font-extrabold text-[var(--se-accent)]">
                {t.emergency.locationManual}
              </p>
              <p className="text-base font-bold text-[var(--se-text)]">
                {emergencyAlert.location.manualAddress}
              </p>
              {emergencyAlert.location.mapsUrl && (
                <a
                  href={emergencyAlert.location.mapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="se-btn se-btn-target mt-1 inline-flex items-center gap-2 rounded-xl border border-[var(--se-border)] bg-white px-4 py-2 text-sm font-bold text-[var(--se-accent)] hover:bg-blue-50"
                >
                  <ExternalLink className="h-4 w-4" aria-hidden="true" />
                  <span>{t.emergency.openMapsBtn}</span>
                </a>
              )}
            </div>
          )}

        {/* Denied / Unavailable Notice */}
        {(emergencyAlert.location.status === 'denied' ||
          emergencyAlert.location.status === 'unavailable') && (
          <p
            role="alert"
            className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-950"
          >
            {emergencyAlert.location.status === 'denied'
              ? t.emergency.locationDenied
              : t.emergency.locationUnavailable}
          </p>
        )}

        {/* Manual Entry Form (prominent when denied/unavailable, always available) */}
        <form
          onSubmit={handleSaveManualLocation}
          className={`space-y-3 rounded-2xl border p-4 ${
            needsManualLocation
              ? 'border-amber-300 bg-amber-50/40'
              : 'border-[var(--se-border)] bg-[var(--se-surface-soft)]'
          }`}
        >
          <label
            htmlFor="manual-emergency-location"
            className="block text-sm font-bold text-[var(--se-text)]"
          >
            {t.emergency.manualLocationLabel}
          </label>
          <input
            id="manual-emergency-location"
            type="text"
            value={manualInput}
            onChange={(e) => setManualInput(e.target.value)}
            placeholder={t.emergency.manualLocationPlaceholder}
            className="w-full rounded-xl border border-[var(--se-border)] bg-[var(--se-surface)] px-4 py-3 text-base text-[var(--se-text)]"
          />
          <div className="flex flex-wrap gap-2.5">
            <button
              type="submit"
              className="se-btn se-btn-target rounded-xl border border-[var(--se-border)] bg-[var(--se-surface)] px-4 py-2 text-sm font-bold text-[var(--se-text)] hover:bg-[var(--se-surface-soft)]"
            >
              {t.emergency.saveManualLocationBtn}
            </button>
            {emergencyAlert.status !== 'idle' && (
              <button
                type="button"
                onClick={() => void handleManualLocationAndNotify()}
                disabled={!manualInput.trim()}
                className="se-btn se-btn-primary se-btn-target inline-flex items-center gap-2 rounded-xl bg-[var(--se-accent)] px-4 py-2 text-sm font-bold text-[var(--se-accent-text)] disabled:opacity-50"
              >
                <Send className="h-4 w-4" aria-hidden="true" />
                <span>{t.emergency.sendUpdatedLocationBtn}</span>
              </button>
            )}
          </div>
        </form>
      </section>

      {/* SMS Backend Status & Message Preview */}
      <section
        aria-labelledby="notification-status-heading"
        className="se-card rounded-3xl border border-[var(--se-border)] bg-[var(--se-surface)] p-5 shadow-xs space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2
            id="notification-status-heading"
            className="flex items-center gap-2 text-lg font-extrabold text-[var(--se-text)]"
          >
            <Send className="h-5 w-5 text-[var(--se-accent)]" aria-hidden="true" />
            <span>{t.emergency.notificationsTitle}</span>
          </h2>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void handleCopyMessage()}
              className="se-btn se-btn-target inline-flex items-center gap-1.5 rounded-xl border border-[var(--se-border)] bg-[var(--se-surface)] px-3.5 py-2 text-sm font-bold text-[var(--se-text)] hover:bg-[var(--se-surface-soft)]"
            >
              <Copy className="h-4 w-4" aria-hidden="true" />
              <span>{t.emergency.copyMessageBtn}</span>
            </button>

            {registeredCaregivers.length > 0 && (
              <button
                type="button"
                onClick={() => void retryEmergencyNotifications()}
                disabled={emergencyAlert.status === 'notifying'}
                className="se-btn se-btn-primary se-btn-target inline-flex items-center gap-1.5 rounded-xl bg-[var(--se-accent)] px-4 py-2 text-sm font-bold text-[var(--se-accent-text)] hover:bg-[var(--se-accent-hover)] disabled:opacity-60"
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                <span>{t.emergency.retryNotificationsBtn}</span>
              </button>
            )}
          </div>
        </div>

        <div
          className={`rounded-2xl border px-4 py-3 text-sm font-semibold ${
            !isOnline
              ? 'border-amber-300 bg-amber-50 text-amber-950'
              : smsServiceStatus.configured
                ? 'border-emerald-300 bg-[var(--se-success-soft)] text-[var(--se-success)]'
                : 'border-amber-300 bg-amber-50 text-amber-950'
          }`}
        >
          {!isOnline
            ? t.emergency.serviceOffline
            : !smsServiceStatus.checked
              ? t.emergency.serviceChecking
              : smsServiceStatus.configured
                ? t.emergency.serviceConfigured
                : t.emergency.serviceNotConfigured}
        </div>

        {emergencyAlert.lastError && (
          <p
            role="alert"
            className="rounded-xl border border-red-300 bg-[var(--se-danger-soft)] px-4 py-2.5 text-sm font-semibold text-red-900"
          >
            {emergencyAlert.lastError}
          </p>
        )}

        {emergencyAlert.channelResults && (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-[var(--se-border)] bg-[var(--se-surface-soft)] p-3 text-xs">
              <p className="font-bold text-[var(--se-text)]">Telegram</p>
              <p className="mt-1 text-[var(--se-text-muted)]">
                {emergencyAlert.channelResults.telegram.length > 0
                  ? emergencyAlert.channelResults.telegram.map((r) => `Slot ${r.slot}: ${r.status}`).join(' · ')
                  : 'No recipients'}
              </p>
            </div>
            <div className="rounded-xl border border-[var(--se-border)] bg-[var(--se-surface-soft)] p-3 text-xs">
              <p className="font-bold text-[var(--se-text)]">Email</p>
              <p className="mt-1 text-[var(--se-text-muted)]">
                {emergencyAlert.channelResults.email.length > 0
                  ? emergencyAlert.channelResults.email.map((r) => `Slot ${r.slot}: ${r.status}`).join(' · ')
                  : 'No recipients'}
              </p>
            </div>
            <div className="rounded-xl border border-[var(--se-border)] bg-[var(--se-surface-soft)] p-3 text-xs">
              <p className="font-bold text-[var(--se-text)]">Push Notification</p>
              <p className="mt-1 text-[var(--se-text-muted)]">
                {emergencyAlert.channelResults.fcm.length > 0
                  ? emergencyAlert.channelResults.fcm.map((r) => `Slot ${r.slot}: ${r.status}`).join(' · ')
                  : 'No recipients'}
              </p>
            </div>
            <div className="rounded-xl border border-[var(--se-border)] bg-[var(--se-surface-soft)] p-3 text-xs">
              <p className="font-bold text-[var(--se-text)]">SMS</p>
              <p className="mt-1 text-[var(--se-text-muted)]">
                {emergencyAlert.channelResults.sms.length > 0
                  ? emergencyAlert.channelResults.sms.map((r) => `Slot ${r.slot}: ${r.status}`).join(' · ')
                  : 'Unavailable'}
              </p>
            </div>
          </div>
        )}

        <div className="rounded-2xl border border-[var(--se-border)] bg-[var(--se-surface-soft)] p-3.5">
          <p className="mb-1.5 text-xs font-bold uppercase tracking-wide text-[var(--se-text-muted)]">
            {t.emergency.messagePreviewTitle}
          </p>
          <pre className="whitespace-pre-wrap break-words font-sans text-sm text-[var(--se-text)]">
            {previewMessage}
          </pre>
        </div>
      </section>

      {/* 4 Caregivers Cards + Calling Controls */}
      <section
        aria-labelledby="caregivers-call-panel-heading"
        className="se-card rounded-3xl border border-[var(--se-border)] bg-[var(--se-surface)] p-5 shadow-xs space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2
            id="caregivers-call-panel-heading"
            className="flex items-center gap-2 text-lg font-extrabold text-[var(--se-text)]"
          >
            <Users className="h-5 w-5 text-[var(--se-accent)]" aria-hidden="true" />
            <span>{t.emergency.networkTitle}</span>
          </h2>

          {registeredCaregivers.length > 0 && (
            <button
              type="button"
              onClick={startCallAllQueue}
              className="se-btn se-btn-target inline-flex items-center gap-2 rounded-xl bg-[var(--se-danger)] px-5 py-2.5 text-sm font-extrabold text-white shadow-xs hover:bg-[var(--se-danger-hover)]"
            >
              <PhoneCall className="h-5 w-5" aria-hidden="true" />
              <span>{t.emergency.callAllBtn}</span>
            </button>
          )}
        </div>

        {/* Guided Sequential Call All Caregivers Helper */}
        {currentQueueCaregiver && activeQueueIndex !== null && (
          <div
            role="region"
            aria-label={t.emergency.callQueueTitle}
            className="rounded-2xl border-2 border-red-400 bg-[var(--se-danger-soft)] p-4 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-base font-extrabold text-red-950">
                {t.emergency.callQueueTitle}
              </p>
              <span className="rounded-full bg-white px-3 py-1 text-xs font-extrabold text-red-900 border border-red-300">
                {t.emergency.callQueueStepLabel} {activeQueueIndex + 1} /{' '}
                {registeredCaregivers.length}
              </span>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-lg font-extrabold text-red-950">
                  {t.emergency.caregiverSlot} {currentQueueCaregiver.slot}:{' '}
                  {currentQueueCaregiver.name ||
                    `${t.emergency.caregiverSlot} ${currentQueueCaregiver.slot}`}
                </p>
                <p className="text-sm font-bold text-red-900">
                  {currentQueueCaregiver.phone}
                </p>
              </div>

              <a
                href={buildTelUrl(currentQueueCaregiver.phone)}
                onClick={() =>
                  markCaregiverDialerOpened(currentQueueCaregiver.slot)
                }
                className="se-btn se-btn-target inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--se-danger)] px-6 py-3 text-base font-extrabold text-white hover:bg-[var(--se-danger-hover)]"
              >
                <Phone className="h-5 w-5" aria-hidden="true" />
                <span>
                  {t.emergency.callCaregiverBtn} {currentQueueCaregiver.slot}
                </span>
              </a>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={activeQueueIndex === 0}
                onClick={() => setCallAllQueueIndex(activeQueueIndex - 1)}
                className="se-btn se-btn-target inline-flex items-center gap-1 rounded-xl border border-red-300 bg-white px-4 py-2 text-sm font-bold text-red-950 disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                <span>{t.emergency.callQueuePrevBtn}</span>
              </button>
              <button
                type="button"
                disabled={activeQueueIndex >= registeredCaregivers.length - 1}
                onClick={() => setCallAllQueueIndex(activeQueueIndex + 1)}
                className="se-btn se-btn-target inline-flex items-center gap-1 rounded-xl border border-red-300 bg-white px-4 py-2 text-sm font-bold text-red-950 disabled:opacity-40"
              >
                <span>{t.emergency.callQueueNextBtn}</span>
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => setCallAllQueueIndex(null)}
                className="se-btn se-btn-target rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-bold text-slate-900"
              >
                {t.emergency.callQueueDoneBtn}
              </button>
            </div>
          </div>
        )}

        {registeredCaregivers.length === 0 && (
          <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm font-semibold text-amber-950 space-y-2">
            <p>{t.emergency.noCaregiversConfigured}</p>
            <button
              type="button"
              onClick={() => setShowContactEditor(true)}
              className="se-btn se-btn-primary se-btn-target rounded-xl bg-[var(--se-accent)] px-4 py-2 text-sm font-bold text-[var(--se-accent-text)]"
            >
              {t.emergency.manageContactsBtn}
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {emergencyNetwork.caregivers.map((cg) => {
            const notif = emergencyAlert.notifications.find(
              (n) => n.slot === cg.slot,
            );
            const notifStatus: NotificationStatus =
              notif?.status ?? (cg.phone.trim() ? 'idle' : 'skipped');
            const callStatus = emergencyAlert.callStatuses[cg.slot];
            const telUrl = buildTelUrl(cg.phone);
            const smsUrl = buildSmsShareUrl(cg.phone, previewMessage);
            const hasPhone = Boolean(cg.phone.trim() && telUrl);

            return (
              <article
                key={cg.slot}
                className={`se-card flex flex-col justify-between gap-4 rounded-2xl border-2 p-4 ${
                  hasPhone
                    ? 'border-[var(--se-border)] bg-[var(--se-surface)]'
                    : 'border-dashed border-[var(--se-border)] bg-[var(--se-surface-soft)]'
                }`}
              >
                <div className="space-y-2">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wide text-[var(--se-text-muted)]">
                        {t.emergency.caregiverSlot} {cg.slot}
                      </p>
                      <h3 className="text-lg font-extrabold text-[var(--se-text)]">
                        {cg.name.trim() || `${t.emergency.caregiverSlot} ${cg.slot}`}
                      </h3>
                      <p className="text-sm font-bold text-[var(--se-text-muted)]">
                        {cg.phone.trim() || t.emergency.noRegisteredPhone}
                      </p>
                    </div>

                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-extrabold ${getNotifBadgeStyle(notifStatus)}`}
                    >
                      {getNotifLabel(notifStatus)}
                    </span>
                  </div>

                  {notif?.providerMessageId && (
                    <p className="text-xs text-[var(--se-success)]">
                      ID: {notif.providerMessageId}
                    </p>
                  )}
                  {notif?.error && notif.status !== 'skipped' && (
                    <p className="text-xs text-[var(--se-text-muted)]">
                      {notif.error}
                    </p>
                  )}

                  {hasPhone && (
                    <p className="text-xs font-semibold text-[var(--se-text-muted)]">
                      {callStatus === 'dialer-opened'
                        ? t.emergency.callStatusDialerOpened
                        : t.emergency.callStatusNotCalled}
                    </p>
                  )}
                </div>

                {hasPhone ? (
                  <div className="flex flex-wrap gap-2">
                    <a
                      href={telUrl}
                      onClick={() => markCaregiverDialerOpened(cg.slot)}
                      aria-label={`${t.emergency.callCaregiverBtn} ${cg.slot}: ${cg.name || cg.phone}`}
                      className="se-btn se-btn-target inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-[var(--se-danger)] px-4 py-3 text-sm font-extrabold text-white hover:bg-[var(--se-danger-hover)]"
                    >
                      <Phone className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>{t.emergency.callCaregiverBtn}</span>
                    </a>

                    {smsUrl && (
                      <a
                        href={smsUrl}
                        aria-label={`${t.emergency.openSmsAppBtn}: ${t.emergency.caregiverSlot} ${cg.slot}`}
                        className="se-btn se-btn-target inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--se-border)] bg-[var(--se-surface-soft)] px-4 py-3 text-sm font-bold text-[var(--se-text)] hover:bg-blue-100"
                      >
                        <MessageSquare
                          className="h-4 w-4 shrink-0"
                          aria-hidden="true"
                        />
                        <span>{t.emergency.openSmsAppBtn}</span>
                      </a>
                    )}
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowContactEditor(true)}
                    className="se-btn se-btn-target rounded-xl border border-[var(--se-border)] bg-[var(--se-surface)] px-4 py-2 text-sm font-bold text-[var(--se-text)]"
                  >
                    {t.emergency.manageContactsBtn}
                  </button>
                )}
              </article>
            );
          })}
        </div>
      </section>

      {/* Honest Disclaimer Notice */}
      <p className="rounded-2xl border border-[var(--se-border)] bg-[var(--se-surface-soft)] p-4 text-xs text-[var(--se-text-muted)] space-y-1">
        <span className="block">{t.emergency.honestyNotice}</span>
        <span className="block">{t.emergency.noAutoCallNotice}</span>
      </p>
    </div>
  );
}
