import {
  AlertTriangle,
  ExternalLink,
  Loader2,
  MapPin,
  Phone,
  Square,
  Volume2,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  getLocalizedItemLabel,
  getLocalizedItemPhrase,
  useApp,
} from '../context/useApp';
import { buildTelUrl } from '../services/emergency';
import { SymbolIcon } from './SymbolIcon';

export function EmergencyModal() {
  const {
    emergencyOpen,
    setEmergencyOpen,
    allBoardItems,
    preferences,
    t,
    speech,
    emergencyNetwork,
    emergencyAlert,
    triggerEmergencyWorkflow,
    markCaregiverDialerOpened,
  } = useApp();
  const navigate = useNavigate();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [activeMessage, setActiveMessage] = useState<string>('');

  const emergencyItems = allBoardItems.filter((item) => item.category === 'emergency');
  const registeredCaregivers = emergencyNetwork.caregivers.filter(
    (c) => c.phone.trim().length > 0,
  );

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (emergencyOpen && !dialog.open) {
      dialog.showModal();
    } else if (!emergencyOpen && dialog.open) {
      dialog.close();
    }
  }, [emergencyOpen]);

  const handleClose = () => {
    speech.stop();
    setActiveMessage('');
    setEmergencyOpen(false);
  };

  const handleOpenDashboard = () => {
    setEmergencyOpen(false);
    navigate('/emergency');
  };

  const handleTriggerEmergency = (item: {
    id: string;
    label: string;
    phrase: string;
  }) => {
    setActiveMessage(item.phrase);
    speech.speak(item.phrase);
    void triggerEmergencyWorkflow(item);
  };

  const sentCount = emergencyAlert.notifications.filter(
    (n) => n.status === 'sent',
  ).length;

  return (
    <dialog
      ref={dialogRef}
      onClose={handleClose}
      aria-labelledby="emergency-modal-title"
      className="m-auto w-[min(94vw,44rem)] max-h-[90vh] overflow-y-auto rounded-3xl border-2 border-red-400 bg-[var(--se-surface)] p-6 text-[var(--se-text)] shadow-2xl"
    >
      <div className="flex items-start justify-between gap-4 border-b border-red-200 pb-4">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-red-100 text-red-700 shrink-0">
            <AlertTriangle className="h-7 w-7" aria-hidden="true" />
          </div>
          <div>
            <h1 id="emergency-modal-title" className="text-2xl font-bold text-red-800">
              {t.emergency.modalTitle}
            </h1>
            <p className="text-sm text-[var(--se-text-muted)]">{t.emergency.modalSubtitle}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleClose}
          className="se-btn se-btn-target inline-flex items-center gap-1 rounded-xl border border-[var(--se-border)] bg-[var(--se-surface)] px-3 py-2 font-semibold text-[var(--se-text)] hover:bg-slate-100"
        >
          <X className="h-5 w-5" aria-hidden="true" />
          <span>{t.emergency.closeBtn}</span>
        </button>
      </div>

      {activeMessage && (
        <div
          aria-live="assertive"
          className="mt-4 flex flex-col items-center gap-3 rounded-2xl border-2 border-red-500 bg-[var(--se-danger-soft)] p-4 text-center"
        >
          <p className="text-2xl font-extrabold text-red-900">{activeMessage}</p>
          {speech.isSpeaking && (
            <button
              type="button"
              onClick={speech.stop}
              className="se-btn se-btn-target inline-flex items-center gap-2 rounded-xl bg-[var(--se-danger)] px-4 py-2 text-sm font-bold text-white hover:bg-[var(--se-danger-hover)]"
            >
              <Square className="h-4 w-4 fill-current" aria-hidden="true" />
              <span>{t.status.stopSpeaking}</span>
            </button>
          )}
        </div>
      )}

      {emergencyAlert.status !== 'idle' && (
        <div className="mt-4 rounded-2xl border border-[var(--se-border)] bg-[var(--se-surface-soft)] p-3.5 space-y-2.5 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-extrabold text-[var(--se-text)]">
              {(emergencyAlert.status === 'locating' ||
                emergencyAlert.status === 'notifying') && (
                <Loader2 className="h-4 w-4 animate-spin text-[var(--se-accent)]" aria-hidden="true" />
              )}
              <span>
                {emergencyAlert.status === 'locating'
                  ? t.emergency.statusLocating
                  : emergencyAlert.status === 'notifying'
                    ? t.emergency.statusNotifying
                    : emergencyAlert.status === 'active'
                      ? `${t.emergency.statusActive} (${sentCount}/${registeredCaregivers.length})`
                      : emergencyAlert.status === 'partial'
                        ? `${t.emergency.statusPartial} (${sentCount}/${registeredCaregivers.length})`
                        : t.emergency.statusAttention}
              </span>
            </span>

            {emergencyAlert.location.mapsUrl && (
              <a
                href={emergencyAlert.location.mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-bold text-[var(--se-accent)] underline"
              >
                <MapPin className="h-4 w-4" aria-hidden="true" />
                <span>{t.emergency.openMapsBtn}</span>
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            )}
          </div>

          {emergencyAlert.lastError && (
            <p className="text-xs font-semibold text-red-900">
              {emergencyAlert.lastError}
            </p>
          )}

          {emergencyAlert.channelResults && (
            <div className="grid grid-cols-2 gap-2 pt-1 text-xs">
              <div className="rounded-lg border border-slate-200 bg-white p-2">
                <span className="font-bold">Telegram: </span>
                <span>
                  {emergencyAlert.channelResults.telegram.map((r) => `S${r.slot}:${r.status}`).join(', ') || 'none'}
                </span>
              </div>
              <div className="rounded-lg border border-slate-200 bg-white p-2">
                <span className="font-bold">Email: </span>
                <span>
                  {emergencyAlert.channelResults.email.map((r) => `S${r.slot}:${r.status}`).join(', ') || 'none'}
                </span>
              </div>
              <div className="rounded-lg border border-slate-200 bg-white p-2">
                <span className="font-bold">Push: </span>
                <span>
                  {emergencyAlert.channelResults.fcm.map((r) => `S${r.slot}:${r.status}`).join(', ') || 'none'}
                </span>
              </div>
              <div className="rounded-lg border border-slate-200 bg-white p-2">
                <span className="font-bold">SMS: </span>
                <span>
                  {emergencyAlert.channelResults.sms.map((r) => `S${r.slot}:${r.status}`).join(', ') || 'unavailable'}
                </span>
              </div>
            </div>
          )}

          {registeredCaregivers.length > 0 && (
            <div className="flex flex-wrap gap-2 pt-1">
              {registeredCaregivers.map((cg) => (
                <a
                  key={cg.slot}
                  href={buildTelUrl(cg.phone)}
                  onClick={() => markCaregiverDialerOpened(cg.slot)}
                  className="se-btn inline-flex items-center gap-1.5 rounded-xl bg-[var(--se-danger)] px-3 py-2 text-xs font-extrabold text-white hover:bg-[var(--se-danger-hover)]"
                >
                  <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {t.emergency.callCaregiverBtn} {cg.slot}
                    {cg.name ? `: ${cg.name}` : ''}
                  </span>
                </a>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
        {emergencyItems.map((item) => {
          const label = getLocalizedItemLabel(item, preferences.language);
          const phrase = getLocalizedItemPhrase(item, preferences.language);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleTriggerEmergency({ id: item.id, label, phrase })}
              className="se-btn se-card-target se-transition flex flex-col items-start justify-between gap-3 rounded-2xl border-2 border-red-300 bg-[var(--se-danger-soft)] text-left hover:bg-red-100"
            >
              <div className="flex w-full items-center justify-between gap-2">
                <span className="rounded-xl bg-white p-2.5 text-red-700 shadow-xs">
                  <SymbolIcon name={item.symbol} className="h-7 w-7" />
                </span>
                <Volume2 className="h-5 w-5 text-red-700" aria-hidden="true" />
              </div>
              <div>
                <span className="block text-lg font-bold text-red-950">{label}</span>
                <span className="mt-1 block text-sm text-red-900">{phrase}</span>
              </div>
            </button>
          );
        })}
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={handleOpenDashboard}
          className="se-btn se-btn-primary se-btn-target inline-flex items-center gap-2 rounded-xl bg-[var(--se-accent)] px-5 py-2.5 text-sm font-bold text-[var(--se-accent-text)] hover:bg-[var(--se-accent-hover)]"
        >
          <span>{t.emergency.openDashboardBtn}</span>
        </button>
        <span className="text-xs font-semibold text-[var(--se-text-muted)]">
          {registeredCaregivers.length} / 4 {t.emergency.registeredCountLabel}
        </span>
      </div>

      <p className="mt-4 rounded-xl border border-[var(--se-border)] bg-[var(--se-surface-soft)] p-3 text-xs text-[var(--se-text-muted)]">
        {t.emergency.noAutoCallNotice}
      </p>
    </dialog>
  );
}
