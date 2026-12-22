import type { Language } from '../types';

export interface SpeechOptions {
  language: Language;
  voiceURI?: string;
  rate?: number;
  onStart?: () => void;
  onEnd?: () => void;
  onError?: (reason: 'unsupported' | 'no-telugu-voice' | 'synthesis-failed') => void;
}

let activeUtteranceToken = 0;

export function isSpeechSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    'SpeechSynthesisUtterance' in window
  );
}

export function getAvailableVoices(): SpeechSynthesisVoice[] {
  if (!isSpeechSupported()) return [];
  try {
    return window.speechSynthesis.getVoices();
  } catch {
    return [];
  }
}

export function findVoiceForLanguage(
  voices: SpeechSynthesisVoice[],
  language: Language,
  preferredURI?: string,
): { voice: SpeechSynthesisVoice | null; exactLanguageMatch: boolean } {
  if (preferredURI) {
    const explicit = voices.find((v) => v.voiceURI === preferredURI);
    if (explicit) {
      return { voice: explicit, exactLanguageMatch: true };
    }
  }

  const targetPrefix = language === 'te' ? 'te' : 'en';
  const exact = voices.find((v) => v.lang.toLowerCase().startsWith(targetPrefix));
  if (exact) {
    return { voice: exact, exactLanguageMatch: true };
  }

  if (language === 'en') {
    const defaultVoice = voices.find((v) => v.default) ?? voices[0] ?? null;
    return { voice: defaultVoice, exactLanguageMatch: Boolean(defaultVoice) };
  }

  return { voice: null, exactLanguageMatch: false };
}

export function stopSpeech(): void {
  activeUtteranceToken += 1;
  if (!isSpeechSupported()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // Ignore errors when cancelling speech
  }
}

export function speakText(text: string, options: SpeechOptions): boolean {
  const trimmed = text.trim();
  if (!trimmed) {
    return false;
  }

  if (!isSpeechSupported()) {
    options.onError?.('unsupported');
    return false;
  }

  try {
    activeUtteranceToken += 1;
    const token = activeUtteranceToken;
    window.speechSynthesis.cancel();

    const utterance = new window.SpeechSynthesisUtterance(trimmed);
    const voices = getAvailableVoices();
    const { voice, exactLanguageMatch } = findVoiceForLanguage(
      voices,
      options.language,
      options.voiceURI,
    );

    utterance.lang = options.language === 'te' ? 'te-IN' : 'en-US';
    utterance.rate = Math.min(2, Math.max(0.5, options.rate ?? 1));

    if (voice) {
      utterance.voice = voice;
    }

    if (options.language === 'te' && voices.length > 0 && !exactLanguageMatch) {
      options.onError?.('no-telugu-voice');
    }

    utterance.onstart = () => {
      if (token === activeUtteranceToken) {
        options.onStart?.();
      }
    };
    utterance.onend = () => {
      if (token === activeUtteranceToken) {
        options.onEnd?.();
      }
    };
    utterance.onerror = (event: Event) => {
      if (token !== activeUtteranceToken) {
        return;
      }
      const errCode = (event as { error?: string } | undefined)?.error;
      if (errCode === 'canceled' || errCode === 'interrupted') {
        options.onEnd?.();
        return;
      }
      options.onError?.('synthesis-failed');
      options.onEnd?.();
    };

    window.speechSynthesis.speak(utterance);
    return true;
  } catch {
    options.onError?.('synthesis-failed');
    return false;
  }
}
