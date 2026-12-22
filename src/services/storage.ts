import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import { DEFAULT_SAVED_PHRASES } from '../data/defaultPhrases';
import type {
  CaregiverSlotNumber,
  CommunicationItem,
  CustomCategory,
  EmergencyCaregiver,
  EmergencyNetworkConfig,
  FavoriteEntry,
  RecentCommunicationEntry,
  SavedPhrase,
  UserPreferences,
  UserProfile,
} from '../types';

interface SpeakEaseDB extends DBSchema {
  profile: {
    key: string;
    value: UserProfile;
  };
  phrases: {
    key: string;
    value: SavedPhrase;
  };
  customItems: {
    key: string;
    value: CommunicationItem;
  };
  meta: {
    key: string;
    value: { key: string; value: boolean };
  };
  favorites: {
    key: string;
    value: FavoriteEntry;
  };
  recentHistory: {
    key: string;
    value: RecentCommunicationEntry;
  };
  customCategories: {
    key: string;
    value: CustomCategory;
  };
  emergencyNetwork: {
    key: string;
    value: EmergencyNetworkConfig;
  };
  cryptoKeys: {
    key: string;
    value: { id: string; key: CryptoKey };
  };
}

const DB_NAME = 'speakease-db';
const DB_VERSION = 3;
const PROFILE_KEY = 'active-profile';
const SEEDED_KEY = 'phrases-seeded';
const EMERGENCY_NETWORK_KEY = 'active-emergency-network';
const EMERGENCY_CRYPTO_KEY_ID = 'emergency-aes-key';
const MAX_RECENT_HISTORY = 12;

export const CAREGIVER_SLOTS: CaregiverSlotNumber[] = [1, 2, 3, 4];

export function createDefaultEmergencyNetwork(): EmergencyNetworkConfig {
  return {
    id: EMERGENCY_NETWORK_KEY,
    caregivers: CAREGIVER_SLOTS.map((slot) => ({
      slot,
      name: '',
      phone: '',
    })),
    userContact: {
      name: '',
      phone: '',
    },
    updatedAt: 0,
  };
}

function normalizeStoredEmergencyNetwork(
  raw: unknown,
): EmergencyNetworkConfig {
  const base = createDefaultEmergencyNetwork();
  if (!raw || typeof raw !== 'object') return base;
  const obj = raw as Partial<EmergencyNetworkConfig>;

  const rawCaregivers = Array.isArray(obj.caregivers) ? obj.caregivers : [];
  const caregivers: EmergencyCaregiver[] = CAREGIVER_SLOTS.map((slot) => {
    const match = rawCaregivers.find(
      (c): c is EmergencyCaregiver =>
        Boolean(c && typeof c === 'object' && Number(c.slot) === slot),
    );
    return {
      slot,
      name: typeof match?.name === 'string' ? match.name.trim() : '',
      phone: typeof match?.phone === 'string' ? match.phone.trim() : '',
      email:
        typeof match?.email === 'string' && match.email.trim()
          ? match.email.trim()
          : undefined,
      telegramChatId:
        typeof match?.telegramChatId === 'string' && match.telegramChatId.trim()
          ? match.telegramChatId.trim()
          : undefined,
      fcmToken:
        typeof match?.fcmToken === 'string' && match.fcmToken.trim()
          ? match.fcmToken.trim()
          : undefined,
      notificationConsent:
        typeof match?.notificationConsent === 'boolean'
          ? match.notificationConsent
          : undefined,
      updatedAt:
        typeof match?.updatedAt === 'number' ? match.updatedAt : undefined,
    };
  });

  const userContact = {
    name:
      typeof obj.userContact?.name === 'string'
        ? obj.userContact.name.trim()
        : '',
    phone:
      typeof obj.userContact?.phone === 'string'
        ? obj.userContact.phone.trim()
        : '',
  };

  return {
    id: EMERGENCY_NETWORK_KEY,
    caregivers,
    userContact,
    updatedAt: typeof obj.updatedAt === 'number' ? obj.updatedAt : 0,
  };
}

