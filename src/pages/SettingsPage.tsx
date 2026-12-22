import { KeyRound, RotateCcw, UserCog, Volume2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useApp } from '../context/useApp';
import type { ButtonSize, FontSize, Language } from '../types';

export function SettingsPage() {
  const {
    t,
    preferences,
    updatePreferences,
    resetAccessibilityDefaults,
    speech,
    showToast,
  } = useApp();

  const handleUpdate = async (patch: Parameters<typeof updatePreferences>[0]) => {
    await updatePreferences(patch);
    showToast(t.settings.savedNotice, 'success');
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-950 sm:text-3xl">
          {t.settings.title}
        </h1>
        <p className="mt-1 text-base text-slate-700">{t.settings.subtitle}</p>
      </div>

      {/* Display & Accessibility */}
      <section
        aria-labelledby="appearance-heading"
        className="se-card rounded-3xl border border-[var(--se-border)] bg-[var(--se-surface)] p-5 shadow-xs space-y-5"
      >
        <h2 id="appearance-heading" className="text-lg font-bold text-slate-950">
          {t.settings.appearanceTitle}
        </h2>

        {/* Font Size */}
        <div className="space-y-2">
          <span
            id="font-size-group-label"
            className="block text-sm font-semibold text-[var(--se-text-muted)]"
          >
            {t.settings.fontSizeLabel}
          </span>
          <div
            role="group"
            aria-labelledby="font-size-group-label"
            className="grid grid-cols-3 gap-2.5"
          >
            {(['normal', 'large', 'xlarge'] as FontSize[]).map((size) => {
              const label =
                size === 'normal'
                  ? t.settings.fontNormal
                  : size === 'large'
                    ? t.settings.fontLarge
                    : t.settings.fontXLarge;
              const active = preferences.fontSize === size;
              return (
                <button
                  key={size}
                  type="button"
                  onClick={() => void handleUpdate({ fontSize: size })}
                  aria-label={`${t.settings.fontSizeLabel}: ${label}`}
                  aria-pressed={active}
                  className={`se-btn se-btn-target rounded-xl border-2 px-3 py-2.5 font-bold ${
                    active
                      ? 'se-btn-primary border-[var(--se-accent)] bg-[var(--se-accent)] text-[var(--se-accent-text)]'
                      : 'border-[var(--se-border)] bg-[var(--se-surface)] text-[var(--se-text)] hover:bg-[var(--se-surface-soft)]'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Button Size */}
        <div className="space-y-2">
          <span
            id="button-size-group-label"
            className="block text-sm font-semibold text-[var(--se-text-muted)]"
          >
            {t.settings.buttonSizeLabel}
          </span>
          <div
            role="group"
            aria-labelledby="button-size-group-label"
            className="grid grid-cols-3 gap-2.5"
          >
            {(['normal', 'large', 'xlarge'] as ButtonSize[]).map((size) => {
              const label =
                size === 'normal'
                  ? t.settings.buttonNormal
                  : size === 'large'
                    ? t.settings.buttonLarge
                    : t.settings.buttonXLarge;
              const active = preferences.buttonSize === size;
              return (
                <button
                  key={size}
                  type="button"
                  onClick={() => void handleUpdate({ buttonSize: size })}
                  aria-label={`${t.settings.buttonSizeLabel}: ${label}`}
                  aria-pressed={active}
                  className={`se-btn se-btn-target rounded-xl border-2 px-3 py-2.5 font-bold ${
                    active
                      ? 'se-btn-primary border-[var(--se-accent)] bg-[var(--se-accent)] text-[var(--se-accent-text)]'
                      : 'border-[var(--se-border)] bg-[var(--se-surface)] text-[var(--se-text)] hover:bg-[var(--se-surface-soft)]'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        {/* High Contrast */}
        <div className="flex items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-slate-50 p-4">
          <div>
            <label
              htmlFor="setting-high-contrast"
              className="block font-bold text-slate-950"
            >
              {t.settings.highContrastLabel}
            </label>
            <p className="text-sm text-slate-700">{t.settings.highContrastDesc}</p>
          </div>
          <input
            id="setting-high-contrast"
            type="checkbox"
            checked={preferences.highContrast}
            onChange={(e) => void handleUpdate({ highContrast: e.target.checked })}
            className="h-6 w-6 accent-blue-600 shrink-0"
          />
        </div>

        {/* Reduced Motion */}
        <div className="flex items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-slate-50 p-4">
          <div>
            <label
              htmlFor="setting-reduced-motion"
              className="block font-bold text-slate-950"
            >
              {t.settings.reducedMotionLabel}
            </label>
            <p className="text-sm text-slate-700">{t.settings.reducedMotionDesc}</p>
          </div>
          <input
            id="setting-reduced-motion"
            type="checkbox"
            checked={preferences.reducedMotion}
            onChange={(e) => void handleUpdate({ reducedMotion: e.target.checked })}
            className="h-6 w-6 accent-blue-600 shrink-0"
          />
        </div>
      </section>

      {/* Language & Speech */}
      <section
        aria-labelledby="language-speech-heading"
        className="se-card rounded-3xl border border-[var(--se-border)] bg-[var(--se-surface)] p-5 shadow-xs space-y-5"
      >
        <h2 id="language-speech-heading" className="text-lg font-bold text-slate-950">
          {t.settings.languageSpeechTitle}
        </h2>

        {/* Language */}
        <div className="space-y-2">
          <span className="block text-sm font-semibold text-slate-800">
            {t.settings.languageLabel}
          </span>
          <div className="grid grid-cols-2 gap-3">
            {(['en', 'te'] as Language[]).map((lang) => (
              <button
                key={lang}
                type="button"
                onClick={() => void handleUpdate({ language: lang })}
                aria-pressed={preferences.language === lang}
                className={`se-btn se-btn-target rounded-xl border-2 px-4 py-3 font-bold ${
                  preferences.language === lang
                    ? 'se-btn-primary border-[var(--se-accent)] bg-[var(--se-accent)] text-[var(--se-accent-text)]'
                    : 'border-[var(--se-border)] bg-[var(--se-surface)] text-[var(--se-text)] hover:bg-[var(--se-surface-soft)]'
                }`}
              >
                {lang === 'en' ? t.status.english : t.status.telugu}
              </button>
            ))}
          </div>
        </div>

        {/* Voice Selection */}
        <div>
          <label
            htmlFor="setting-voice"
            className="mb-1.5 block text-sm font-semibold text-slate-800"
          >
            {t.settings.voiceLabel}
          </label>
          <select
            id="setting-voice"
            value={preferences.selectedVoice}
            onChange={(e) => void handleUpdate({ selectedVoice: e.target.value })}
            className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-base text-slate-950"
          >
            <option value="">{t.settings.voiceAuto}</option>
            {speech.voices.map((voice) => (
              <option key={voice.voiceURI} value={voice.voiceURI}>
                {voice.name} ({voice.lang})
              </option>
            ))}
          </select>
          {speech.voices.length === 0 && (
            <p className="mt-1.5 text-xs text-amber-800">{t.settings.noVoicesWarning}</p>
          )}
        </div>

        {/* Speech Rate */}
        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label
              htmlFor="setting-speech-rate"
              className="text-sm font-semibold text-slate-800"
            >
              {t.settings.speechRateLabel}
            </label>
            <span className="font-bold text-blue-700">
              {preferences.speechRate.toFixed(1)}x
            </span>
          </div>
          <input
            id="setting-speech-rate"
            type="range"
            min="0.6"
            max="1.6"
            step="0.1"
            value={preferences.speechRate}
            onChange={(e) =>
              void updatePreferences({ speechRate: Number.parseFloat(e.target.value) })
            }
            className="w-full accent-blue-600"
          />
        </div>

        <button
          type="button"
          onClick={() => speech.speak(t.settings.testSpeechPhrase)}
          className="se-btn se-btn-primary se-btn-target inline-flex items-center gap-2 rounded-xl bg-[var(--se-accent)] px-5 py-3 font-bold text-[var(--se-accent-text)] hover:bg-[var(--se-accent-hover)]"
        >
          <Volume2 className="h-5 w-5" aria-hidden="true" />
          <span>{t.settings.testSpeechBtn}</span>
        </button>
      </section>

      {/* Secondary Actions */}
      <div className="flex flex-wrap gap-3">
        <Link
          to="/admin/integrations"
          className="se-btn se-btn-primary se-btn-target inline-flex items-center gap-2 rounded-xl bg-[var(--se-accent)] px-5 py-3 font-bold text-[var(--se-accent-text)] hover:bg-[var(--se-accent-hover)]"
        >
          <KeyRound className="h-5 w-5" aria-hidden="true" />
          <span>SpeakEase API &amp; Integration Manager</span>
        </Link>

        <Link
          to="/setup"
          className="se-btn se-btn-target inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-3 font-bold text-slate-900 hover:bg-slate-50"
        >
          <UserCog className="h-5 w-5" aria-hidden="true" />
          <span>{t.settings.revisitSetupBtn}</span>
        </Link>

        <button
          type="button"
          onClick={() => {
            void resetAccessibilityDefaults();
            showToast(t.settings.savedNotice, 'info');
          }}
          className="se-btn se-btn-target inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-3 font-bold text-slate-900 hover:bg-slate-50"
        >
          <RotateCcw className="h-5 w-5" aria-hidden="true" />
          <span>{t.settings.resetDefaultsBtn}</span>
        </button>
      </div>
    </div>
  );
}
