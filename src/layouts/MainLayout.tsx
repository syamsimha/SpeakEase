import {
  AlertTriangle,
  Bookmark,
  Home,
  MessageSquarePlus,
  Settings,
  Sliders,
  Star,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { NavLink, Outlet } from 'react-router-dom';
import { EmergencyModal } from '../components/EmergencyModal';
import { SpeechBanner } from '../components/SpeechBanner';
import { Toast } from '../components/Toast';
import { useApp } from '../context/useApp';

export function MainLayout() {
  const {
    t,
    isOnline,
    preferences,
    sentenceTokens,
    setEmergencyOpen,
    storageAvailable,
    updatePreferences,
  } = useApp();

  const toggleLanguage = () => {
    const nextLang = preferences.language === 'en' ? 'te' : 'en';
    void updatePreferences({ language: nextLang });
  };

  const navItems = [
    { to: '/home', label: t.nav.home, icon: Home },
    {
      to: '/builder',
      label: t.nav.builder,
      icon: MessageSquarePlus,
      badge: sentenceTokens.length > 0 ? sentenceTokens.length : undefined,
    },
    { to: '/favorites', label: t.nav.favorites, icon: Star },
    { to: '/phrases', label: t.nav.phrases, icon: Bookmark },
    { to: '/caregiver', label: t.nav.caregiver, icon: Sliders },
    { to: '/settings', label: t.nav.settings, icon: Settings },
  ];

  return (
    <div className="min-h-screen flex flex-col overflow-x-hidden bg-[var(--se-bg)] text-[var(--se-text)]">
      <a
        href="#main-content"
        className="visually-hidden fixed top-2 left-2 z-50 rounded-xl bg-blue-700 px-4 py-2 font-bold text-white shadow-lg"
      >
        {t.skipToMain}
      </a>

      <header className="sticky top-0 z-30 border-b border-[var(--se-border)] bg-[var(--se-surface)] shadow-xs">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <NavLink
              to="/home"
              className="flex items-center gap-2.5 rounded-xl px-1 py-1 text-left"
            >
              <img
                src="/favicon.svg"
                alt=""
                className="h-10 w-10 rounded-xl shrink-0"
              />
              <div>
                <span className="block text-xl font-extrabold tracking-tight text-slate-950">
                  {t.appName}
                </span>
                <span className="hidden text-xs font-medium text-slate-600 sm:block">
                  {t.tagline}
                </span>
              </div>
            </NavLink>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold ${
                isOnline
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : 'border-amber-300 bg-amber-50 text-amber-950'
              }`}
            >
              {isOnline ? (
                <Wifi className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{isOnline ? t.status.online : t.status.offline}</span>
            </span>

            <button
              type="button"
              onClick={toggleLanguage}
              aria-label={`${t.status.languageLabel}: ${preferences.language === 'en' ? t.status.english : t.status.telugu}`}
              className="se-btn se-btn-target inline-flex items-center gap-1.5 rounded-xl border border-[var(--se-border)] bg-[var(--se-surface-soft)] px-3 py-1.5 text-sm font-semibold text-slate-900 hover:bg-blue-100"
            >
              <span>{preferences.language === 'en' ? 'EN / తెలుగు' : 'తెలుగు / EN'}</span>
            </button>

            <button
              type="button"
              onClick={() => setEmergencyOpen(true)}
              className="se-btn se-btn-target inline-flex items-center gap-2 rounded-xl bg-red-600 px-4 py-2 text-sm font-bold text-white shadow-xs hover:bg-red-700"
            >
              <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{t.categories.emergency}</span>
            </button>
          </div>
        </div>

        {/* Desktop / Tablet Top Navigation */}
        <nav
          aria-label="Primary"
          className="hidden border-t border-[var(--se-border)] bg-[var(--se-surface-soft)] sm:block"
        >
          <ul className="mx-auto flex max-w-6xl items-center gap-2 px-4 py-2">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <li key={item.to}>
                  <NavLink
                    to={item.to}
                    className={({ isActive }) =>
                      `se-btn-target inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold se-transition ${
                        isActive
                          ? 'bg-[var(--se-accent)] text-[var(--se-accent-text)] shadow-xs'
                          : 'text-slate-800 hover:bg-blue-100'
                      }`
                    }
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{item.label}</span>
                    {item.badge !== undefined && (
                      <span className="ml-1 rounded-full bg-white px-2 py-0.5 text-xs font-bold text-blue-700">
                        {item.badge}
                      </span>
                    )}
                  </NavLink>
                </li>
              );
            })}
          </ul>
        </nav>
      </header>

      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto w-full max-w-6xl flex-1 px-4 pt-5 pb-28 sm:pb-10"
      >
        {!isOnline && (
          <div
            role="status"
            className="mb-4 flex items-center gap-2.5 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-950"
          >
            <WifiOff className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span>{t.status.offlineNotice}</span>
          </div>
        )}

        {!storageAvailable && (
          <div
            role="alert"
            className="mb-4 rounded-2xl border border-red-300 bg-red-50 px-4 py-3 text-sm font-medium text-red-900"
          >
            Local IndexedDB storage is restricted in this browser session. Changes may not persist after closing.
          </div>
        )}

        <SpeechBanner />
        <Outlet />
      </main>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile Primary"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-[var(--se-border)] bg-[var(--se-surface)] sm:hidden"
      >
        <ul className="grid grid-cols-6 gap-0.5 px-1 py-1.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <li key={item.to} className="min-w-0">
                <NavLink
                  to={item.to}
                  className={({ isActive }) =>
                    `relative flex min-h-14 flex-col items-center justify-center gap-1 rounded-xl px-0.5 py-1 text-[10px] leading-tight font-semibold ${
                      isActive
                        ? 'bg-[var(--se-accent)] text-[var(--se-accent-text)]'
                        : 'text-slate-700 hover:bg-blue-50'
                    }`
                  }
                >
                  <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                  <span className="truncate max-w-full text-center">{item.label}</span>
                  {item.badge !== undefined && (
                    <span className="absolute top-1 right-2 rounded-full bg-red-600 px-1.5 text-[10px] font-bold text-white">
                      {item.badge}
                    </span>
                  )}
                </NavLink>
              </li>
            );
          })}
        </ul>
      </nav>

      <EmergencyModal />
      <Toast />
    </div>
  );
}