interface EncryptedEmergencyRecord {
  id: string;
  encrypted: true;
  iv: number[];
  ciphertext: number[];
  updatedAt: number;
}

function isEncryptedRecord(value: unknown): value is EncryptedEmergencyRecord {
  if (!value || typeof value !== 'object') return false;
  const v = value as Partial<EncryptedEmergencyRecord>;
  return (
    v.encrypted === true &&
    Array.isArray(v.iv) &&
    Array.isArray(v.ciphertext)
  );
}

async function getOrCreateEmergencyCryptoKey(
  db: IDBPDatabase<SpeakEaseDB>,
): Promise<CryptoKey | null> {
  try {
    if (
      typeof globalThis.crypto === 'undefined' ||
      !globalThis.crypto.subtle ||
      typeof globalThis.crypto.getRandomValues !== 'function'
    ) {
      return null;
    }
    const existing = await db.get('cryptoKeys', EMERGENCY_CRYPTO_KEY_ID);
    if (existing?.key) return existing.key;
    const key = await globalThis.crypto.subtle.generateKey(
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt'],
    );
    await db.put('cryptoKeys', { id: EMERGENCY_CRYPTO_KEY_ID, key });
    return key;
  } catch {
    return null;
  }
}

async function encryptEmergencyPayload(
  db: IDBPDatabase<SpeakEaseDB>,
  config: EmergencyNetworkConfig,
): Promise<EmergencyNetworkConfig | EncryptedEmergencyRecord> {
  const key = await getOrCreateEmergencyCryptoKey(db);
  if (!key) return config;
  try {
    const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
    const encoded = new TextEncoder().encode(JSON.stringify(config));
    const buffer = await globalThis.crypto.subtle.encrypt(
      { name: 'AES-GCM', iv },
      key,
      encoded,
    );
    return {
      id: EMERGENCY_NETWORK_KEY,
      encrypted: true,
      iv: Array.from(iv),
      ciphertext: Array.from(new Uint8Array(buffer)),
      updatedAt: config.updatedAt,
    };
  } catch {
    return config;
  }
}

async function decryptEmergencyPayload(
  db: IDBPDatabase<SpeakEaseDB>,
  stored: unknown,
): Promise<EmergencyNetworkConfig> {
  if (!stored) return createDefaultEmergencyNetwork();
  if (!isEncryptedRecord(stored)) {
    return normalizeStoredEmergencyNetwork(stored);
  }
  const key = await getOrCreateEmergencyCryptoKey(db);
  if (!key) return createDefaultEmergencyNetwork();
  try {
    const iv = new Uint8Array(stored.iv);
    const data = new Uint8Array(stored.ciphertext);
    const decrypted = await globalThis.crypto.subtle.decrypt(
      { name: 'AES-GCM', iv },
      key,
      data,
    );
    const parsed = JSON.parse(new TextDecoder().decode(decrypted));
    return normalizeStoredEmergencyNetwork(parsed);
  } catch {
    return createDefaultEmergencyNetwork();
  }
}

export const DEFAULT_PREFERENCES: UserPreferences = {
  language: 'en',
  fontSize: 'normal',
  highContrast: false,
  reducedMotion: false,
  buttonSize: 'large',
  selectedVoice: '',
  speechRate: 1,
  symbolMode: 'symbols',
};

export const DEFAULT_PROFILE: UserProfile = {
  id: PROFILE_KEY,
  userMode: 'user',
  setupCompleted: false,
  preferences: DEFAULT_PREFERENCES,
  hiddenDefaultItemIds: [],
  defaultItemOrder: {},
};

let dbPromise: Promise<IDBPDatabase<SpeakEaseDB>> | null = null;

