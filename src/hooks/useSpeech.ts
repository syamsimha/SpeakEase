import { useCallback, useEffect, useState } from 'react';
import {
  getAvailableVoices,
  isSpeechSupported,
  speakText,
  stopSpeech,
} from '../services/speech';
import type { Language } from '../types';

export type SpeechIssue = 'unsupported' | 'no-telugu-voice' | 'synthesis-failed' | null;

export function useSpeech(language: Language, voiceURI?: string, speechRate = 1) {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>(() => getAvailableVoices());
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [speechIssue, setSpeechIssue] = useState<SpeechIssue>(null);
  const [lastSpokenText, setLastSpokenText] = useState<string>('');

  useEffect(() => {
    if (!isSpeechSupported()) return;

    const refreshVoices = () => {
      setVoices(getAvailableVoices());
    };

    refreshVoices();
    window.speechSynthesis.addEventListener?.('voiceschanged', refreshVoices);
    return () => {
      window.speechSynthesis.removeEventListener?.('voiceschanged', refreshVoices);
    };
  }, []);

  const speak = useCallback(
    (text: string) => {
      const trimmed = text.trim();
      if (!trimmed) return false;

      setLastSpokenText(trimmed);
      setSpeechIssue(null);

      const started = speakText(trimmed, {
        language,
        voiceURI,
        rate: speechRate,
        onStart: () => setIsSpeaking(true),
        onEnd: () => setIsSpeaking(false),
        onError: (reason) => {
          setSpeechIssue(reason);
          setIsSpeaking(false);
        },
      });

      if (!started) {
        setIsSpeaking(false);
      }
      return started;
    },
    [language, voiceURI, speechRate],
  );

  const stop = useCallback(() => {
    stopSpeech();
    setIsSpeaking(false);
  }, []);

  const dismissIssue = useCallback(() => {
    setSpeechIssue(null);
  }, []);

  return {
    voices,
    isSpeaking,
    speechIssue,
    lastSpokenText,
    speechSupported: isSpeechSupported(),
    speak,
    stop,
    dismissIssue,
  };
}
