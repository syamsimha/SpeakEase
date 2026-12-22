import { Pencil, Plus, Star, Trash2, Volume2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useApp } from '../context/useApp';
import { CATEGORIES } from '../data/categories';
import type { CategoryId, SavedPhrase } from '../types';

export function PhrasesPage() {
  const {
    t,
    phrases,
    customCategories,
    preferences,
    getCategoryLabel,
    isFavorite,
    toggleFavoritePhrase,
    addPhrase,
    updatePhrase,
    deletePhrase,
    speakCommunication,
    showToast,
  } = useApp();

  const [newText, setNewText] = useState('');
  const [newCategory, setNewCategory] = useState<CategoryId>('daily');
  const [filterCategory, setFilterCategory] = useState<CategoryId | 'all'>('all');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState('');
  const [editCategory, setEditCategory] = useState<CategoryId>('daily');
  const [formError, setFormError] = useState('');

  const allCategoryOptions = [
    ...CATEGORIES.map((c) => ({ id: c.id as CategoryId, label: t.categories[c.id] })),
    ...customCategories.map((c) => ({
      id: c.id as CategoryId,
      label: preferences.language === 'te' && c.nameTe ? c.nameTe : c.name,
    })),
  ];

  const handleAddSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!newText.trim()) {
      setFormError(t.phrases.validationEmpty);
      return;
    }
    setFormError('');
    await addPhrase(newText, newCategory);
    setNewText('');
    showToast(t.phrases.addedSuccess, 'success');
  };

  const startEdit = (phrase: SavedPhrase) => {
    setEditingId(phrase.id);
    setEditText(phrase.text);
    setEditCategory(phrase.category);
  };

  const handleSaveEdit = async (phrase: SavedPhrase) => {
    if (!editText.trim()) {
      showToast(t.phrases.validationEmpty, 'error');
      return;
    }
    await updatePhrase({
      ...phrase,
      text: editText.trim(),
      category: editCategory,
    });
    setEditingId(null);
    showToast(t.phrases.updatedSuccess, 'success');
  };

  const handleDelete = async (id: string) => {
    await deletePhrase(id);
    showToast(t.phrases.deletedSuccess, 'info');
  };

  const filteredPhrases =
    filterCategory === 'all'
      ? phrases
      : phrases.filter((p) => p.category === filterCategory);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-[var(--se-text)] sm:text-3xl">
          {t.phrases.title}
        </h1>
        <p className="mt-1 text-base text-[var(--se-text-muted)]">{t.phrases.subtitle}</p>
      </div>

      {/* Add Phrase Form */}
      <section
        aria-labelledby="add-phrase-heading"
        className="se-card rounded-3xl border border-[var(--se-border)] bg-[var(--se-surface)] p-5 shadow-xs"
      >
        <h2 id="add-phrase-heading" className="text-lg font-bold text-[var(--se-text)]">
          {t.phrases.addNewTitle}
        </h2>
        <form onSubmit={(e) => void handleAddSubmit(e)} className="mt-4 space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label
                htmlFor="new-phrase-text"
                className="mb-1.5 block text-sm font-semibold text-[var(--se-text-muted)]"
              >
                {t.phrases.phraseTextLabel}
              </label>
              <input
                id="new-phrase-text"
                type="text"
                value={newText}
                onChange={(e) => setNewText(e.target.value)}
                placeholder={t.phrases.phraseTextPlaceholder}
                aria-invalid={Boolean(formError)}
                className="w-full rounded-xl border border-[var(--se-border)] bg-[var(--se-surface)] px-4 py-3 text-base text-[var(--se-text)]"
              />
            </div>

            <div>
              <label
                htmlFor="new-phrase-category"
                className="mb-1.5 block text-sm font-semibold text-[var(--se-text-muted)]"
              >
                {t.phrases.categoryLabel}
              </label>
              <select
                id="new-phrase-category"
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value as CategoryId)}
                className="w-full rounded-xl border border-[var(--se-border)] bg-[var(--se-surface)] px-4 py-3 text-base text-[var(--se-text)]"
              >
                {allCategoryOptions.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {formError && (
            <p role="alert" className="text-sm font-semibold text-[var(--se-danger)]">
              {formError}
            </p>
          )}

          <button
            type="submit"
            className="se-btn se-btn-primary se-btn-target inline-flex items-center gap-2 rounded-xl bg-[var(--se-accent)] px-5 py-3 font-bold text-[var(--se-accent-text)] hover:bg-[var(--se-accent-hover)]"
          >
            <Plus className="h-5 w-5" aria-hidden="true" />
            <span>{t.phrases.addBtn}</span>
          </button>
        </form>
      </section>

      {/* Category Filter */}
      <div className="flex flex-wrap gap-2" role="group" aria-label={t.phrases.categoryLabel}>
        <button
          type="button"
          onClick={() => setFilterCategory('all')}
          aria-pressed={filterCategory === 'all'}
          className={`se-btn rounded-xl border px-3.5 py-2 text-sm font-bold ${
            filterCategory === 'all'
              ? 'se-btn-primary border-[var(--se-accent)] bg-[var(--se-accent)] text-[var(--se-accent-text)]'
              : 'border-[var(--se-border)] bg-[var(--se-surface)] text-[var(--se-text)] hover:bg-[var(--se-surface-soft)]'
          }`}
        >
          {t.phrases.allCategories}
        </button>
        {allCategoryOptions.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => setFilterCategory(cat.id)}
            aria-pressed={filterCategory === cat.id}
            className={`se-btn rounded-xl border px-3.5 py-2 text-sm font-bold ${
              filterCategory === cat.id
                ? 'se-btn-primary border-[var(--se-accent)] bg-[var(--se-accent)] text-[var(--se-accent-text)]'
                : 'border-[var(--se-border)] bg-[var(--se-surface)] text-[var(--se-text)] hover:bg-[var(--se-surface-soft)]'
            }`}
          >
            {cat.label}
          </button>
        ))}
      </div>

      {/* Phrase List */}
      {filteredPhrases.length === 0 ? (
        <p className="se-card rounded-3xl border border-[var(--se-border)] bg-[var(--se-surface)] p-8 text-center text-[var(--se-text-muted)]">
          {t.phrases.emptyList}
        </p>
      ) : (
        <ul className="space-y-3">
          {filteredPhrases.map((phrase) => {
            const isEditing = editingId === phrase.id;
            const starred = isFavorite('phrase', phrase.id);
            return (
              <li
                key={phrase.id}
                className="se-card rounded-2xl border border-[var(--se-border)] bg-[var(--se-surface)] p-4 shadow-xs"
              >
                {isEditing ? (
                  <div className="space-y-3">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <input
                        type="text"
                        aria-label={t.phrases.phraseTextLabel}
                        value={editText}
                        onChange={(e) => setEditText(e.target.value)}
                        className="sm:col-span-2 rounded-xl border border-[var(--se-border)] px-3 py-2 text-base font-semibold"
                      />
                      <select
                        aria-label={t.phrases.categoryLabel}
                        value={editCategory}
                        onChange={(e) => setEditCategory(e.target.value as CategoryId)}
                        className="rounded-xl border border-[var(--se-border)] px-3 py-2 text-base"
                      >
                        {allCategoryOptions.map((cat) => (
                          <option key={cat.id} value={cat.id}>
                            {cat.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => void handleSaveEdit(phrase)}
                        className="se-btn se-btn-primary rounded-xl bg-[var(--se-accent)] px-4 py-2 text-sm font-bold text-[var(--se-accent-text)]"
                      >
                        {t.phrases.saveEditBtn}
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="se-btn rounded-xl border border-[var(--se-border)] bg-[var(--se-surface)] px-4 py-2 text-sm font-bold text-[var(--se-text)]"
                      >
                        {t.phrases.cancelBtn}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <span className="inline-block rounded-lg bg-[var(--se-surface-soft)] px-2.5 py-0.5 text-xs font-bold text-[var(--se-accent)]">
                        {getCategoryLabel(phrase.category)}
                      </span>
                      <p className="mt-1 text-lg font-bold text-[var(--se-text)]">
                        {phrase.text}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void toggleFavoritePhrase(phrase)}
                        aria-pressed={starred}
                        aria-label={
                          starred
                            ? `${t.favorites.removeFavorite}: ${phrase.text}`
                            : `${t.favorites.addFavorite}: ${phrase.text}`
                        }
                        className={`se-btn se-btn-target rounded-xl border px-3 py-2 ${
                          starred
                            ? 'border-amber-400 bg-amber-50 text-amber-600'
                            : 'border-[var(--se-border)] bg-[var(--se-surface-soft)] text-slate-500 hover:text-amber-600'
                        }`}
                      >
                        <Star
                          className={`h-4 w-4 ${starred ? 'fill-amber-500' : ''}`}
                          aria-hidden="true"
                        />
                      </button>
                      <button
                        type="button"
                        onClick={() => speakCommunication(phrase.text)}
                        className="se-btn se-btn-primary se-btn-target inline-flex items-center gap-1.5 rounded-xl bg-[var(--se-accent)] px-4 py-2 text-sm font-bold text-[var(--se-accent-text)] hover:bg-[var(--se-accent-hover)]"
                      >
                        <Volume2 className="h-4 w-4" aria-hidden="true" />
                        <span>{t.phrases.speakBtn}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => startEdit(phrase)}
                        aria-label={`${t.phrases.editBtn}: ${phrase.text}`}
                        className="se-btn se-btn-target inline-flex items-center gap-1.5 rounded-xl border border-[var(--se-border)] bg-[var(--se-surface)] px-3.5 py-2 text-sm font-bold text-[var(--se-text)] hover:bg-[var(--se-surface-soft)]"
                      >
                        <Pencil className="h-4 w-4" aria-hidden="true" />
                        <span>{t.phrases.editBtn}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(phrase.id)}
                        aria-label={`${t.phrases.deleteBtn}: ${phrase.text}`}
                        className="se-btn se-btn-target inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-[var(--se-danger-soft)] px-3.5 py-2 text-sm font-bold text-[var(--se-danger)] hover:bg-red-100"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                        <span>{t.phrases.deleteBtn}</span>
                      </button>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