function getDB(): Promise<IDBPDatabase<SpeakEaseDB>> {
  if (!dbPromise) {
    dbPromise = openDB<SpeakEaseDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('profile')) {
          db.createObjectStore('profile', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('phrases')) {
          db.createObjectStore('phrases', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('customItems')) {
          db.createObjectStore('customItems', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('meta')) {
          db.createObjectStore('meta', { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains('favorites')) {
          db.createObjectStore('favorites', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('recentHistory')) {
          db.createObjectStore('recentHistory', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('customCategories')) {
          db.createObjectStore('customCategories', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('emergencyNetwork')) {
          db.createObjectStore('emergencyNetwork', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('cryptoKeys')) {
          db.createObjectStore('cryptoKeys', { keyPath: 'id' });
        }
      },
    });
  }
  return dbPromise;
}

export async function resetDBConnectionForTests(): Promise<void> {
  if (dbPromise) {
    try {
      const db = await dbPromise;
      db.close();
    } catch {
      // Ignore close errors in tests
    }
    dbPromise = null;
  }
}

export async function loadInitialData(): Promise<{
  profile: UserProfile;
  phrases: SavedPhrase[];
  customItems: CommunicationItem[];
  favorites: FavoriteEntry[];
  recentHistory: RecentCommunicationEntry[];
  customCategories: CustomCategory[];
  emergencyNetwork: EmergencyNetworkConfig;
  storageAvailable: boolean;
}> {
  try {
    const db = await getDB();
    const storedProfile = await db.get('profile', PROFILE_KEY);
    const profile: UserProfile = storedProfile
      ? {
          ...DEFAULT_PROFILE,
          ...storedProfile,
          hiddenDefaultItemIds: Array.isArray(storedProfile.hiddenDefaultItemIds)
            ? storedProfile.hiddenDefaultItemIds.filter((id) => typeof id === 'string')
            : [],
          defaultItemOrder:
            storedProfile.defaultItemOrder &&
            typeof storedProfile.defaultItemOrder === 'object'
              ? storedProfile.defaultItemOrder
              : {},
          preferences: {
            ...DEFAULT_PREFERENCES,
            ...(storedProfile.preferences ?? {}),
          },
        }
      : DEFAULT_PROFILE;

    const seededFlag = await db.get('meta', SEEDED_KEY);
    const rawPhrases = await db.getAll('phrases');
    let phrases = rawPhrases.filter(
      (p): p is SavedPhrase =>
        Boolean(p && typeof p.id === 'string' && typeof p.text === 'string' && p.text.trim()),
    );

    if (!seededFlag) {
      const tx = db.transaction(['phrases', 'meta'], 'readwrite');
      for (const phrase of DEFAULT_SAVED_PHRASES) {
        await tx.objectStore('phrases').put(phrase);
      }
      await tx.objectStore('meta').put({ key: SEEDED_KEY, value: true });
      await tx.done;
      phrases = [...DEFAULT_SAVED_PHRASES];
    }

    phrases.sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
    const rawCustomItems = await db.getAll('customItems');
    const customItems = rawCustomItems.filter(
      (item): item is CommunicationItem =>
        Boolean(
          item &&
            typeof item.id === 'string' &&
            typeof item.label === 'string' &&
            typeof item.phrase === 'string' &&
            typeof item.category === 'string',
        ),
    );

    const rawFavorites = await db.getAll('favorites');
    const seenFavIds = new Set<string>();
    const favorites = rawFavorites
      .filter((fav): fav is FavoriteEntry => {
        if (!fav || typeof fav.id !== 'string' || typeof fav.phrase !== 'string') {
          return false;
        }
        if (seenFavIds.has(fav.id)) return false;
        seenFavIds.add(fav.id);
        return true;
      })
      .sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));

    const rawRecent = await db.getAll('recentHistory');
    const recentHistory = rawRecent
      .filter(
        (entry): entry is RecentCommunicationEntry =>
          Boolean(entry && typeof entry.id === 'string' && typeof entry.phrase === 'string'),
      )
      .sort((a, b) => (b.usedAt ?? 0) - (a.usedAt ?? 0));

    const rawCategories = await db.getAll('customCategories');
    const customCategories = rawCategories
      .filter(
        (cat): cat is CustomCategory =>
          Boolean(cat && typeof cat.id === 'string' && typeof cat.name === 'string'),
      )
      .sort((a, b) => (a.createdAt ?? 0) - (b.createdAt ?? 0));

    const rawEmergency = await db.get('emergencyNetwork', EMERGENCY_NETWORK_KEY);
    const emergencyNetwork = await decryptEmergencyPayload(db, rawEmergency);

    return {
      profile,
      phrases,
      customItems,
      favorites,
      recentHistory,
      customCategories,
      emergencyNetwork,
      storageAvailable: true,
    };
  } catch {
    return {
      profile: DEFAULT_PROFILE,
      phrases: [...DEFAULT_SAVED_PHRASES],
      customItems: [],
      favorites: [],
      recentHistory: [],
      customCategories: [],
      emergencyNetwork: createDefaultEmergencyNetwork(),
      storageAvailable: false,
    };
  }
}

export async function saveProfile(profile: UserProfile): Promise<boolean> {
  try {
    const db = await getDB();
    await db.put('profile', { ...profile, id: PROFILE_KEY });
    return true;
  } catch {
    return false;
  }
}

export async function savePhrase(phrase: SavedPhrase): Promise<boolean> {
  try {
    const db = await getDB();
    await db.put('phrases', phrase);
    return true;
  } catch {
    return false;
  }
}

export async function removePhrase(id: string): Promise<boolean> {
  try {
    const db = await getDB();
    await db.delete('phrases', id);
    return true;
  } catch {
    return false;
  }
}

export async function saveCustomItem(item: CommunicationItem): Promise<boolean> {
  try {
    const db = await getDB();
    await db.put('customItems', item);
    return true;
  } catch {
    return false;
  }
}

export async function removeCustomItem(id: string): Promise<boolean> {
  try {
    const db = await getDB();
    await db.delete('customItems', id);
    return true;
  } catch {
    return false;
  }
}

export async function saveFavorite(entry: FavoriteEntry): Promise<boolean> {
  try {
    const db = await getDB();
    await db.put('favorites', entry);
    return true;
  } catch {
    return false;
  }
}

export async function removeFavorite(id: string): Promise<boolean> {
  try {
    const db = await getDB();
    await db.delete('favorites', id);
    return true;
  } catch {
    return false;
  }
}

export async function saveRecentEntry(
  entry: RecentCommunicationEntry,
): Promise<boolean> {
  try {
    const db = await getDB();
    await db.put('recentHistory', entry);
    const all = (await db.getAll('recentHistory')).sort(
      (a, b) => b.usedAt - a.usedAt,
    );
    if (all.length > MAX_RECENT_HISTORY) {
      const tx = db.transaction('recentHistory', 'readwrite');
      for (const stale of all.slice(MAX_RECENT_HISTORY)) {
        await tx.store.delete(stale.id);
      }
      await tx.done;
    }
    return true;
  } catch {
    return false;
  }
}

export async function clearAllRecentHistory(): Promise<boolean> {
  try {
    const db = await getDB();
    await db.clear('recentHistory');
    return true;
  } catch {
    return false;
  }
}

export async function saveCustomCategory(
  category: CustomCategory,
): Promise<boolean> {
  try {
    const db = await getDB();
    await db.put('customCategories', category);
    return true;
  } catch {
    return false;
  }
}

export async function removeCustomCategory(id: string): Promise<boolean> {
  try {
    const db = await getDB();
    await db.delete('customCategories', id);
    return true;
  } catch {
    return false;
  }
}

export async function saveEmergencyNetwork(
  config: EmergencyNetworkConfig,
): Promise<boolean> {
  try {
    const db = await getDB();
    const normalized = normalizeStoredEmergencyNetwork({
      ...config,
      id: EMERGENCY_NETWORK_KEY,
      updatedAt: Date.now(),
    });
    const record = await encryptEmergencyPayload(db, normalized);
    await db.put(
      'emergencyNetwork',
      record as unknown as EmergencyNetworkConfig,
    );
    return true;
  } catch {
    return false;
  }
}
