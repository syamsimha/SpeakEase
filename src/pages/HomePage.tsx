import {
  AlertTriangle,
  ArrowRight,
  Bookmark,
  Clock,
  MessageSquarePlus,
  Sliders,
  Star,
  Trash2,
  Volume2,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { SymbolIcon } from '../components/SymbolIcon';
import { useApp } from '../context/useApp';
import { CATEGORIES } from '../data/categories';

export function HomePage() {
  const {
    t,
    phrases,
    recentHistory,
    customCategories,
    preferences,
    speakCommunication,
    clearRecentHistory,
    setEmergencyOpen,
  } = useApp();

  const quickPhrases = phrases
    .filter((p) => {
      const langMatch = !p.language || p.language === preferences.language;
      return p.isFrequent && langMatch;
    })
    .slice(0, 4);

  const fallbackQuickPhrases =
    quickPhrases.length > 0
      ? quickPhrases
      : phrases
          .filter((p) => !p.language || p.language === preferences.language)
          .slice(0, 4);

  return (
    <div className="space-y-6">
      {/* Header & Immediate Emergency Option */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[var(--se-text)] sm:text-3xl">
            {t.home.title}
          </h1>
          <p className="mt-1 text-base text-[var(--se-text-muted)]">{t.home.subtitle}</p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() => setEmergencyOpen(true)}
            className="se-btn se-btn-target se-transition flex items-center justify-center gap-3 rounded-2xl border-2 border-red-400 bg-[var(--se-danger)] px-5 py-3 text-left text-white shadow-sm hover:bg-[var(--se-danger-hover)]"
          >
            <AlertTriangle className="h-6 w-6 shrink-0" aria-hidden="true" />
            <div>
              <span className="block text-base font-extrabold">{t.home.emergencyBtn}</span>
              <span className="block text-xs text-red-100">{t.home.emergencyDesc}</span>
            </div>
          </button>

          <Link
            to="/emergency"
            className="se-btn se-btn-target se-transition flex items-center justify-center gap-2 rounded-2xl border-2 border-red-300 bg-[var(--se-danger-soft)] px-4 py-3 text-sm font-extrabold text-red-900 hover:bg-red-100"
          >
            <AlertTriangle className="h-5 w-5 shrink-0 text-[var(--se-danger)]" aria-hidden="true" />
            <span>{t.emergency.homeDashboardLink}</span>
          </Link>
        </div>
      </div>

      {/* Quick Communication Section */}
      <section aria-labelledby="quick-phrases-heading" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="quick-phrases-heading" className="text-lg font-bold text-[var(--se-text)]">
            {t.home.quickPhrasesTitle}
          </h2>
          <div className="flex flex-wrap gap-2">
            <Link
              to="/builder"
              className="se-btn se-btn-target inline-flex items-center gap-2 rounded-xl border border-[var(--se-border)] bg-[var(--se-surface-soft)] px-3.5 py-2 text-sm font-bold text-[var(--se-text)] hover:bg-blue-100"
            >
              <MessageSquarePlus className="h-4 w-4" aria-hidden="true" />
              <span>{t.home.openBuilder}</span>
            </Link>
            <Link
              to="/favorites"
              className="se-btn se-btn-target inline-flex items-center gap-2 rounded-xl border border-[var(--se-border)] bg-[var(--se-surface)] px-3.5 py-2 text-sm font-bold text-[var(--se-text)] hover:bg-[var(--se-surface-soft)]"
            >
              <Star className="h-4 w-4 text-amber-500" aria-hidden="true" />
              <span>{t.home.viewFavorites}</span>
            </Link>
            <Link
              to="/phrases"
              className="se-btn se-btn-target inline-flex items-center gap-2 rounded-xl border border-[var(--se-border)] bg-[var(--se-surface)] px-3.5 py-2 text-sm font-bold text-[var(--se-text)] hover:bg-[var(--se-surface-soft)]"
            >
              <Bookmark className="h-4 w-4" aria-hidden="true" />
              <span>{t.home.viewAllPhrases}</span>
            </Link>
            <Link
              to="/caregiver"
              className="se-btn se-btn-target inline-flex items-center gap-2 rounded-xl border border-[var(--se-border)] bg-[var(--se-surface)] px-3.5 py-2 text-sm font-bold text-[var(--se-text)] hover:bg-[var(--se-surface-soft)]"
            >
              <Sliders className="h-4 w-4" aria-hidden="true" />
              <span>{t.home.customizeQuick}</span>
            </Link>
          </div>
        </div>

        {fallbackQuickPhrases.length === 0 ? (
          <p className="rounded-2xl border border-[var(--se-border)] bg-[var(--se-surface)] p-4 text-sm text-[var(--se-text-muted)]">
            {t.home.noQuickPhrases}
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            {fallbackQuickPhrases.map((phrase) => (
              <button
                key={phrase.id}
                type="button"
                onClick={() => speakCommunication(phrase.text)}
                className="se-btn se-btn-target se-transition flex items-center justify-between gap-3 rounded-2xl border-2 border-[var(--se-border)] bg-[var(--se-surface)] px-4 py-3 text-left shadow-xs hover:border-blue-500 hover:bg-[var(--se-surface-soft)]"
              >
                <span className="font-bold text-[var(--se-text)]">{phrase.text}</span>
                <Volume2 className="h-5 w-5 shrink-0 text-[var(--se-accent)]" aria-hidden="true" />
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Communication Categories (Default + Custom) */}
      <section aria-labelledby="categories-heading" className="space-y-3">
        <h2 id="categories-heading" className="text-lg font-bold text-[var(--se-text)]">
          {t.home.categoriesTitle}
        </h2>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {CATEGORIES.map((category) => {
            const title = t.categories[category.id];
            return (
              <Link
                key={category.id}
                to={`/board/${category.id}`}
                className={`se-card se-card-target se-transition group flex flex-col justify-between rounded-3xl border-2 shadow-xs hover:shadow-md ${
                  category.isEmergency
                    ? 'border-red-300 bg-[var(--se-danger-soft)] hover:border-red-500'
                    : `${category.borderClass} bg-[var(--se-surface)] hover:border-blue-500`
                }`}
              >
                <div className="flex items-center justify-between">
                  <span
                    className={`flex h-12 w-12 items-center justify-center rounded-2xl ${category.bgClass} ${category.colorClass}`}
                  >
                    <SymbolIcon name={category.symbol} className="h-7 w-7" />
                  </span>
                  <ArrowRight
                    className="h-5 w-5 text-slate-400 group-hover:text-[var(--se-accent)]"
                    aria-hidden="true"
                  />
                </div>
                <span
                  className={`mt-3 block text-lg font-extrabold leading-snug ${
                    category.isEmergency ? 'text-red-900' : 'text-[var(--se-text)]'
                  }`}
                >
                  {title}
                </span>
              </Link>
            );
          })}

          {customCategories.map((category) => {
            const title =
              preferences.language === 'te' && category.nameTe
                ? category.nameTe
                : category.name;
            return (
              <Link
                key={category.id}
                to={`/board/${category.id}`}
                className="se-card se-card-target se-transition group flex flex-col justify-between rounded-3xl border-2 border-[var(--se-border)] bg-[var(--se-surface)] shadow-xs hover:border-blue-500 hover:shadow-md"
              >
                <div className="flex items-center justify-between">
                  <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--se-surface-soft)] text-[var(--se-accent)]">
                    <SymbolIcon name={category.symbol} className="h-7 w-7" />
                  </span>
                  <ArrowRight
                    className="h-5 w-5 text-slate-400 group-hover:text-[var(--se-accent)]"
                    aria-hidden="true"
                  />
                </div>
                <span className="mt-3 block text-lg font-extrabold leading-snug text-[var(--se-text)]">
                  {title}
                </span>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Recent Communication Section */}
      <section aria-labelledby="recent-comm-heading" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2
            id="recent-comm-heading"
            className="flex items-center gap-2 text-lg font-bold text-[var(--se-text)]"
          >
            <Clock className="h-5 w-5 text-[var(--se-accent)]" aria-hidden="true" />
            <span>{t.home.recentTitle}</span>
          </h2>

          {recentHistory.length > 0 && (
            <button
              type="button"
              onClick={() => void clearRecentHistory()}
              className="se-btn inline-flex items-center gap-1.5 rounded-xl border border-[var(--se-border)] bg-[var(--se-surface)] px-3 py-1.5 text-sm font-bold text-[var(--se-text)] hover:bg-[var(--se-surface-soft)]"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              <span>{t.home.clearHistory}</span>
            </button>
          )}
        </div>

        {recentHistory.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-[var(--se-border)] bg-[var(--se-surface)] p-4 text-sm text-[var(--se-text-muted)]">
            {t.home.noRecent}
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {recentHistory.slice(0, 6).map((entry) => {
              const phrase =
                preferences.language === 'te' && entry.phraseTe
                  ? entry.phraseTe
                  : entry.phrase;
              return (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() =>
                    speakCommunication(phrase, {
                      label: entry.label,
                      labelTe: entry.labelTe,
                      phraseTe: entry.phraseTe,
                      symbol: entry.symbol,
                      recordRecent: false,
                    })
                  }
                  className="se-btn se-btn-target se-transition flex items-center justify-between gap-3 rounded-2xl border border-[var(--se-border)] bg-[var(--se-surface)] px-4 py-3 text-left shadow-xs hover:bg-[var(--se-surface-soft)]"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {entry.symbol && (
                      <SymbolIcon
                        name={entry.symbol}
                        className="h-5 w-5 shrink-0 text-[var(--se-accent)]"
                      />
                    )}
                    <span className="truncate font-semibold text-[var(--se-text)]">
                      {phrase}
                    </span>
                  </div>
                  <Volume2 className="h-4 w-4 shrink-0 text-[var(--se-accent)]" aria-hidden="true" />
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
