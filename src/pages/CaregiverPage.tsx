import {
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  FolderPlus,
  Pencil,
  Plus,
  Star,
  Trash2,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { CaregiverNetworkSection } from '../components/CaregiverNetworkSection';
import { SymbolIcon } from '../components/SymbolIcon';
import { getLocalizedItemLabel, useApp } from '../context/useApp';
import { CATEGORIES } from '../data/categories';
import { AVAILABLE_SYMBOLS } from '../data/symbols';
import type {
  BuiltInCategoryId,
  CategoryId,
  CommunicationItem,
  CustomCategory,
  Language,
  SymbolName,
} from '../types';

export function CaregiverPage() {
  const {
    t,
    profile,
    preferences,
    customItems,
    customCategories,
    phrases,
    defaultItemsForCategoryOrdered,
    getCategoryLabel,
    addOrUpdateCustomItem,
    deleteCustomItem,
    toggleDefaultItemVisibility,
    moveDefaultItem,
    addOrUpdateCustomCategory,
    deleteCustomCategory,
    updatePhrase,
    updatePreferences,
    showToast,
  } = useApp();

  // Custom Item Form State
  const [editingId, setEditingId] = useState<string | null>(null);
  const [labelEn, setLabelEn] = useState('');
  const [labelTe, setLabelTe] = useState('');
  const [phraseEn, setPhraseEn] = useState('');
  const [phraseTe, setPhraseTe] = useState('');
  const [category, setCategory] = useState<CategoryId>('food');
  const [symbol, setSymbol] = useState<SymbolName>('utensils');
  const [formError, setFormError] = useState('');

  // Custom Category Form State
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [catNameEn, setCatNameEn] = useState('');
  const [catNameTe, setCatNameTe] = useState('');
  const [catSymbol, setCatSymbol] = useState<SymbolName>('sparkles');
  const [catError, setCatError] = useState('');

  // Safe Category Deletion State
  const [pendingDeleteCatId, setPendingDeleteCatId] = useState<string | null>(null);
  const [reassignTargetCatId, setReassignTargetCatId] = useState<CategoryId>('daily');

  // Default Items Management State
  const [managedDefaultCategory, setManagedDefaultCategory] =
    useState<BuiltInCategoryId>('food');

  const allCategoryOptions = [
    ...CATEGORIES.map((c) => ({ id: c.id as CategoryId, label: t.categories[c.id] })),
    ...customCategories.map((c) => ({
      id: c.id as CategoryId,
      label: preferences.language === 'te' && c.nameTe ? c.nameTe : c.name,
    })),
  ];

  const hiddenDefaultSet = new Set(profile.hiddenDefaultItemIds ?? []);
  const orderedDefaultItems = defaultItemsForCategoryOrdered(managedDefaultCategory);

  const resetForm = () => {
    setEditingId(null);
    setLabelEn('');
    setLabelTe('');
    setPhraseEn('');
    setPhraseTe('');
    setCategory('food');
    setSymbol('utensils');
    setFormError('');
  };

  const resetCatForm = () => {
    setEditingCatId(null);
    setCatNameEn('');
    setCatNameTe('');
    setCatSymbol('sparkles');
    setCatError('');
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const enLabelTrimmed = labelEn.trim();
    const teLabelTrimmed = labelTe.trim();
    const enPhraseTrimmed = phraseEn.trim();
    const tePhraseTrimmed = phraseTe.trim();

    const hasEnglishPair = Boolean(enLabelTrimmed && enPhraseTrimmed);
    const hasTeluguPair = Boolean(teLabelTrimmed && tePhraseTrimmed);

    if (!hasEnglishPair && !hasTeluguPair) {
      setFormError(t.caregiver.validationRequired);
      return;
    }
    setFormError('');

    const item: CommunicationItem = {
      id: editingId ?? `custom-${Date.now()}`,
      label: enLabelTrimmed || teLabelTrimmed,
      labelTe: teLabelTrimmed || undefined,
      phrase: enPhraseTrimmed || tePhraseTrimmed,
      phraseTe: tePhraseTrimmed || undefined,
      category,
      symbol,
      language: 'both',
      isCustom: true,
    };

    await addOrUpdateCustomItem(item);
    showToast(
      editingId ? t.caregiver.itemUpdatedSuccess : t.caregiver.itemSavedSuccess,
      'success',
    );
    resetForm();
  };

  const handleCategorySubmit = async (e: FormEvent) => {
    e.preventDefault();
    const enTrimmed = catNameEn.trim();
    const teTrimmed = catNameTe.trim();
    if (!enTrimmed && !teTrimmed) {
      setCatError(t.caregiver.categoryValidationRequired);
      return;
    }
    setCatError('');

    const existing = editingCatId
      ? customCategories.find((c) => c.id === editingCatId)
      : undefined;

    const customCat: CustomCategory = {
      id: editingCatId ?? `cat-${Date.now()}`,
      name: enTrimmed || teTrimmed,
      nameTe: teTrimmed || undefined,
      symbol: catSymbol,
      createdAt: existing?.createdAt ?? Date.now(),
    };

    await addOrUpdateCustomCategory(customCat);
    showToast(
      editingCatId ? t.caregiver.categoryUpdatedSuccess : t.caregiver.categorySavedSuccess,
      'success',
    );
    resetCatForm();
  };

  const startEditItem = (item: CommunicationItem) => {
    setEditingId(item.id);
    setLabelEn(item.label);
    setLabelTe(item.labelTe ?? '');
    setPhraseEn(item.phrase);
    setPhraseTe(item.phraseTe ?? '');
    setCategory(item.category);
    setSymbol(item.symbol);
    setFormError('');
  };

  const startEditCategory = (cat: CustomCategory) => {
    setEditingCatId(cat.id);
    setCatNameEn(cat.name);
    setCatNameTe(cat.nameTe ?? '');
    setCatSymbol(cat.symbol);
    setCatError('');
  };

  const handleDeleteItem = async (id: string) => {
    await deleteCustomItem(id);
    if (editingId === id) resetForm();
    showToast(t.caregiver.itemDeletedSuccess, 'info');
  };

  const requestDeleteCategory = async (catId: string) => {
    const hasItems = customItems.some((i) => i.category === catId);
    const hasPhrases = phrases.some((p) => p.category === catId);

    if (!hasItems && !hasPhrases) {
      await deleteCustomCategory(catId);
      if (editingCatId === catId) resetCatForm();
      if (category === catId) setCategory('food');
      showToast(t.caregiver.categoryDeletedSuccess, 'info');
      return;
    }

    setPendingDeleteCatId(catId);
    setReassignTargetCatId('daily');
  };

  const confirmDeleteCategoryReassign = async () => {
    if (!pendingDeleteCatId) return;
    await deleteCustomCategory(pendingDeleteCatId, {
      mode: 'reassign',
      targetCategoryId: reassignTargetCatId,
    });
    if (editingCatId === pendingDeleteCatId) resetCatForm();
    if (category === pendingDeleteCatId) setCategory(reassignTargetCatId);
    setPendingDeleteCatId(null);
    showToast(t.caregiver.categoryDeletedSuccess, 'info');
  };

  const confirmDeleteCategoryAndItems = async () => {
    if (!pendingDeleteCatId) return;
    await deleteCustomCategory(pendingDeleteCatId, { mode: 'delete-items' });
    if (editingCatId === pendingDeleteCatId) resetCatForm();
    if (category === pendingDeleteCatId) setCategory('food');
    setPendingDeleteCatId(null);
    showToast(t.caregiver.categoryDeletedSuccess, 'info');
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-[var(--se-text)] sm:text-3xl">
          {t.caregiver.title}
        </h1>
        <p className="mt-1 text-base text-[var(--se-text-muted)]">{t.caregiver.subtitle}</p>
      </div>

      {/* 4-Member Emergency Caregiver Network */}
      <CaregiverNetworkSection />

      {/* Preferred Language Quick Selector */}
      <section
        aria-labelledby="caregiver-lang-heading"
        className="se-card rounded-3xl border border-[var(--se-border)] bg-[var(--se-surface)] p-5 shadow-xs space-y-3"
      >
        <h2 id="caregiver-lang-heading" className="text-lg font-bold text-[var(--se-text)]">
          {t.caregiver.languageSectionTitle}
        </h2>
        <div className="flex flex-wrap gap-3">
          {(['en', 'te'] as Language[]).map((lang) => (
            <button
              key={lang}
              type="button"
              onClick={() => void updatePreferences({ language: lang })}
              aria-pressed={preferences.language === lang}
              className={`se-btn se-btn-target rounded-xl border-2 px-5 py-2.5 font-bold ${
                preferences.language === lang
                  ? 'se-btn-primary border-[var(--se-accent)] bg-[var(--se-accent)] text-[var(--se-accent-text)]'
                  : 'border-[var(--se-border)] bg-[var(--se-surface)] text-[var(--se-text)] hover:bg-[var(--se-surface-soft)]'
              }`}
            >
              {lang === 'en' ? t.status.english : t.status.telugu}
            </button>
          ))}
        </div>
      </section>

      {/* Custom Communication Categories */}
      <section
        aria-labelledby="caregiver-cat-form-heading"
        className="se-card rounded-3xl border border-[var(--se-border)] bg-[var(--se-surface)] p-5 shadow-xs space-y-5"
      >
        <div>
          <h2 id="caregiver-cat-form-heading" className="text-lg font-bold text-[var(--se-text)]">
            {editingCatId ? t.caregiver.editCategoryTitle : t.caregiver.addCategoryTitle}
          </h2>

          <form onSubmit={(e) => void handleCategorySubmit(e)} className="mt-4 space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="caregiver-cat-name-en"
                  className="mb-1.5 block text-sm font-semibold text-[var(--se-text-muted)]"
                >
                  {t.caregiver.categoryNameEn}
                </label>
                <input
                  id="caregiver-cat-name-en"
                  type="text"
                  value={catNameEn}
                  onChange={(e) => setCatNameEn(e.target.value)}
                  placeholder="Example: School"
                  className="w-full rounded-xl border border-[var(--se-border)] bg-[var(--se-surface)] px-4 py-3 text-base text-[var(--se-text)]"
                />
              </div>
              <div>
                <label
                  htmlFor="caregiver-cat-name-te"
                  className="mb-1.5 block text-sm font-semibold text-[var(--se-text-muted)]"
                >
                  {t.caregiver.categoryNameTe}
                </label>
                <input
                  id="caregiver-cat-name-te"
                  type="text"
                  value={catNameTe}
                  onChange={(e) => setCatNameTe(e.target.value)}
                  placeholder="ఉదాహరణ: పాఠశాల"
                  className="w-full rounded-xl border border-[var(--se-border)] bg-[var(--se-surface)] px-4 py-3 text-base text-[var(--se-text)]"
                />
              </div>
            </div>

            <div>
              <span
                id="caregiver-cat-symbol-label"
                className="mb-2 block text-sm font-semibold text-[var(--se-text-muted)]"
              >
                {t.caregiver.itemSymbol}
              </span>
              <div
                role="group"
                aria-labelledby="caregiver-cat-symbol-label"
                className="flex flex-wrap gap-2"
              >
                {AVAILABLE_SYMBOLS.slice(0, 12).map((sym) => (
                  <button
                    key={sym}
                    type="button"
                    onClick={() => setCatSymbol(sym)}
                    aria-label={`${t.caregiver.customCategoriesTitle}: ${sym}`}
                    aria-pressed={catSymbol === sym}
                    className={`se-btn flex h-11 w-11 items-center justify-center rounded-xl border-2 ${
                      catSymbol === sym
                        ? 'border-[var(--se-accent)] bg-[var(--se-surface-soft)] text-[var(--se-accent)]'
                        : 'border-[var(--se-border)] bg-[var(--se-surface)] text-[var(--se-text-muted)]'
                    }`}
                  >
                    <SymbolIcon name={sym} className="h-5 w-5" />
                  </button>
                ))}
              </div>
            </div>

            {catError && (
              <p role="alert" className="text-sm font-semibold text-[var(--se-danger)]">
                {catError}
              </p>
            )}

            <div className="flex flex-wrap gap-3">
              <button
                type="submit"
                className="se-btn se-btn-primary se-btn-target inline-flex items-center gap-2 rounded-xl bg-[var(--se-accent)] px-5 py-3 font-bold text-[var(--se-accent-text)] hover:bg-[var(--se-accent-hover)]"
              >
                <FolderPlus className="h-5 w-5" aria-hidden="true" />
                <span>
                  {editingCatId ? t.caregiver.updateCategoryBtn : t.caregiver.saveCategoryBtn}
                </span>
              </button>
              {editingCatId && (
                <button
                  type="button"
                  onClick={resetCatForm}
                  className="se-btn se-btn-target rounded-xl border border-[var(--se-border)] bg-[var(--se-surface)] px-5 py-3 font-bold text-[var(--se-text)]"
                >
                  {t.caregiver.cancelEditBtn}
                </button>
              )}
            </div>
          </form>
        </div>

        <div className="border-t border-[var(--se-border)] pt-4 space-y-3">
          <h3 className="text-base font-bold text-[var(--se-text)]">
            {t.caregiver.customCategoriesTitle}
          </h3>
          {customCategories.length === 0 ? (
            <p className="text-sm text-[var(--se-text-muted)]">
              {t.caregiver.noCustomCategories}
            </p>
          ) : (
            <ul className="space-y-2.5">
              {customCategories.map((cat) => (
                <li
                  key={cat.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--se-border)] bg-[var(--se-surface-soft)] px-4 py-3"
                >
                  <div className="flex items-center gap-3">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--se-surface)] text-[var(--se-accent)] border border-[var(--se-border)]">
                      <SymbolIcon name={cat.symbol} className="h-5 w-5" />
                    </span>
                    <span className="font-bold text-[var(--se-text)]">
                      {cat.name}
                      {cat.nameTe ? ` / ${cat.nameTe}` : ''}
                    </span>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => startEditCategory(cat)}
                      aria-label={`${t.phrases.editBtn}: ${cat.name}`}
                      className="se-btn inline-flex items-center gap-1.5 rounded-xl border border-[var(--se-border)] bg-[var(--se-surface)] px-3 py-1.5 text-sm font-bold text-[var(--se-text)]"
                    >
                      <Pencil className="h-4 w-4" aria-hidden="true" />
                      <span>{t.phrases.editBtn}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void requestDeleteCategory(cat.id)}
                      aria-label={`${t.caregiver.deleteItemBtn}: ${cat.name}`}
                      className="se-btn inline-flex items-center gap-1.5 rounded-xl border border-red-300 bg-[var(--se-danger-soft)] px-3 py-1.5 text-sm font-bold text-[var(--se-danger)]"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                      <span>{t.caregiver.deleteItemBtn}</span>
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}

          {pendingDeleteCatId && (
            <div
              role="region"
              aria-label={t.caregiver.deleteCategoryPrompt}
              className="rounded-2xl border-2 border-red-300 bg-[var(--se-danger-soft)] p-4 space-y-3"
            >
              <p className="font-bold text-red-950">{t.caregiver.deleteCategoryPrompt}</p>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                <div className="flex-1">
                  <label
                    htmlFor="reassign-target-select"
                    className="mb-1 block text-xs font-bold text-red-900"
                  >
                    {t.caregiver.reassignToLabel}
                  </label>
                  <select
                    id="reassign-target-select"
                    value={reassignTargetCatId}
                    onChange={(e) => setReassignTargetCatId(e.target.value as CategoryId)}
                    className="w-full rounded-xl border border-red-300 bg-white px-3 py-2 text-sm font-semibold text-slate-950"
                  >
                    {allCategoryOptions
                      .filter((c) => c.id !== pendingDeleteCatId)
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.label}
                        </option>
                      ))}
                  </select>
                </div>
                <button
                  type="button"
                  onClick={() => void confirmDeleteCategoryReassign()}
                  className="se-btn se-btn-primary rounded-xl bg-[var(--se-accent)] px-4 py-2 text-sm font-bold text-[var(--se-accent-text)]"
                >
                  {t.caregiver.reassignAndDeleteBtn}
                </button>
                <button
                  type="button"
                  onClick={() => void confirmDeleteCategoryAndItems()}
                  className="se-btn rounded-xl bg-[var(--se-danger)] px-4 py-2 text-sm font-bold text-white"
                >
                  {t.caregiver.deleteCategoryAndItemsBtn}
                </button>
                <button
                  type="button"
                  onClick={() => setPendingDeleteCatId(null)}
                  className="se-btn rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-bold text-slate-900"
                >
                  {t.caregiver.cancelEditBtn}
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Add / Edit Custom Board Item */}
      <section
        aria-labelledby="caregiver-item-form-heading"
        className="se-card rounded-3xl border border-[var(--se-border)] bg-[var(--se-surface)] p-5 shadow-xs"
      >
        <h2 id="caregiver-item-form-heading" className="text-lg font-bold text-[var(--se-text)]">
          {editingId ? t.caregiver.editItemTitle : t.caregiver.addItemTitle}
        </h2>

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="caregiver-label-en"
                className="mb-1.5 block text-sm font-semibold text-[var(--se-text-muted)]"
              >
                {t.caregiver.itemLabelEn}
              </label>
              <input
                id="caregiver-label-en"
                type="text"
                value={labelEn}
                onChange={(e) => setLabelEn(e.target.value)}
                placeholder={t.caregiver.itemLabelPlaceholder}
                className="w-full rounded-xl border border-[var(--se-border)] bg-[var(--se-surface)] px-4 py-3 text-base text-[var(--se-text)]"
              />
            </div>

            <div>
              <label
                htmlFor="caregiver-label-te"
                className="mb-1.5 block text-sm font-semibold text-[var(--se-text-muted)]"
              >
                {t.caregiver.itemLabelTe}
              </label>
              <input
                id="caregiver-label-te"
                type="text"
                value={labelTe}
                onChange={(e) => setLabelTe(e.target.value)}
                placeholder="ఉదాహరణ: వేడి టీ"
                className="w-full rounded-xl border border-[var(--se-border)] bg-[var(--se-surface)] px-4 py-3 text-base text-[var(--se-text)]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="caregiver-phrase-en"
                className="mb-1.5 block text-sm font-semibold text-[var(--se-text-muted)]"
              >
                {t.caregiver.itemPhraseEn}
              </label>
              <input
                id="caregiver-phrase-en"
                type="text"
                value={phraseEn}
                onChange={(e) => setPhraseEn(e.target.value)}
                placeholder={t.caregiver.itemPhrasePlaceholder}
                className="w-full rounded-xl border border-[var(--se-border)] bg-[var(--se-surface)] px-4 py-3 text-base text-[var(--se-text)]"
              />
            </div>

            <div>
              <label
                htmlFor="caregiver-phrase-te"
                className="mb-1.5 block text-sm font-semibold text-[var(--se-text-muted)]"
              >
                {t.caregiver.itemPhraseTe}
              </label>
              <input
                id="caregiver-phrase-te"
                type="text"
                value={phraseTe}
                onChange={(e) => setPhraseTe(e.target.value)}
                placeholder="ఉదాహరణ: దయచేసి నాకు వేడి టీ ఇవ్వండి."
                className="w-full rounded-xl border border-[var(--se-border)] bg-[var(--se-surface)] px-4 py-3 text-base text-[var(--se-text)]"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="caregiver-category"
              className="mb-1.5 block text-sm font-semibold text-[var(--se-text-muted)]"
            >
              {t.caregiver.itemCategory}
            </label>
            <select
              id="caregiver-category"
              value={category}
              onChange={(e) => setCategory(e.target.value as CategoryId)}
              className="w-full rounded-xl border border-[var(--se-border)] bg-[var(--se-surface)] px-4 py-3 text-base text-[var(--se-text)] sm:max-w-xs"
            >
              {allCategoryOptions.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <span
              id="caregiver-symbol-label"
              className="mb-2 block text-sm font-semibold text-[var(--se-text-muted)]"
            >
              {t.caregiver.itemSymbol}
            </span>
            <div
              role="group"
              aria-labelledby="caregiver-symbol-label"
              className="flex flex-wrap gap-2"
            >
              {AVAILABLE_SYMBOLS.map((sym) => (
                <button
                  key={sym}
                  type="button"
                  onClick={() => setSymbol(sym)}
                  aria-label={sym}
                  aria-pressed={symbol === sym}
                  className={`se-btn flex h-12 w-12 items-center justify-center rounded-xl border-2 ${
                    symbol === sym
                      ? 'border-[var(--se-accent)] bg-[var(--se-surface-soft)] text-[var(--se-accent)]'
                      : 'border-[var(--se-border)] bg-[var(--se-surface)] text-[var(--se-text-muted)] hover:border-blue-400'
                  }`}
                >
                  <SymbolIcon name={sym} className="h-6 w-6" />
                </button>
              ))}
            </div>
          </div>

          {formError && (
            <p role="alert" className="text-sm font-semibold text-[var(--se-danger)]">
              {formError}
            </p>
          )}

          <div className="flex flex-wrap gap-3">
            <button
              type="submit"
              className="se-btn se-btn-primary se-btn-target inline-flex items-center gap-2 rounded-xl bg-[var(--se-accent)] px-5 py-3 font-bold text-[var(--se-accent-text)] hover:bg-[var(--se-accent-hover)]"
            >
              <Plus className="h-5 w-5" aria-hidden="true" />
              <span>
                {editingId ? t.caregiver.updateItemBtn : t.caregiver.saveItemBtn}
              </span>
            </button>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="se-btn se-btn-target rounded-xl border border-[var(--se-border)] bg-[var(--se-surface)] px-5 py-3 font-bold text-[var(--se-text)]"
              >
                {t.caregiver.cancelEditBtn}
              </button>
            )}
          </div>
        </form>
      </section>

      {/* Custom Items List */}
      <section
        aria-labelledby="custom-items-heading"
        className="se-card rounded-3xl border border-[var(--se-border)] bg-[var(--se-surface)] p-5 shadow-xs space-y-4"
      >
        <h2 id="custom-items-heading" className="text-lg font-bold text-[var(--se-text)]">
          {t.caregiver.customItemsTitle}
        </h2>
        {customItems.length === 0 ? (
          <p className="text-sm text-[var(--se-text-muted)]">{t.caregiver.noCustomItems}</p>
        ) : (
          <ul className="space-y-3">
            {customItems.map((item) => (
              <li
                key={item.id}
                className="se-card flex flex-col gap-3 rounded-2xl border border-[var(--se-border)] bg-[var(--se-surface-soft)] p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-center gap-3">
                  <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--se-surface)] text-[var(--se-accent)] border border-[var(--se-border)]">
                    <SymbolIcon name={item.symbol} className="h-6 w-6" />
                  </span>
                  <div>
                    <span className="text-xs font-bold text-[var(--se-accent)]">
                      {getCategoryLabel(item.category)}
                    </span>
                    <p className="font-bold text-[var(--se-text)]">
                      {item.label}
                      {item.labelTe ? ` / ${item.labelTe}` : ''}
                    </p>
                    <p className="text-sm text-[var(--se-text-muted)]">
                      {item.phrase}
                      {item.phraseTe ? ` / ${item.phraseTe}` : ''}
                    </p>
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => startEditItem(item)}
                    className="se-btn inline-flex items-center gap-1.5 rounded-xl border border-[var(--se-border)] bg-[var(--se-surface)] px-3 py-2 text-sm font-bold text-[var(--se-text)]"
                  >
                    <Pencil className="h-4 w-4" aria-hidden="true" />
                    <span>{t.phrases.editBtn}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeleteItem(item.id)}
                    className="se-btn inline-flex items-center gap-1.5 rounded-xl border border-red-300 bg-[var(--se-danger-soft)] px-3 py-2 text-sm font-bold text-[var(--se-danger)]"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                    <span>{t.caregiver.deleteItemBtn}</span>
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Manage Default Board Items (Hide / Restore / Reorder) */}
      <section
        aria-labelledby="manage-defaults-heading"
        className="se-card rounded-3xl border border-[var(--se-border)] bg-[var(--se-surface)] p-5 shadow-xs space-y-4"
      >
        <div>
          <h2 id="manage-defaults-heading" className="text-lg font-bold text-[var(--se-text)]">
            {t.caregiver.manageDefaultsTitle}
          </h2>
          <p className="text-sm text-[var(--se-text-muted)]">
            {t.caregiver.manageDefaultsDesc}
          </p>
        </div>

        <div>
          <label
            htmlFor="manage-default-cat-select"
            className="mb-1.5 block text-sm font-semibold text-[var(--se-text-muted)]"
          >
            {t.caregiver.itemCategory}
          </label>
          <select
            id="manage-default-cat-select"
            value={managedDefaultCategory}
            onChange={(e) => setManagedDefaultCategory(e.target.value as BuiltInCategoryId)}
            className="w-full rounded-xl border border-[var(--se-border)] bg-[var(--se-surface)] px-4 py-2.5 text-base text-[var(--se-text)] sm:max-w-xs"
          >
            {CATEGORIES.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {t.categories[cat.id]}
              </option>
            ))}
          </select>
        </div>

        <ul className="space-y-2.5">
          {orderedDefaultItems.map((item, idx) => {
            const label = getLocalizedItemLabel(item, preferences.language);
            const isHidden = hiddenDefaultSet.has(item.id);
            return (
              <li
                key={item.id}
                className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3 ${
                  isHidden
                    ? 'border-slate-300 bg-slate-100 opacity-75'
                    : 'border-[var(--se-border)] bg-[var(--se-surface)]'
                }`}
              >
                <div className="flex items-center gap-3">
                  <SymbolIcon
                    name={item.symbol}
                    className="h-5 w-5 text-[var(--se-accent)] shrink-0"
                  />
                  <span className="font-bold text-[var(--se-text)]">{label}</span>
                  {isHidden && (
                    <span className="rounded-lg bg-slate-200 px-2 py-0.5 text-xs font-bold text-slate-800">
                      {t.caregiver.hiddenBadge}
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() =>
                      void moveDefaultItem(managedDefaultCategory, item.id, 'up')
                    }
                    aria-label={`${t.caregiver.moveUpBtn}: ${label}`}
                    className="se-btn rounded-xl border border-[var(--se-border)] bg-[var(--se-surface)] p-2 text-[var(--se-text)] disabled:opacity-30"
                  >
                    <ArrowUp className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === orderedDefaultItems.length - 1}
                    onClick={() =>
                      void moveDefaultItem(managedDefaultCategory, item.id, 'down')
                    }
                    aria-label={`${t.caregiver.moveDownBtn}: ${label}`}
                    className="se-btn rounded-xl border border-[var(--se-border)] bg-[var(--se-surface)] p-2 text-[var(--se-text)] disabled:opacity-30"
                  >
                    <ArrowDown className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void toggleDefaultItemVisibility(item.id)}
                    aria-pressed={isHidden}
                    className="se-btn inline-flex items-center gap-1.5 rounded-xl border border-[var(--se-border)] bg-[var(--se-surface-soft)] px-3 py-2 text-xs font-bold text-[var(--se-text)]"
                  >
                    {isHidden ? (
                      <>
                        <Eye className="h-4 w-4" aria-hidden="true" />
                        <span>{t.caregiver.restoreItemBtn}</span>
                      </>
                    ) : (
                      <>
                        <EyeOff className="h-4 w-4" aria-hidden="true" />
                        <span>{t.caregiver.hideItemBtn}</span>
                      </>
                    )}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      {/* Manage Frequently Used Phrases (all phrases) */}
      <section
        aria-labelledby="frequent-phrases-heading"
        className="se-card rounded-3xl border border-[var(--se-border)] bg-[var(--se-surface)] p-5 shadow-xs space-y-4"
      >
        <h2 id="frequent-phrases-heading" className="text-lg font-bold text-[var(--se-text)]">
          {t.caregiver.frequentPhrasesTitle}
        </h2>
        <ul className="space-y-2">
          {phrases.map((item) => (
            <li
              key={item.id}
              className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--se-border)] bg-[var(--se-surface)] px-4 py-3"
            >
              <span className="font-semibold text-[var(--se-text)]">{item.text}</span>
              <button
                type="button"
                onClick={() =>
                  void updatePhrase({ ...item, isFrequent: !item.isFrequent })
                }
                aria-pressed={Boolean(item.isFrequent)}
                className={`se-btn inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold ${
                  item.isFrequent
                    ? 'border-amber-500 bg-amber-50 text-amber-950'
                    : 'border-[var(--se-border)] bg-[var(--se-surface-soft)] text-[var(--se-text-muted)]'
                }`}
              >
                <Star
                  className={`h-4 w-4 ${item.isFrequent ? 'fill-amber-500 text-amber-600' : ''}`}
                  aria-hidden="true"
                />
                <span>{t.caregiver.toggleFrequent}</span>
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
