import { afterEach, describe, expect, it, vi } from 'vitest';
import { speakText, stopSpeech } from '../services/speech';

describe('speech service', () => {
  const originalSpeech = window.speechSynthesis;

  afterEach(() => {
    Object.defineProperty(window, 'speechSynthesis', {
      writable: true,
      value: originalSpeech,
    });
    vi.restoreAllMocks();
  });

  it('calls speechSynthesis.speak with configured rate and language', () => {
    const speakMock = vi.fn();
    const cancelMock = vi.fn();
    Object.defineProperty(window, 'speechSynthesis', {
      writable: true,
      value: {
        speak: speakMock,
        cancel: cancelMock,
        getVoices: () => [
          { name: 'English US', lang: 'en-US', voiceURI: 'en-us', default: true },
        ],
      },
    });

    const ok = speakText('I need water, please.', {
      language: 'en',
      rate: 1.2,
    });

    expect(ok).toBe(true);
    expect(cancelMock).toHaveBeenCalledTimes(1);
    expect(speakMock).toHaveBeenCalledTimes(1);
    const utterance = speakMock.mock.calls[0][0] as SpeechSynthesisUtterance;
    expect(utterance.text).toBe('I need water, please.');
    expect(utterance.rate).toBe(1.2);
    expect(utterance.lang).toBe('en-US');
  });

  it('reports no-telugu-voice when Telugu is selected but only English voices exist', () => {
    const onError = vi.fn();
    Object.defineProperty(window, 'speechSynthesis', {
      writable: true,
      value: {
        speak: vi.fn(),
        cancel: vi.fn(),
        getVoices: () => [
          { name: 'English US', lang: 'en-US', voiceURI: 'en-us', default: true },
        ],
      },
    });

    speakText('నాకు నీళ్ళు కావాలి.', {
      language: 'te',
      onError,
    });

    expect(onError).toHaveBeenCalledWith('no-telugu-voice');
  });

  it('handles speechSynthesis throwing an error gracefully', () => {
    const onError = vi.fn();
    Object.defineProperty(window, 'speechSynthesis', {
      writable: true,
      value: {
        speak: () => {
          throw new Error('Audio hardware unavailable');
        },
        cancel: vi.fn(),
        getVoices: () => [],
      },
    });

    const ok = speakText('Help', { language: 'en', onError });
    expect(ok).toBe(false);
    expect(onError).toHaveBeenCalledWith('synthesis-failed');
  });

  it('ignores canceled/interrupted onerror events from repeated speech requests', () => {
    const onError = vi.fn();
    const onEnd = vi.fn();
    let capturedUtterance: { onerror?: (e: Event) => void } | null = null;

    Object.defineProperty(window, 'speechSynthesis', {
      writable: true,
      value: {
        speak: (u: { onerror?: (e: Event) => void }) => {
          capturedUtterance = u;
        },
        cancel: vi.fn(),
        getVoices: () => [],
      },
    });

    speakText('Water', { language: 'en', onError, onEnd });
    capturedUtterance!.onerror?.({ error: 'canceled' } as unknown as Event);

    expect(onError).not.toHaveBeenCalled();
    expect(onEnd).toHaveBeenCalledTimes(1);
  });

  it('cancels speech on stopSpeech', () => {
    const cancelMock = vi.fn();
    Object.defineProperty(window, 'speechSynthesis', {
      writable: true,
      value: {
        speak: vi.fn(),
        cancel: cancelMock,
        getVoices: () => [],
      },
    });

    stopSpeech();
    expect(cancelMock).toHaveBeenCalledTimes(1);
  });
});
