import type { Language } from '../types';

export interface SentenceToken {
  id: string;
  label: string;
  labelTe?: string;
  phrase?: string;
  phraseTe?: string;
  key?: string;
}

export interface QuickWordToken {
  id: string;
  key: string;
  label: string;
  labelTe: string;
}

export const QUICK_BUILDER_WORDS: QuickWordToken[] = [
  { id: 'qw-i', key: 'i', label: 'I', labelTe: 'నేను' },
  { id: 'qw-need', key: 'need', label: 'Need', labelTe: 'కావాలి' },
  { id: 'qw-want', key: 'want', label: 'Want', labelTe: 'అనుకుంటున్నాను' },
  { id: 'qw-feel', key: 'feel', label: 'Feel', labelTe: 'అనిపిస్తోంది' },
  { id: 'qw-please', key: 'please', label: 'Please', labelTe: 'దయచేసి' },
  { id: 'qw-water', key: 'water', label: 'Water', labelTe: 'నీళ్ళు' },
  { id: 'qw-food', key: 'food', label: 'Food', labelTe: 'ఆహారం' },
  { id: 'qw-rice', key: 'rice', label: 'Rice', labelTe: 'అన్నం' },
  { id: 'qw-pain', key: 'pain', label: 'Pain', labelTe: 'నొప్పి' },
  { id: 'qw-help', key: 'help', label: 'Help', labelTe: 'సహాయం' },
  { id: 'qw-bathroom', key: 'bathroom', label: 'Bathroom', labelTe: 'బాత్రూమ్' },
  { id: 'qw-doctor', key: 'doctor', label: 'Doctor', labelTe: 'డాక్టర్' },
  { id: 'qw-medicine', key: 'medicine', label: 'Medicine', labelTe: 'మందులు' },
  { id: 'qw-rest', key: 'rest', label: 'Rest', labelTe: 'విశ్రాంతి' },
  { id: 'qw-thankyou', key: 'thank you', label: 'Thank you', labelTe: 'ధన్యవాదాలు' },
];

function normalizeKey(token: SentenceToken): string {
  return (token.key ?? token.label).trim().toLowerCase();
}

const ENGLISH_NEED_NOUNS = new Set([
  'water',
  'cold water',
  'warm water',
  'food',
  'rice',
  'bread',
  'apple',
  'banana',
  'milk',
  'juice',
  'help',
  'medicine',
  'doctor',
  'rest',
  'bathroom',
  'privacy please',
]);

const ENGLISH_FEELINGS = new Set([
  'happy',
  'sad',
  'angry',
  'scared',
  'tired',
  'comfortable',
  'pain',
  'sick',
  'hungry',
  'thirsty',
]);

const TELUGU_FEELING_TEMPLATES: Record<string, string> = {
  pain: 'నాకు నొప్పిగా ఉంది',
  sick: 'నాకు ఒంట్లో బాగోలేదు',
  happy: 'నేను సంతోషంగా ఉన్నాను',
  sad: 'నాకు బాధగా ఉంది',
  angry: 'నాకు కోపంగా ఉంది',
  scared: 'నాకు భయంగా ఉంది',
  tired: 'నాకు అలసటగా ఉంది',
  comfortable: 'నాకు సౌకర్యంగా ఉంది',
  hungry: 'నాకు ఆకలిగా ఉంది',
  thirsty: 'నాకు దాహంగా ఉంది',
};

const TELUGU_ACTION_TEMPLATES: Record<string, string> = {
  bathroom: 'నేను బాత్రూమ్ కి వెళ్ళాలి',
  sleep: 'నేను నిద్రపోవాలి అనుకుంటున్నాను',
  'go outside': 'నేను బయటకు వెళ్ళాలి అనుకుంటున్నాను',
  'come here': 'ఇక్కడికి రండి',
  wait: 'ఆగండి',
  'thank you': 'ధన్యవాదాలు',
};

const TELUGU_NEED_NOUNS = new Set([
  'water',
  'cold water',
  'warm water',
  'food',
  'rice',
  'bread',
  'apple',
  'banana',
  'milk',
  'juice',
  'help',
  'medicine',
  'doctor',
  'rest',
]);

/**
 * Deterministic template-based sentence generator.
 * Converts selected communication tokens into a natural, grammatically clear sentence
 * without any AI or external API dependency.
 */
export function buildSentenceFromTokens(
  tokens: SentenceToken[],
  language: Language,
): string {
  if (tokens.length === 0) return '';

  const keys = tokens.map(normalizeKey);

  if (language === 'te') {
    return buildTeluguSentence(tokens, keys);
  }

  return buildEnglishSentence(tokens, keys);
}

