import { createContext, useContext } from 'react';
import type { TranslationDictionary } from '../data/translations';
import type { SpeechIssue } from '../hooks/useSpeech';
import type { EscalationRecord } from '../services/integrationApi';
import type { SentenceToken } from '../services/sentence';
import type {
  CaregiverSlotNumber,
  CategoryId,
  CommunicationItem,
  CustomCategory,
  EmergencyAlertState,
  EmergencyCaregiver,
  EmergencyLocation,
  EmergencyNetworkConfig,
  EmergencyUserContact,
  FavoriteEntry,
  Language,
  RecentCommunicationEntry,
  SavedPhrase,
  SmsServiceStatus,
  SymbolName,
  UserMode,
  UserPreferences,
  UserProfile,
} from '../types';

export interface ToastMessage {
  id: number;
  text: string;
  variant: 'success' | 'error' | 'info';
}

export interface ActiveCommunicationMessage {
  text: string;
  symbol?: SymbolName;
}

export type CategoryDeletionStrategy =
  | { mode: 'reassign'; targetCategoryId: CategoryId }
  | { mode: 'delete-items' };

export interface AppContextValue {
  isReady: boolean;
  storageAvailable: boolean;
  isOnline: boolean;
  profile: UserProfile;
  preferences: UserPreferences;
  t: TranslationDictionary;
  phrases: SavedPhrase[];
  customItems: CommunicationItem[];
  allBoardItems: CommunicationItem[];
  visibleBoardItemsForCategory: (categoryId: CategoryId) => CommunicationItem[];
  defaultItemsForCategoryOrdered: (categoryId: CategoryId) => CommunicationItem[];
  favorites: FavoriteEntry[];
  recentHistory: RecentCommunicationEntry[];
  customCategories: CustomCategory[];
  activeMessage: ActiveCommunicationMessage | null;
  sentenceTokens: SentenceToken[];
  sentenceText: string;
  isSentenceManuallyEdited: boolean;
  toast: ToastMessage | null;
  emergencyOpen: boolean;
  setEmergencyOpen: (open: boolean) => void;
  emergencyNetwork: EmergencyNetworkConfig;
  emergencyAlert: EmergencyAlertState;
  smsServiceStatus: SmsServiceStatus;
  saveEmergencyCaregiver: (caregiver: EmergencyCaregiver) => Promise<boolean>;
  clearEmergencyCaregiver: (slot: CaregiverSlotNumber) => Promise<boolean>;
  saveEmergencyUserContact: (contact: EmergencyUserContact) => Promise<boolean>;
  refreshSmsServiceStatus: () => Promise<void>;
  triggerEmergencyWorkflow: (item: {
    id: string;
    label: string;
    phrase: string;
  }) => Promise<void>;
  detectEmergencyLocation: () => Promise<EmergencyLocation>;
  setManualEmergencyLocation: (address: string) => void;
  retryEmergencyNotifications: (overrideLocation?: EmergencyLocation) => Promise<void>;
  markCaregiverDialerOpened: (slot: CaregiverSlotNumber) => void;
  startCallAllQueue: () => void;
  setCallAllQueueIndex: (index: number | null) => void;
  clearEmergencyAlert: () => void;
  applyEscalationResult: (record: EscalationRecord) => void;
  showToast: (text: string, variant?: 'success' | 'error' | 'info') => void;
  dismissToast: () => void;
  clearActiveMessage: () => void;
  updatePreferences: (patch: Partial<UserPreferences>) => Promise<void>;
  completeSetup: (userMode: UserMode, patch?: Partial<UserPreferences>) => Promise<void>;
  resetAccessibilityDefaults: () => Promise<void>;
  addPhrase: (text: string, category: CategoryId, isFrequent?: boolean) => Promise<boolean>;
  updatePhrase: (phrase: SavedPhrase) => Promise<boolean>;
  deletePhrase: (id: string) => Promise<boolean>;
  addOrUpdateCustomItem: (item: CommunicationItem) => Promise<boolean>;
  deleteCustomItem: (id: string) => Promise<boolean>;
  toggleDefaultItemVisibility: (itemId: string) => Promise<void>;
  moveDefaultItem: (
    categoryId: CategoryId,
    itemId: string,
    direction: 'up' | 'down',
  ) => Promise<void>;
  addOrUpdateCustomCategory: (cat: CustomCategory) => Promise<boolean>;
  deleteCustomCategory: (
    id: string,
    strategy?: CategoryDeletionStrategy,
  ) => Promise<boolean>;
  getCategoryLabel: (categoryId: CategoryId) => string;
  isFavorite: (kind: 'item' | 'phrase', refId: string) => boolean;
  toggleFavoriteItem: (item: CommunicationItem) => Promise<void>;
  toggleFavoritePhrase: (phrase: SavedPhrase) => Promise<void>;
  removeFavoriteById: (id: string) => Promise<void>;
  speakCommunication: (
    text: string,
    meta?: {
      label?: string;
      labelTe?: string;
      phraseTe?: string;
      symbol?: SymbolName;
      recordRecent?: boolean;
    },
  ) => boolean;
  clearRecentHistory: () => Promise<void>;
  addSentenceToken: (token: SentenceToken) => void;
  removeSentenceTokenAt: (index: number) => void;
  moveSentenceToken: (fromIndex: number, toIndex: number) => void;
  setManualSentenceText: (text: string) => void;
  clearSentenceTokens: () => void;
  speech: {
    voices: SpeechSynthesisVoice[];
    isSpeaking: boolean;
    speechIssue: SpeechIssue;
    lastSpokenText: string;
    speechSupported: boolean;
    speak: (text: string) => boolean;
    stop: () => void;
    dismissIssue: () => void;
  };
}

export const AppContext = createContext<AppContextValue | null>(null);

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp must be used inside AppProvider');
  }
  return ctx;
}

export function getLocalizedItemLabel(item: CommunicationItem, language: Language): string {
  if (language === 'te' && item.labelTe) return item.labelTe;
  return item.label;
}

export function getLocalizedItemPhrase(item: CommunicationItem, language: Language): string {
  if (language === 'te' && item.phraseTe) return item.phraseTe;
  return item.phrase;
}
