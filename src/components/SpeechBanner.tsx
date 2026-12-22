import { AlertCircle, Square, Volume2, X } from 'lucide-react';
import { SymbolIcon } from './SymbolIcon';
import { useApp } from '../context/useApp';

export function SpeechBanner() {
  const { speech, activeMessage, clearActiveMessage, t } = useApp();
  const { isSpeaking, speechIssue, lastSpokenText, speak, stop, dismissIssue } = speech;

  if (!isSpeaking && !speechIssue && !activeMessage) {
    return null;
  }

  return (
    <div className="space-y-3 mb-5" aria-live="polite">
      {activeMessage && (
        <div className="se-card flex flex-wrap items-center justify-between gap-3 rounded-3xl border-2 border-[var(--se-accent)] bg-[var(--se-surface)] px-5 py-4 text-[var(--se-text)] shadow-sm">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            {activeMessage.symbol ? (
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[var(--se-surface-soft)] text-[var(--se-accent)]">
                <SymbolIcon name={activeMessage.symbol} className="h-7 w-7" />
              </span>
            ) : (
              <Volume2 className="h-7 w-7 text-[var(--se-accent)] shrink-0" aria-hidden="true" />
            )}
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase tracking-wide text-[var(--se-text-muted)]">
                {isSpeaking ? t.status.speaking : t.board.activeMessageLabel}
              </p>
              <p className="text-xl font-extrabold text-[var(--se-text)] break-words">
                {activeMessage.text}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isSpeaking ? (
              <button
                type="button"
                onClick={stop}
                className="se-btn se-btn-target inline-flex items-center gap-2 rounded-xl bg-[var(--se-danger)] px-4 py-2 font-bold text-white hover:bg-[var(--se-danger-hover)]"
              >
                <Square className="h-4 w-4 fill-current" aria-hidden="true" />
                <span>{t.status.stopSpeaking}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => speak(activeMessage.text)}
                className="se-btn se-btn-primary se-btn-target inline-flex items-center gap-2 rounded-xl bg-[var(--se-accent)] px-4 py-2 font-bold text-[var(--se-accent-text)] hover:bg-[var(--se-accent-hover)]"
              >
                <Volume2 className="h-4 w-4" aria-hidden="true" />
                <span>{t.board.speakAgain}</span>
              </button>
            )}

            <button
              type="button"
              onClick={clearActiveMessage}
              aria-label={t.speech.dismiss}
              className="se-btn rounded-xl border border-[var(--se-border)] bg-[var(--se-surface)] p-2.5 text-[var(--se-text)] hover:bg-[var(--se-surface-soft)]"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {!activeMessage && isSpeaking && (
        <div className="se-card flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--se-border)] bg-[var(--se-surface-soft)] px-4 py-3 text-[var(--se-text)] shadow-sm">
          <div className="flex items-center gap-3">
            <Volume2 className="h-6 w-6 text-[var(--se-accent)] shrink-0" aria-hidden="true" />
            <div>
              <p className="font-bold text-sm">{t.status.speaking}</p>
              {lastSpokenText && (
                <p className="text-base font-medium text-[var(--se-text)]">{lastSpokenText}</p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={stop}
            className="se-btn se-btn-target inline-flex items-center gap-2 rounded-xl bg-[var(--se-danger)] px-4 py-2 font-semibold text-white hover:bg-[var(--se-danger-hover)]"
          >
            <Square className="h-4 w-4 fill-current" aria-hidden="true" />
            <span>{t.status.stopSpeaking}</span>
          </button>
        </div>
      )}

      {speechIssue && (
        <div
          role="alert"
          className="se-card rounded-2xl border-2 border-red-300 bg-[var(--se-danger-soft)] p-4 text-[var(--se-text)] shadow-sm"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <AlertCircle className="h-6 w-6 text-[var(--se-danger)] shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-1">
                <p className="font-bold text-red-900">
                  {speechIssue === 'unsupported'
                    ? t.speech.unavailableTitle
                    : speechIssue === 'no-telugu-voice'
                      ? t.speech.noTeluguVoice
                      : t.speech.errorSpeaking}
                </p>
                {speechIssue === 'unsupported' && (
                  <p className="text-sm text-red-900">{t.speech.unavailableDesc}</p>
                )}
                {lastSpokenText && (
                  <div className="mt-2 rounded-xl border border-red-200 bg-white px-4 py-3">
                    <span className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
                      {t.speech.showingTextFallback}
                    </span>
                    <p className="text-xl font-bold text-slate-950 mt-1">{lastSpokenText}</p>
                  </div>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={dismissIssue}
              aria-label={t.speech.dismiss}
              className="rounded-lg p-2 text-red-800 hover:bg-red-100"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