function buildEnglishSentence(tokens: SentenceToken[], keys: string[]): string {
  const hasPlease = keys.includes('please');
  const coreKeys = keys.filter((k) => k !== 'please');
  const coreTokens = tokens.filter((t) => normalizeKey(t) !== 'please');

  // Exact template: I + Feel + Pain -> "I am feeling pain."
  if (
    coreKeys.length === 3 &&
    coreKeys[0] === 'i' &&
    coreKeys[1] === 'feel' &&
    ENGLISH_FEELINGS.has(coreKeys[2])
  ) {
    const base = `I am feeling ${coreKeys[2]}`;
    return hasPlease ? `${base}, please.` : `${base}.`;
  }

  // Exact template: I + Feel + <anything>
  if (coreKeys.length >= 3 && coreKeys[0] === 'i' && coreKeys[1] === 'feel') {
    const rest = coreTokens
      .slice(2)
      .map((t) => t.label.toLowerCase())
      .join(' ');
    const base = `I am feeling ${rest}`;
    return hasPlease ? `${base}, please.` : `${base}.`;
  }

  // Template: I + Need/Want + <noun>
  if (
    coreKeys.length >= 3 &&
    coreKeys[0] === 'i' &&
    (coreKeys[1] === 'need' || coreKeys[1] === 'want')
  ) {
    const verb = coreKeys[1];
    const rest = coreTokens
      .slice(2)
      .map((t) => t.label.toLowerCase())
      .join(' ');
    const base = `I ${verb} ${rest}`;
    return hasPlease ? `${base}, please.` : `${base}.`;
  }

  // Template: Single noun + optional Please (e.g., Water + Please -> "I need water, please.")
  if (coreKeys.length === 1) {
    const singleKey = coreKeys[0];
    const singleToken = coreTokens[0];

    if (singleKey === 'water' || singleKey === 'help' || singleKey === 'bathroom') {
      const target = singleKey === 'bathroom' ? 'to use the bathroom' : singleKey;
      return hasPlease ? `I need ${target}, please.` : `I need ${target}.`;
    }

    if (ENGLISH_FEELINGS.has(singleKey)) {
      const base = singleKey === 'pain' ? 'I am feeling pain' : `I am feeling ${singleKey}`;
      return hasPlease ? `${base}, please.` : `${base}.`;
    }

    if (ENGLISH_NEED_NOUNS.has(singleKey)) {
      const base = `I would like ${singleKey}`;
      return hasPlease ? `${base}, please.` : `${base}.`;
    }

    if (singleToken.phrase) {
      if (hasPlease && !singleToken.phrase.toLowerCase().includes('please')) {
        return `${singleToken.phrase.replace(/[.!?]+$/, '')}, please.`;
      }
      return singleToken.phrase;
    }

    return hasPlease ? `${singleToken.label}, please.` : `${singleToken.label}.`;
  }

  // Only "Please"
  if (coreKeys.length === 0 && hasPlease) {
    return 'Please.';
  }

  // Multiple nouns/items combined
  const joined = coreTokens.map((t) => t.label.toLowerCase()).join(' and ');
  if (coreKeys.every((k) => ENGLISH_NEED_NOUNS.has(k))) {
    return hasPlease ? `I need ${joined}, please.` : `I need ${joined}.`;
  }

  // General deterministic join
  const raw = coreTokens.map((t) => t.label).join(' ');
  const capitalized = raw.charAt(0).toUpperCase() + raw.slice(1);
  return hasPlease ? `${capitalized}, please.` : `${capitalized}.`;
}

function buildTeluguSentence(tokens: SentenceToken[], keys: string[]): string {
  const hasPlease = keys.includes('please');
  const coreKeys = keys.filter((k) => k !== 'please');
  const coreTokens = tokens.filter((t) => normalizeKey(t) !== 'please');

  if (coreKeys.length === 0 && hasPlease) {
    return 'దయచేసి.';
  }

  const withPlease = (sentence: string) => {
    const clean = sentence.replace(/[.।]+$/, '');
    if (hasPlease && !clean.includes('దయచేసి')) {
      return `దయచేసి ${clean}.`;
    }
    return `${clean}.`;
  };

  // Feelings template: I + Feel + <feeling>
  if (coreKeys.length >= 3 && coreKeys[0] === 'i' && coreKeys[1] === 'feel') {
    const feelingKey = coreKeys[2];
    if (TELUGU_FEELING_TEMPLATES[feelingKey]) {
      return withPlease(TELUGU_FEELING_TEMPLATES[feelingKey]);
    }
    const rest = coreTokens
      .slice(2)
      .map((t) => t.labelTe ?? t.label)
      .join(' ');
    return withPlease(`నాకు ${rest} గా అనిపిస్తోంది`);
  }

  // Needs/Wants template: I + Need/Want + <items>
  if (
    coreKeys.length >= 3 &&
    coreKeys[0] === 'i' &&
    (coreKeys[1] === 'need' || coreKeys[1] === 'want')
  ) {
    const items = coreTokens.slice(2).map((t) => t.labelTe ?? t.label);
    const joined = items.join(' మరియు ');
    if (coreKeys[1] === 'want') {
      return withPlease(`నాకు ${joined} కావాలి అనుకుంటున్నాను`);
    }
    return withPlease(`నాకు ${joined} కావాలి`);
  }

  // Single token
  if (coreTokens.length === 1) {
    const singleKey = coreKeys[0];
    const single = coreTokens[0];

    if (TELUGU_FEELING_TEMPLATES[singleKey]) {
      return withPlease(TELUGU_FEELING_TEMPLATES[singleKey]);
    }

    if (TELUGU_ACTION_TEMPLATES[singleKey]) {
      return withPlease(TELUGU_ACTION_TEMPLATES[singleKey]);
    }

    if (single.phraseTe) {
      return withPlease(single.phraseTe);
    }

    const label = single.labelTe ?? single.label;
    return withPlease(`నాకు ${label} కావాలి`);
  }

  // Multiple need nouns (e.g. Water + Food)
  if (coreKeys.every((k) => TELUGU_NEED_NOUNS.has(k))) {
    const joined = coreTokens.map((t) => t.labelTe ?? t.label).join(' మరియు ');
    return withPlease(`నాకు ${joined} కావాలి`);
  }

  // General deterministic Telugu join
  const labels = coreTokens.map((t) => t.labelTe ?? t.label);
  return withPlease(labels.join(' '));
}
