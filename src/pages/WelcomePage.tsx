import { Check, ShieldCheck, User, Users } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/useApp';
import type { FontSize, Language, UserMode } from '../types';

export function WelcomePage() {
  const { profile, preferences, t, updatePreferences, completeSetup } = useApp();
  const navigate = useNavigate();
  const [selectedMode, setSelectedMode] = useState<UserMode>(profile.userMode);

  const handleLanguageChange = (language: Language) => {
    void updatePreferences({ language });
  };

  const handleFontSizeChange = (fontSize: FontSize) => {
    void updatePreferences({ fontSize });
  };

  const handleContrastToggle = () => {
    void updatePreferences({ highContrast: !preferences.highContrast });
  };

  const handleContinue = async () => {
    await completeSetup(selectedMode);
    navigate('/home');
  };

  return (
    <div className="min-h-screen bg-[var(--se-bg)] px-4 py-8 text-[var(--se-text)]">
      <a
        href="#main-content"
        className="visually-hidden fixed top-2 left-2 z-50 rounded-xl bg-[var(--se-accent)] px-4 py-2 font-bold text-[var(--se-accent-text)] shadow-lg"
      >
        {t.skipToMain}
      </a>
      <main id="main-content" tabIndex={-1} className="mx-auto max-w-2xl space-y-6">
        {/* Branding */}
        <header className="text-center space-y-3">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-blue-600 shadow-md">
            <img src="/favicon.svg" alt="" className="h-12 w-12" />
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight text-slate-950 sm:text-4xl">
            {t.welcome.title}
          </h1>
          <p className="text-base font-semibold text-blue-700">{t.tagline}</p>
          <p className="text-base text-slate-700">{t.welcome.subtitle}</p>
        </header>

        {/* User Mode Selection */}
        <section
          aria-labelledby="mode-heading"
          className="se-card rounded-3xl border border-[var(--se-border)] bg-[var(--se-surface)] p-5 shadow-xs space-y-4"
        >
          <h2 id="mode-heading" className="text-lg font-bold text-slate-950">
            {t.welcome.modeQuestion}
          </h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => setSelectedMode('user')}
              aria-pressed={selectedMode === 'user'}
              className={`se-btn se-card-target se-transition flex flex-col items-start gap-2 rounded-2xl border-2 text-left ${
                selectedMode === 'user'
                  ? 'border-blue-600 bg-blue-50'
                  : 'border-slate-200 bg-white hover:border-blue-300'
              }`}
            >
              <div className="flex w-full items-center justify-between">
                <User className="h-6 w-6 text-blue-700" aria-hidden="true" />
                {selectedMode === 'user' && (
                  <Check className="h-5 w-5 text-blue-700" aria-hidden="true" />
                )}
              </div>
              <span className="text-lg font-bold text-slate-950">{t.welcome.modeUser}</span>
              <span className="text-sm text-slate-700">{t.welcome.modeUserDesc}</span>
            </button>

            <button
              type="button"
              onClick={() => setSelectedMode('caregiver')}
              aria-pressed={selectedMode === 'caregiver'}
              className={`se-btn se-card-target se-transition flex flex-col items-start gap-2 rounded-2xl border-2 text-left ${
                selectedMode === 'caregiver'
                  ? 'border-blue-600 bg-blue-50'
                  : 'border-slate-200 bg-white hover:border-blue-300'
              }`}
            >
              <div className="flex w-full items-center justify-between">
                <Users className="h-6 w-6 text-blue-700" aria-hidden="true" />
                {selectedMode === 'caregiver' && (
                  <Check className="h-5 w-5 text-blue-700" aria-hidden="true" />
                )}
              </div>
              <span className="text-lg font-bold text-slate-950">
                {t.welcome.modeCaregiver}
              </span>
              <span className="text-sm text-slate-700">{t.welcome.modeCaregiverDesc}</span>
            </button>
          </div>
        </section>

        {/* Language Selection */}
        <section
          aria-labelledby="lang-heading"
          className="se-card rounded-3xl border border-[var(--se-border)] bg-[var(--se-surface)] p-5 shadow-xs space-y-4"
        >
          <h2 id="lang-heading" className="text-lg font-bold text-slate-950">
            {t.welcome.languageQuestion}
          </h2>
          <div className="grid grid-cols-2 gap-3">
            {(['en', 'te'] as Language[]).map((lang) => {
              const active = preferences.language === lang;
              return (
                <button
                  key={lang}
                  type="button"
                  onClick={() => handleLanguageChange(lang)}
                  aria-pressed={active}
                  className={`se-btn se-btn-target se-transition flex items-center justify-center gap-2 rounded-2xl border-2 px-4 py-3 text-base font-bold ${
                    active
                      ? 'border-blue-600 bg-blue-600 text-white'
                      : 'border-slate-200 bg-white text-slate-900 hover:border-blue-300'
                  }`}
                >
                  <span>{lang === 'en' ? t.status.english : t.status.telugu}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Basic Accessibility Preferences */}
        <section
          aria-labelledby="a11y-heading"
          className="se-card rounded-3xl border border-[var(--se-border)] bg-[var(--se-surface)] p-5 shadow-xs space-y-4"
        >
          <h2 id="a11y-heading" className="text-lg font-bold text-slate-950">
            {t.welcome.accessibilityTitle}
          </h2>

          <div className="space-y-2">
            <span className="block text-sm font-semibold text-slate-800">
              {t.welcome.fontSizeLabel}
            </span>
            <div className="grid grid-cols-3 gap-2">
              {(['normal', 'large', 'xlarge'] as FontSize[]).map((size) => {
                const active = preferences.fontSize === size;
                const label =
                  size === 'normal'
                    ? t.settings.fontNormal
                    : size === 'large'
                      ? t.settings.fontLarge
                      : t.settings.fontXLarge;
                return (
                  <button
                    key={size}
                    type="button"
                    onClick={() => handleFontSizeChange(size)}
                    aria-pressed={active}
                    className={`se-btn se-btn-target rounded-xl border-2 px-3 py-2 text-sm font-bold ${
                      active
                        ? 'border-blue-600 bg-blue-50 text-blue-900'
                        : 'border-slate-200 bg-white text-slate-800 hover:border-blue-300'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3">
            <label htmlFor="welcome-contrast" className="font-semibold text-slate-900">
              {t.welcome.highContrastLabel}
            </label>
            <input
              id="welcome-contrast"
              type="checkbox"
              checked={preferences.highContrast}
              onChange={handleContrastToggle}
              className="h-6 w-6 accent-blue-600"
            />
          </div>
        </section>

        {/* Continue Action */}
        <div className="space-y-3">
          <button
            type="button"
            onClick={() => void handleContinue()}
            className="se-btn se-btn-primary se-btn-target w-full rounded-2xl bg-[var(--se-accent)] px-6 py-4 text-lg font-extrabold text-[var(--se-accent-text)] shadow-md hover:bg-[var(--se-accent-hover)]"
          >
            {t.welcome.continueBtn}
          </button>

          <p className="flex items-center justify-center gap-2 text-center text-xs text-slate-600">
            <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
            <span>{t.welcome.privacyNote}</span>
          </p>
        </div>
      </main>
    </div>
  );
}
