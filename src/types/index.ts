export type Language = 'en' | 'te';

export type UserMode = 'user' | 'caregiver';

export type FontSize = 'normal' | 'large' | 'xlarge';

export type ButtonSize = 'normal' | 'large' | 'xlarge';

export type BuiltInCategoryId =
  | 'water'
  | 'food'
  | 'bathroom'
  | 'help'
  | 'feelings'
  | 'health'
  | 'people'
  | 'daily'
  | 'social'
  | 'emergency';

export type CategoryId = BuiltInCategoryId | (string & {});

export type SymbolName =
  | 'droplet'
  | 'utensils'
  | 'bath'
  | 'hand-helping'
  | 'heart'
  | 'stethoscope'
  | 'users'
  | 'sun'
  | 'message-circle'
  | 'alert-triangle'
  | 'cup-soda'
  | 'coffee'
  | 'apple'
  | 'banana'
  | 'milk'
  | 'wheat'
  | 'smile'
  | 'frown'
  | 'angry'
  | 'alert-circle'
  | 'battery-low'
  | 'sparkles'
  | 'pill'
  | 'activity'
  | 'bed'
  | 'moon'
  | 'trees'
  | 'user'
  | 'clock'
  | 'thumbs-up'
  | 'thumbs-down'
  | 'phone'
  | 'home'
  | 'hand'
  | 'volume-2'
  | 'help-circle'
  | 'shield-alert';

export interface CommunicationItem {
  id: string;
  label: string;
  labelTe?: string;
  symbol: SymbolName;
  phrase: string;
  phraseTe?: string;
  category: CategoryId;
  language: Language | 'both';
  isCustom?: boolean;
  isFrequent?: boolean;
}

export interface SavedPhrase {
  id: string;
  text: string;
  category: CategoryId;
  createdAt: number;
  language?: Language;
  isFrequent?: boolean;
}

export interface FavoriteEntry {
  id: string;
  kind: 'item' | 'phrase';
  refId: string;
  label: string;
  labelTe?: string;
  phrase: string;
  phraseTe?: string;
  symbol?: SymbolName;
  category: CategoryId;
  createdAt: number;
}

export interface RecentCommunicationEntry {
  id: string;
  label: string;
  labelTe?: string;
  phrase: string;
  phraseTe?: string;
  symbol?: SymbolName;
  usedAt: number;
}

export interface CustomCategory {
  id: string;
  name: string;
  nameTe?: string;
  symbol: SymbolName;
  createdAt: number;
}

export interface UserPreferences {
  language: Language;
  fontSize: FontSize;
  highContrast: boolean;
  reducedMotion: boolean;
  buttonSize: ButtonSize;
  selectedVoice: string;
  speechRate: number;
  symbolMode: 'symbols' | 'text';
}

export interface UserProfile {
  id: string;
  userMode: UserMode;
  setupCompleted: boolean;
  preferences: UserPreferences;
  hiddenDefaultItemIds?: string[];
  defaultItemOrder?: Record<string, string[]>;
}

export interface CategoryDefinition {
  id: BuiltInCategoryId;
  symbol: SymbolName;
  colorClass: string;
  bgClass: string;
  borderClass: string;
  isEmergency?: boolean;
}
