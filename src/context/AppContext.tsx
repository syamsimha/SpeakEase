import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { DEFAULT_BOARD_ITEMS } from '../data/boardItems';
import { CATEGORIES } from '../data/categories';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { useSpeech } from '../hooks/useSpeech';
import { getTranslations } from '../services/i18n';
import { buildSentenceFromTokens, type SentenceToken } from '../services/sentence';
import {
  clearAllRecentHistory,
  DEFAULT_PREFERENCES,
  DEFAULT_PROFILE,
  loadInitialData,
  removeCustomCategory,
  removeCustomItem,
  removeFavorite,
  removePhrase,
  saveCustomCategory,
  saveCustomItem,
  saveFavorite,
  savePhrase,
  saveProfile,
  saveRecentEntry,
} from '../services/storage';
import type {
  BuiltInCategoryId,
  CategoryId,
  CommunicationItem,
  CustomCategory,
  FavoriteEntry,
  RecentCommunicationEntry,
  SavedPhrase,
  SymbolName,
  UserMode,
  UserPreferences,
  UserProfile,
} from '../types';
import {
  AppContext,
  type ActiveCommunicationMessage,
  type AppContextValue,
  type CategoryDeletionStrategy,
  type ToastMessage,
} from './useApp';

export function AppProvider({ children }: { children: ReactNode }) {
  const [isReady, setIsReady] = useState(false);
  const [storageAvailable, setStorageAvailable] = useState(true);
  const [profile, setProfile] = useState<UserProfile>(DEFAULT_PROFILE);
  const [phrases, setPhrases] = useState<SavedPhrase[]>([]);
  const [customItems, setCustomItems] = useState<CommunicationItem[]>([]);
  const [favorites, setFavorites] = useState<FavoriteEntry[]>([]);
  const [recentHistory, setRecentHistory] = useState<RecentCommunicationEntry[]>([]);
  const [customCategories, setCustomCategories] = useState<CustomCategory[]>([]);
  const [activeMessage, setActiveMessage] = useState<ActiveCommunicationMessage | null>(
    null,
  );
  const [sentenceTokens, setSentenceTokens] = useState<SentenceToken[]>([]);
  const [manualSentenceText, setManualSentenceTextState] = useState('');
  const [isSentenceManuallyEdited, setIsSentenceManuallyEdited] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [emergencyOpen, setEmergencyOpen] = useState(false);

  const isOnline = useOnlineStatus();
  const preferences = profile.preferences;
  const t = useMemo(() => getTranslations(preferences.language), [preferences.language]);

  const sentenceText = useMemo(
    () =>
      isSentenceManuallyEdited
        ? manualSentenceText
        : buildSentenceFromTokens(sentenceTokens, preferences.language),
    [isSentenceManuallyEdited, manualSentenceText, sentenceTokens, preferences.language],
  );

  const speech = useSpeech(
    preferences.language,
    preferences.selectedVoice,
    preferences.speechRate,
  );

  useEffect(() => {
    const root = document.documentElement;
    root.lang = preferences.language === 'te' ? 'te' : 'en';
    root.dataset.fontSize = preferences.fontSize;
    root.dataset.buttonSize = preferences.buttonSize;
    root.dataset.highContrast = String(preferences.highContrast);
    root.dataset.reducedMotion = String(preferences.reducedMotion);
  }, [preferences]);

  useEffect(() => {
    let active = true;
    loadInitialData().then((data) => {
      if (!active) return;
      setProfile(data.profile);
      setPhrases(data.phrases);
      setCustomItems(data.customItems);
      setFavorites(data.favorites);
      setRecentHistory(data.recentHistory);
      setCustomCategories(data.customCategories);
      setStorageAvailable(data.storageAvailable);
      setIsReady(true);
    });
    return () => {
      active = false;
    };
  }, []);

  const showToast = useCallback(
    (text: string, variant: 'success' | 'error' | 'info' = 'success') => {
      setToast({ id: Date.now(), text, variant });
    },
    [],
  );

  const dismissToast = useCallback(() => {
    setToast(null);
  }, []);

  const clearActiveMessage = useCallback(() => {
    setActiveMessage(null);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => {
      setToast(null);
    }, 4000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const persistProfileUpdate = useCallback(
    async (updater: (prev: UserProfile) => UserProfile) => {
      let persistedProfile: UserProfile | null = null;
      setProfile((prev) => {
        const next = updater(prev);
        persistedProfile = next;
        return next;
      });
      if (persistedProfile) {
        const ok = await saveProfile(persistedProfile);
        if (!ok) setStorageAvailable(false);
      }
    },
    [],
  );

  const updatePreferences = useCallback(
    async (patch: Partial<UserPreferences>) => {
      await persistProfileUpdate((prev) => ({
        ...prev,
        preferences: {
          ...prev.preferences,
          ...patch,
        },
      }));
    },
    [persistProfileUpdate],
  );

  const completeSetup = useCallback(
    async (userMode: UserMode, patch?: Partial<UserPreferences>) => {
      await persistProfileUpdate((prev) => ({
        ...prev,
        userMode,
        setupCompleted: true,
        preferences: {
          ...prev.preferences,
          ...patch,
        },
      }));
    },
    [persistProfileUpdate],
  );

  const resetAccessibilityDefaults = useCallback(async () => {
    await persistProfileUpdate((prev) => ({
      ...prev,
      preferences: {
        ...DEFAULT_PREFERENCES,
        language: prev.preferences.language,
      },
    }));
  }, [persistProfileUpdate]);

  const toggleDefaultItemVisibility = useCallback(
    async (itemId: string) => {
      await persistProfileUpdate((prev) => {
        const current = prev.hiddenDefaultItemIds ?? [];
        const exists = current.includes(itemId);
        const nextHidden = exists
          ? current.filter((id) => id !== itemId)
          : [...current, itemId];
        return {
          ...prev,
          hiddenDefaultItemIds: nextHidden,
        };
      });
    },
    [persistProfileUpdate],
  );

  const moveDefaultItem = useCallback(
    async (categoryId: CategoryId, itemId: string, direction: 'up' | 'down') => {
      await persistProfileUpdate((prev) => {
        const defaultsInCat = DEFAULT_BOARD_ITEMS.filter(
          (i) => i.category === categoryId,
        );
        const baseIds = defaultsInCat.map((i) => i.id);
        const savedOrder = prev.defaultItemOrder?.[categoryId] ?? [];
        const orderedIds = [
          ...savedOrder.filter((id) => baseIds.includes(id)),
          ...baseIds.filter((id) => !savedOrder.includes(id)),
        ];

        const idx = orderedIds.indexOf(itemId);
        if (idx === -1) return prev;
        const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
        if (targetIdx < 0 || targetIdx >= orderedIds.length) return prev;

        const nextOrder = [...orderedIds];
        const [moved] = nextOrder.splice(idx, 1);
        nextOrder.splice(targetIdx, 0, moved);

        return {
          ...prev,
          defaultItemOrder: {
            ...(prev.defaultItemOrder ?? {}),
            [categoryId]: nextOrder,
          },
        };
      });
    },
    [persistProfileUpdate],
  );

  const addPhrase = useCallback(
    async (text: string, category: CategoryId, isFrequent = false): Promise<boolean> => {
      const trimmed = text.trim();
      if (!trimmed) return false;
      const newPhrase: SavedPhrase = {
        id: `phrase-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        text: trimmed,
        category,
        createdAt: Date.now(),
        language: preferences.language,
        isFrequent,
      };
      setPhrases((prev) => [newPhrase, ...prev]);
      const ok = await savePhrase(newPhrase);
      if (!ok) setStorageAvailable(false);
      return ok;
    },
    [preferences.language],
  );

  const updatePhrase = useCallback(async (phrase: SavedPhrase): Promise<boolean> => {
    setPhrases((prev) => prev.map((p) => (p.id === phrase.id ? phrase : p)));
    const ok = await savePhrase(phrase);
    if (!ok) setStorageAvailable(false);
    return ok;
  }, []);

  const deletePhrase = useCallback(async (id: string): Promise<boolean> => {
    setPhrases((prev) => prev.filter((p) => p.id !== id));
    const ok = await removePhrase(id);
    if (!ok) setStorageAvailable(false);
    return ok;
  }, []);

  const addOrUpdateCustomItem = useCallback(
    async (item: CommunicationItem): Promise<boolean> => {
      setCustomItems((prev) => {
        const exists = prev.some((i) => i.id === item.id);
        return exists ? prev.map((i) => (i.id === item.id ? item : i)) : [item, ...prev];
      });
      const ok = await saveCustomItem(item);
      if (!ok) setStorageAvailable(false);
      return ok;
    },
    [],
  );

  const deleteCustomItem = useCallback(async (id: string): Promise<boolean> => {
    setCustomItems((prev) => prev.filter((i) => i.id !== id));
    const ok = await removeCustomItem(id);
    if (!ok) setStorageAvailable(false);
    return ok;
  }, []);

  const addOrUpdateCustomCategory = useCallback(
    async (cat: CustomCategory): Promise<boolean> => {
      setCustomCategories((prev) => {
        const exists = prev.some((c) => c.id === cat.id);
        return exists ? prev.map((c) => (c.id === cat.id ? cat : c)) : [...prev, cat];
      });
      const ok = await saveCustomCategory(cat);
      if (!ok) setStorageAvailable(false);
      return ok;
    },
    [],
  );

  const deleteCustomCategory = useCallback(
    async (id: string, strategy?: CategoryDeletionStrategy): Promise<boolean> => {
      const affectedItems = customItems.filter((item) => item.category === id);
      const affectedPhrases = phrases.filter((p) => p.category === id);

      if (strategy?.mode === 'reassign') {
        const target = strategy.targetCategoryId;
        for (const item of affectedItems) {
          const updated = { ...item, category: target };
          const ok = await saveCustomItem(updated);
          if (!ok) setStorageAvailable(false);
        }
        setCustomItems((prev) =>
          prev.map((item) =>
            item.category === id ? { ...item, category: target } : item,
          ),
        );

        for (const phrase of affectedPhrases) {
          const updated = { ...phrase, category: target };
          const ok = await savePhrase(updated);
          if (!ok) setStorageAvailable(false);
        }
        setPhrases((prev) =>
          prev.map((p) => (p.category === id ? { ...p, category: target } : p)),
        );
      } else if (strategy?.mode === 'delete-items') {
        for (const item of affectedItems) {
          const ok = await removeCustomItem(item.id);
          if (!ok) setStorageAvailable(false);
        }
        setCustomItems((prev) => prev.filter((item) => item.category !== id));

        for (const phrase of affectedPhrases) {
          const ok = await removePhrase(phrase.id);
          if (!ok) setStorageAvailable(false);
        }
        setPhrases((prev) => prev.filter((p) => p.category !== id));
      }

      setCustomCategories((prev) => prev.filter((c) => c.id !== id));
      const ok = await removeCustomCategory(id);
      if (!ok) setStorageAvailable(false);
      return ok;
    },
    [customItems, phrases],
  );

  const getCategoryLabel = useCallback(
    (categoryId: CategoryId): string => {
      if (CATEGORIES.some((c) => c.id === categoryId)) {
        return t.categories[categoryId as BuiltInCategoryId];
      }
      const custom = customCategories.find((c) => c.id === categoryId);
      if (custom) {
        return preferences.language === 'te' && custom.nameTe
          ? custom.nameTe
          : custom.name;
      }
      return t.categories.daily;
    },
    [customCategories, preferences.language, t.categories],
  );

  const isFavorite = useCallback(
    (kind: 'item' | 'phrase', refId: string): boolean => {
      const favId = `${kind}:${refId}`;
      return favorites.some((f) => f.id === favId);
    },
    [favorites],
  );

  const toggleFavoriteItem = useCallback(
    async (item: CommunicationItem) => {
      const favId = `item:${item.id}`;
      const existing = favorites.find((f) => f.id === favId);
      if (existing) {
        setFavorites((prev) => prev.filter((f) => f.id !== favId));
        const ok = await removeFavorite(favId);
        if (!ok) setStorageAvailable(false);
        showToast(t.favorites.removedSuccess, 'info');
      } else {
        const entry: FavoriteEntry = {
          id: favId,
          kind: 'item',
          refId: item.id,
          label: item.label,
          labelTe: item.labelTe,
          phrase: item.phrase,
          phraseTe: item.phraseTe,
          symbol: item.symbol,
          category: item.category,
          createdAt: Date.now(),
        };
        setFavorites((prev) => [entry, ...prev]);
        const ok = await saveFavorite(entry);
        if (!ok) setStorageAvailable(false);
        showToast(t.favorites.addedSuccess, 'success');
      }
    },
    [favorites, showToast, t.favorites.addedSuccess, t.favorites.removedSuccess],
  );

  const toggleFavoritePhrase = useCallback(
    async (phrase: SavedPhrase) => {
      const favId = `phrase:${phrase.id}`;
      const existing = favorites.find((f) => f.id === favId);
      if (existing) {
        setFavorites((prev) => prev.filter((f) => f.id !== favId));
        const ok = await removeFavorite(favId);
        if (!ok) setStorageAvailable(false);
        showToast(t.favorites.removedSuccess, 'info');
      } else {
        const entry: FavoriteEntry = {
          id: favId,
          kind: 'phrase',
          refId: phrase.id,
          label: phrase.text,
          phrase: phrase.text,
          category: phrase.category,
          createdAt: Date.now(),
        };
        setFavorites((prev) => [entry, ...prev]);
        const ok = await saveFavorite(entry);
        if (!ok) setStorageAvailable(false);
        showToast(t.favorites.addedSuccess, 'success');
      }
    },
    [favorites, showToast, t.favorites.addedSuccess, t.favorites.removedSuccess],
  );

  const removeFavoriteById = useCallback(
    async (id: string) => {
      setFavorites((prev) => prev.filter((f) => f.id !== id));
      const ok = await removeFavorite(id);
      if (!ok) setStorageAvailable(false);
      showToast(t.favorites.removedSuccess, 'info');
    },
    [showToast, t.favorites.removedSuccess],
  );

  const speakCommunication = useCallback(
    (
      text: string,
      meta?: {
        label?: string;
        labelTe?: string;
        phraseTe?: string;
        symbol?: SymbolName;
        recordRecent?: boolean;
      },
    ): boolean => {
      const trimmed = text.trim();
      if (!trimmed) return false;

      setActiveMessage({ text: trimmed, symbol: meta?.symbol });

      if (meta?.recordRecent !== false) {
        const entry: RecentCommunicationEntry = {
          id: `recent-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          label: meta?.label ?? trimmed,
          labelTe: meta?.labelTe,
          phrase: trimmed,
          phraseTe: meta?.phraseTe,
          symbol: meta?.symbol,
          usedAt: Date.now(),
        };
        setRecentHistory((prev) => {
          const deduped = prev.filter((item) => item.phrase !== trimmed);
          return [entry, ...deduped].slice(0, 12);
        });
        void saveRecentEntry(entry).then((ok) => {
          if (!ok) setStorageAvailable(false);
        });
      }

      return speech.speak(trimmed);
    },
    [speech],
  );

  const clearRecentHistory = useCallback(async () => {
    setRecentHistory([]);
    const ok = await clearAllRecentHistory();
    if (!ok) setStorageAvailable(false);
    showToast(t.home.historyCleared, 'info');
  }, [showToast, t.home.historyCleared]);

  const addSentenceToken = useCallback(
    (token: SentenceToken) => {
      setSentenceTokens((prev) => [...prev, token]);
      if (isSentenceManuallyEdited) {
        const tokenWord =
          preferences.language === 'te' && token.labelTe ? token.labelTe : token.label;
        setManualSentenceTextState((prevText) => {
          const trimmed = prevText.trim();
          return trimmed ? `${trimmed} ${tokenWord}` : tokenWord;
        });
      }
    },
    [isSentenceManuallyEdited, preferences.language],
  );

  const removeSentenceTokenAt = useCallback((index: number) => {
    setSentenceTokens((prev) => prev.filter((_, i) => i !== index));
  }, []);

  const moveSentenceToken = useCallback((fromIndex: number, toIndex: number) => {
    setSentenceTokens((prev) => {
      if (
        fromIndex < 0 ||
        toIndex < 0 ||
        fromIndex >= prev.length ||
        toIndex >= prev.length ||
        fromIndex === toIndex
      ) {
        return prev;
      }
      const next = [...prev];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      return next;
    });
  }, []);

  const setManualSentenceText = useCallback((text: string) => {
    setIsSentenceManuallyEdited(true);
    setManualSentenceTextState(text);
  }, []);

  const clearSentenceTokens = useCallback(() => {
    setSentenceTokens([]);
    setManualSentenceTextState('');
    setIsSentenceManuallyEdited(false);
  }, []);

  const defaultItemsForCategoryOrdered = useCallback(
    (categoryId: CategoryId): CommunicationItem[] => {
      const defaults = DEFAULT_BOARD_ITEMS.filter((i) => i.category === categoryId);
      const savedOrder = profile.defaultItemOrder?.[categoryId];
      if (!savedOrder || savedOrder.length === 0) {
        return defaults;
      }
      const byId = new Map(defaults.map((i) => [i.id, i]));
      const ordered: CommunicationItem[] = [];
      for (const id of savedOrder) {
        const item = byId.get(id);
        if (item) {
          ordered.push(item);
          byId.delete(id);
        }
      }
      for (const remaining of byId.values()) {
        ordered.push(remaining);
      }
      return ordered;
    },
    [profile.defaultItemOrder],
  );

  const visibleBoardItemsForCategory = useCallback(
    (categoryId: CategoryId): CommunicationItem[] => {
      const hidden = new Set(profile.hiddenDefaultItemIds ?? []);
      const orderedDefaults = defaultItemsForCategoryOrdered(categoryId).filter(
        (item) => !hidden.has(item.id),
      );
      const customInCat = customItems.filter((item) => item.category === categoryId);
      return [...customInCat, ...orderedDefaults];
    },
    [customItems, defaultItemsForCategoryOrdered, profile.hiddenDefaultItemIds],
  );

  const allBoardItems = useMemo(
    () => [...customItems, ...DEFAULT_BOARD_ITEMS],
    [customItems],
  );

  const value: AppContextValue = {
    isReady,
    storageAvailable,
    isOnline,
    profile,
    preferences,
    t,
    phrases,
    customItems,
    allBoardItems,
    visibleBoardItemsForCategory,
    defaultItemsForCategoryOrdered,
    favorites,
    recentHistory,
    customCategories,
    activeMessage,
    sentenceTokens,
    sentenceText,
    isSentenceManuallyEdited,
    toast,
    emergencyOpen,
    setEmergencyOpen,
    showToast,
    dismissToast,
    clearActiveMessage,
    updatePreferences,
    completeSetup,
    resetAccessibilityDefaults,
    addPhrase,
    updatePhrase,
    deletePhrase,
    addOrUpdateCustomItem,
    deleteCustomItem,
    toggleDefaultItemVisibility,
    moveDefaultItem,
    addOrUpdateCustomCategory,
    deleteCustomCategory,
    getCategoryLabel,
    isFavorite,
    toggleFavoriteItem,
    toggleFavoritePhrase,
    removeFavoriteById,
    speakCommunication,
    clearRecentHistory,
    addSentenceToken,
    removeSentenceTokenAt,
    moveSentenceToken,
    setManualSentenceText,
    clearSentenceTokens,
    speech,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}
