import { Plus, Star, Trash2, Volume2 } from 'lucide-react';
import { SymbolIcon } from '../components/SymbolIcon';
import { useApp } from '../context/useApp';

export function FavoritesPage() {
  const {
    t,
    preferences,
    favorites,
    getCategoryLabel,
    speakCommunication,
    addSentenceToken,
    removeFavoriteById,
    showToast,
  } = useApp();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-[var(--se-text)] sm:text-3xl">
          {t.favorites.title}
        </h1>
        <p className="mt-1 text-base text-[var(--se-text-muted)]">{t.favorites.subtitle}</p>
      </div>

      {favorites.length === 0 ? (
        <div className="se-card rounded-3xl border border-[var(--se-border)] bg-[var(--se-surface)] p-8 text-center text-[var(--se-text-muted)]">
          <Star className="mx-auto mb-3 h-10 w-10 text-amber-500" aria-hidden="true" />
          <p className="text-base font-medium">{t.favorites.emptyList}</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {favorites.map((fav) => {
            const label =
              preferences.language === 'te' && fav.labelTe ? fav.labelTe : fav.label;
            const phrase =
              preferences.language === 'te' && fav.phraseTe ? fav.phraseTe : fav.phrase;
            const categoryLabel = getCategoryLabel(fav.category);

            return (
              <article
                key={fav.id}
                className="se-card flex flex-col justify-between gap-4 rounded-3xl border-2 border-[var(--se-border)] bg-[var(--se-surface)] p-4 shadow-xs"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    {fav.symbol && (
                      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[var(--se-surface-soft)] text-[var(--se-accent)]">
                        <SymbolIcon name={fav.symbol} className="h-7 w-7" />
                      </span>
                    )}
                    <div className="min-w-0">
                      <span className="inline-block rounded-lg bg-[var(--se-surface-soft)] px-2 py-0.5 text-xs font-bold text-[var(--se-accent)]">
                        {categoryLabel}
                      </span>
                      <h2 className="mt-1 text-xl font-extrabold text-[var(--se-text)]">
                        {label}
                      </h2>
                      {phrase !== label && (
                        <p className="mt-1 text-sm text-[var(--se-text-muted)]">{phrase}</p>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => void removeFavoriteById(fav.id)}
                    aria-label={`${t.favorites.removeFavorite}: ${label}`}
                    className="se-btn rounded-xl border border-red-200 bg-[var(--se-danger-soft)] p-2 text-[var(--se-danger)] hover:bg-red-100"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() =>
                      speakCommunication(phrase, {
                        label: fav.label,
                        labelTe: fav.labelTe,
                        phraseTe: fav.phraseTe,
                        symbol: fav.symbol,
                      })
                    }
                    className="se-btn se-btn-primary se-btn-target inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--se-accent)] px-3 py-2.5 text-sm font-bold text-[var(--se-accent-text)] hover:bg-[var(--se-accent-hover)]"
                  >
                    <Volume2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{t.board.speakNow}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      addSentenceToken({
                        id: fav.refId,
                        label: fav.label,
                        labelTe: fav.labelTe,
                        phrase: fav.phrase,
                        phraseTe: fav.phraseTe,
                        key: fav.label.toLowerCase(),
                      });
                      showToast(`${label} — ${t.board.addedToSentence}`, 'success');
                    }}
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
