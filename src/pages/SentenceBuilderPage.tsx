import {
  ArrowLeft,
  ArrowRight,
  BookmarkPlus,
  Eraser,
  Square,
  Volume2,
  X,
} from 'lucide-react';
import { useRef } from 'react';
import { useApp } from '../context/useApp';
import { QUICK_BUILDER_WORDS, type QuickWordToken } from '../services/sentence';

export function SentenceBuilderPage() {
  const tokenCounterRef = useRef(0);
  const {
    t,
    preferences,
    sentenceTokens,
    sentenceText,
    addSentenceToken,
    removeSentenceTokenAt,
    moveSentenceToken,
    setManualSentenceText,
    clearSentenceTokens,
    addPhrase,
    speakCommunication,
    showToast,
    speech,
  } = useApp();

  const handleAddQuickWord = (word: QuickWordToken) => {
    tokenCounterRef.current += 1;
    addSentenceToken({
      id: `${word.id}-${tokenCounterRef.current}`,
      key: word.key,
      label: word.label,
      labelTe: word.labelTe,
    });
  };

  const handleSpeak = () => {
    const text = sentenceText.trim();
    if (!text) {
      showToast(t.builder.emptySpeakError, 'error');
      return;
    }
    speakCommunication(text);
  };

  const handleSave = async () => {
    const text = sentenceText.trim();
    if (!text) {
      showToast(t.builder.emptySpeakError, 'error');
      return;
    }
    await addPhrase(text, 'daily', false);
    showToast(t.builder.savedSuccess, 'success');
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-[var(--se-text)] sm:text-3xl">
          {t.builder.title}
        </h1>
        <p className="mt-1 text-base text-[var(--se-text-muted)]">{t.builder.subtitle}</p>
      </div>

      {/* Selected Tokens with Reordering */}
      <section
        aria-labelledby="selected-tokens-heading"
        className="se-card rounded-3xl border border-[var(--se-border)] bg-[var(--se-surface)] p-5 shadow-xs space-y-3"
      >
        <div className="flex items-center justify-between gap-2">
          <h2 id="selected-tokens-heading" className="text-base font-bold text-[var(--se-text)]">
            {t.builder.selectedTokens}
          </h2>
          {sentenceTokens.length > 0 && (
            <button
              type="button"
              onClick={clearSentenceTokens}
              className="se-btn inline-flex items-center gap-1.5 rounded-xl border border-[var(--se-border)] bg-[var(--se-surface)] px-3 py-1.5 text-sm font-semibold text-[var(--se-text)] hover:bg-[var(--se-surface-soft)]"
            >
              <Eraser className="h-4 w-4" aria-hidden="true" />
              <span>{t.builder.clearBtn}</span>
            </button>
          )}
        </div>

        {sentenceTokens.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-[var(--se-border)] bg-[var(--se-surface-soft)] p-4 text-sm text-[var(--se-text-muted)]">
            {t.builder.noTokens}
          </p>
        ) : (
          <ul className="flex flex-wrap gap-2">
            {sentenceTokens.map((token, idx) => {
              const display =
                preferences.language === 'te' && token.labelTe
                  ? token.labelTe
                  : token.label;
              return (
                <li
                  key={`${token.id}-${idx}`}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--se-border)] bg-[var(--se-surface-soft)] px-3 py-2 font-bold text-[var(--se-text)]"
                >
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => moveSentenceToken(idx, idx - 1)}
                    aria-label={`${t.builder.moveEarlier}: ${display}`}
                    className="rounded-lg p-1 text-[var(--se-accent)] hover:bg-blue-200 disabled:opacity-30"
                  >
                    <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <span>{display}</span>
                  <button
                    type="button"
                    disabled={idx === sentenceTokens.length - 1}
                    onClick={() => moveSentenceToken(idx, idx + 1)}
                    aria-label={`${t.builder.moveLater}: ${display}`}
                    className="rounded-lg p-1 text-[var(--se-accent)] hover:bg-blue-200 disabled:opacity-30"
                  >
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => removeSentenceTokenAt(idx)}
                    aria-label={`${t.builder.removeToken} ${display}`}
                    className="rounded-lg p-1 text-[var(--se-danger)] hover:bg-red-100"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Generated / Editable Sentence + Large SPEAK Button */}
      <section
        aria-labelledby="generated-sentence-heading"
        className="se-card rounded-3xl border-2 border-[var(--se-border)] bg-[var(--se-surface)] p-5 shadow-sm space-y-4"
      >
        <h2 id="generated-sentence-heading" className="text-lg font-bold text-[var(--se-text)]">
          {t.builder.generatedSentence}
        </h2>

        <div>
          <label
            htmlFor="sentence-editor"
            className="mb-1.5 block text-sm font-semibold text-[var(--se-text-muted)]"
          >
            {t.builder.editSentenceLabel}
          </label>
          <textarea
            id="sentence-editor"
            rows={2}
            value={sentenceText}
            onChange={(e) => setManualSentenceText(e.target.value)}
            placeholder={t.builder.editSentencePlaceholder}
            className="w-full rounded-2xl border-2 border-[var(--se-border)] bg-[var(--se-surface-soft)] p-4 text-xl font-bold text-[var(--se-text)] placeholder:text-slate-500"
          />
        </div>

        <div className="flex flex-col gap-3 sm:flex-row">
          {speech.isSpeaking ? (
            <button
              type="button"
              onClick={speech.stop}
              className="se-btn se-btn-target flex flex-1 items-center justify-center gap-3 rounded-2xl bg-[var(--se-danger)] px-6 py-4 text-xl font-extrabold text-white shadow-md hover:bg-[var(--se-danger-hover)]"
            >
              <Square className="h-6 w-6 fill-current" aria-hidden="true" />
              <span>{t.status.stopSpeaking}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleSpeak}
              className="se-btn se-btn-primary se-btn-target flex flex-1 items-center justify-center gap-3 rounded-2xl bg-[var(--se-accent)] px-6 py-4 text-xl font-extrabold text-[var(--se-accent-text)] shadow-md hover:bg-[var(--se-accent-hover)]"
            >
              <Volume2 className="h-7 w-7" aria-hidden="true" />
              <span>{t.builder.speakBtn}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => void handleSave()}
            className="se-btn se-btn-target inline-flex items-center justify-center gap-2 rounded-2xl border-2 border-[var(--se-success)] bg-[var(--se-success-soft)] px-5 py-4 text-base font-bold text-[var(--se-text)] hover:opacity-90"
          >
            <BookmarkPlus className="h-5 w-5" aria-hidden="true" />
            <span>{t.builder.saveBtn}</span>
          </button>

          <button
            type="button"
            onClick={clearSentenceTokens}
            className="se-btn se-btn-target inline-flex items-center justify-center gap-2 rounded-2xl border border-[var(--se-border)] bg-[var(--se-surface)] px-5 py-4 text-base font-bold text-[var(--se-text)] hover:bg-[var(--se-surface-soft)]"
          >
            <Eraser className="h-5 w-5" aria-hidden="true" />
            <span>{t.builder.clearBtn}</span>
          </button>
        </div>

        <p className="text-xs text-[var(--se-text-muted)]">{t.builder.templateNotice}</p>
      </section>

      {/* Quick Words Grid */}
      <section aria-labelledby="quick-words-heading" className="space-y-3">
        <h2 id="quick-words-heading" className="text-lg font-bold text-[var(--se-text)]">
          {t.builder.quickWordsTitle}
        </h2>
        <div className="flex flex-wrap gap-2.5">
          {QUICK_BUILDER_WORDS.map((word) => {
            const label = preferences.language === 'te' ? word.labelTe : word.label;
            return (
              <button
                key={word.id}
                type="button"
                onClick={() => handleAddQuickWord(word)}
                className="se-btn se-btn-target se-transition rounded-2xl border border-[var(--se-border)] bg-[var(--se-surface)] px-4 py-2.5 text-base font-bold text-[var(--se-text)] shadow-xs hover:bg-[var(--se-surface-soft)]"
              >
                {label}
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
