import {
  AlertTriangle,
  ArrowLeft,
  MessageSquarePlus,
  Plus,
  Star,
  Volume2,
} from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { SymbolIcon } from '../components/SymbolIcon';
import {
  getLocalizedItemLabel,
  getLocalizedItemPhrase,
  useApp,
} from '../context/useApp';
import { CATEGORIES } from '../data/categories';
import type { CategoryId, CommunicationItem } from '../types';

export function BoardPage() {
  const { categoryId } = useParams<{ categoryId: string }>();
  const {
    visibleBoardItemsForCategory,
    customCategories,
    preferences,
    sentenceTokens,
    t,
    getCategoryLabel,
    isFavorite,
    toggleFavoriteItem,
    speakCommunication,
    triggerEmergencyWorkflow,
    emergencyAlert,
    addSentenceToken,
    updatePreferences,
    showToast,
  } = useApp();

  const builtInCategory = CATEGORIES.find((c) => c.id === categoryId);
  const customCategory = customCategories.find((c) => c.id === categoryId);
  const resolvedCategoryId: CategoryId =
    builtInCategory?.id ?? customCategory?.id ?? 'water';

  const headerSymbol =
    builtInCategory?.symbol ?? customCategory?.symbol ?? 'droplet';
  const headerBg = builtInCategory?.bgClass ?? 'bg-[var(--se-surface-soft)]';
  const headerColor = builtInCategory?.colorClass ?? 'text-[var(--se-accent)]';

  const items = visibleBoardItemsForCategory(resolvedCategoryId);
  const categoryTitle = getCategoryLabel(resolvedCategoryId);
  const showSymbols = preferences.symbolMode === 'symbols';

  const handleAddToken = (item: CommunicationItem) => {
    addSentenceToken({
      id: item.id,
      label: item.label,
      labelTe: item.labelTe,
      phrase: item.phrase,
      phraseTe: item.phraseTe,
      key: item.label.toLowerCase(),
    });
    const label = getLocalizedItemLabel(item, preferences.language);
    showToast(`${label} — ${t.board.addedToSentence}`, 'success');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/home"
          className="se-btn se-btn-target inline-flex items-center gap-2 rounded-xl border border-[var(--se-border)] bg-[var(--se-surface)] px-4 py-2 font-bold text-[var(--se-text)] hover:bg-[var(--se-surface-soft)]"
        >
          <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          <span>{t.board.backHome}</span>
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              void updatePreferences({
                symbolMode: showSymbols ? 'text' : 'symbols',
              })
            }
            aria-pressed={!showSymbols}
            className="se-btn se-btn-target rounded-xl border border-[var(--se-border)] bg-[var(--se-surface)] px-3.5 py-2 text-sm font-bold text-[var(--se-text)] hover:bg-[var(--se-surface-soft)]"
          >
            {showSymbols ? t.board.displayModeText : t.board.displayModeSymbols}
          </button>

          <Link
            to="/builder"
            className="se-btn se-btn-primary se-btn-target inline-flex items-center gap-2 rounded-xl bg-[var(--se-accent)] px-4 py-2 text-sm font-bold text-[var(--se-accent-text)] hover:bg-[var(--se-accent-hover)]"
          >
            <MessageSquarePlus className="h-4 w-4" aria-hidden="true" />
            <span>
              {t.board.viewSentence}
              {sentenceTokens.length > 0 ? ` (${sentenceTokens.length})` : ''}
            </span>
          </Link>
        </div>
      </div>

      <div className="se-card flex items-center gap-3 rounded-3xl border border-[var(--se-border)] bg-[var(--se-surface)] p-4 shadow-xs">
        <span
          className={`flex h-14 w-14 items-center justify-center rounded-2xl ${headerBg} ${headerColor}`}
        >
          <SymbolIcon name={headerSymbol} className="h-8 w-8" />
        </span>
        <div className="flex-1">
          <h1 className="text-2xl font-extrabold text-[var(--se-text)]">{categoryTitle}</h1>
          <p className="text-sm text-[var(--se-text-muted)]">{t.board.tapHint}</p>
        </div>
        {resolvedCategoryId === 'emergency' && (
          <Link
            to="/emergency"
            className="se-btn se-btn-target inline-flex items-center gap-2 rounded-xl bg-[var(--se-danger)] px-4 py-2 text-sm font-bold text-white hover:bg-[var(--se-danger-hover)] shrink-0"
          >
            <AlertTriangle className="h-4 w-4" aria-hidden="true" />
            <span>{t.emergency.openDashboardBtn}</span>
          </Link>
        )}
      </div>

      {resolvedCategoryId === 'emergency' && emergencyAlert.status !== 'idle' && (
        <div
          role="status"
          aria-live="assertive"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-red-400 bg-[var(--se-danger-soft)] px-4 py-3 text-sm font-bold text-red-950"
        >
          <span>{t.emergency.boardAlertBanner}</span>
          <Link
            to="/emergency"
            className="se-btn rounded-xl bg-[var(--se-danger)] px-3.5 py-2 text-xs font-extrabold text-white"
          >
            {t.emergency.viewEmergencyDashboard}
          </Link>
        </div>
      )}

      {items.length === 0 ? (
        <div className="se-card rounded-3xl border border-[var(--se-border)] bg-[var(--se-surface)] p-8 text-center text-[var(--se-text-muted)]">
          {t.board.emptyCategory}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => {
            const label = getLocalizedItemLabel(item, preferences.language);
            const phrase = getLocalizedItemPhrase(item, preferences.language);
            const starred = isFavorite('item', item.id);
            return (
              <article
                key={item.id}
                className="se-card flex flex-col justify-between gap-4 rounded-3xl border-2 border-[var(--se-border)] bg-[var(--se-surface)] p-4 shadow-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-3 min-w-0">
                    {showSymbols && (
                      <span
                        className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl ${headerBg} ${headerColor}`}
                      >
                        <SymbolIcon name={item.symbol} className="h-8 w-8" />
                      </span>
                    )}
                    <div className="min-w-0">
                      <h2 className="text-xl font-extrabold text-[var(--se-text)]">{label}</h2>
                      <p className="mt-1 text-sm text-[var(--se-text-muted)]">{phrase}</p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => void toggleFavoriteItem(item)}
                    aria-pressed={starred}
                    aria-label={
                      starred
                        ? `${t.favorites.removeFavorite}: ${label}`
                        : `${t.favorites.addFavorite}: ${label}`
                    }
                    className={`se-btn shrink-0 rounded-xl border p-2 ${
                      starred
                        ? 'border-amber-400 bg-amber-50 text-amber-600'
                        : 'border-[var(--se-border)] bg-[var(--se-surface-soft)] text-slate-500 hover:text-amber-600'
                    }`}
                  >
                    <Star
                      className={`h-5 w-5 ${starred ? 'fill-amber-500' : ''}`}
                      aria-hidden="true"
                    />
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      speakCommunication(phrase, {
                        label: item.label,
                        labelTe: item.labelTe,
                        phraseTe: item.phraseTe,
                        symbol: item.symbol,
                      });
                      if (item.category === 'emergency') {
                        void triggerEmergencyWorkflow({
                          id: item.id,
                          label,
                          phrase,
                        });
                      }
                    }}
                    className="se-btn se-btn-primary se-btn-target inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--se-accent)] px-3 py-2.5 text-sm font-bold text-[var(--se-accent-text)] hover:bg-[var(--se-accent-hover)]"
                  >
                    <Volume2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{t.board.speakNow}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleAddToken(item)}
                    className="se-btn se-btn-target inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--se-border)] bg-[var(--se-surface-soft)] px-3 py-2.5 text-sm font-bold text-[var(--se-text)] hover:bg-blue-100"
                  >
                    <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{t.board.addToSentence}</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
