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

export type CaregiverSlotNumber = 1 | 2 | 3 | 4;

export interface EmergencyCaregiver {
  slot: CaregiverSlotNumber;
  name: string;
  phone: string;
  email?: string;
  telegramChatId?: string;
  fcmToken?: string;
  notificationConsent?: boolean;
  updatedAt?: number;
}

export interface EmergencyUserContact {
  name: string;
  phone: string;
}

export interface EmergencyNetworkConfig {
  id: string;
  caregivers: EmergencyCaregiver[];
  userContact: EmergencyUserContact;
  updatedAt: number;
}

export type LocationStatus =
  | 'idle'
  | 'detecting'
  | 'detected'
  | 'denied'
  | 'unavailable'
  | 'manual';

export interface EmergencyLocation {
  status: LocationStatus;
  latitude?: number;
  longitude?: number;
  accuracy?: number;
  manualAddress?: string;
  mapsUrl?: string;
  errorMessage?: string;
  updatedAt?: number;
}

export type NotificationStatus =
  | 'idle'
  | 'sending'
  | 'sent'
  | 'failed'
  | 'not-configured'
  | 'offline'
  | 'skipped';

export interface CaregiverNotificationResult {
  slot: CaregiverSlotNumber;
  name: string;
  phone: string;
  status: NotificationStatus;
  providerMessageId?: string;
  error?: string;
  attemptedAt?: number;
}

export type CallAttemptStatus = 'not-called' | 'dialer-opened';

export type EmergencyWorkflowStatus =
  | 'idle'
  | 'locating'
  | 'notifying'
  | 'active'
  | 'partial'
  | 'attention-needed';

export interface ChannelStatusSummary {
  slot: number;
  status: string;
  error?: string;
}

export interface EmergencyAlertState {
  status: EmergencyWorkflowStatus;
  emergencyTypeId: string;
  emergencyTypeLabel: string;
  emergencyPhrase: string;
  triggeredAt: number | null;
  location: EmergencyLocation;
  notifications: CaregiverNotificationResult[];
  callStatuses: Record<CaregiverSlotNumber, CallAttemptStatus>;
  callQueueIndex: number | null;
  lastError?: string;
  channelResults?: {
    telegram: ChannelStatusSummary[];
    email: ChannelStatusSummary[];
    fcm: ChannelStatusSummary[];
    sms: ChannelStatusSummary[];
  };
}

export interface SmsServiceStatus {
  checked: boolean;
  configured: boolean;
  provider: string | null;
  message?: string;
}
