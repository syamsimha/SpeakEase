import '@testing-library/jest-dom/vitest';
import 'fake-indexeddb/auto';

// Mock SpeechSynthesis for jsdom tests when not explicitly overridden
if (typeof window !== 'undefined' && !('speechSynthesis' in window)) {
  Object.defineProperty(window, 'speechSynthesis', {
    writable: true,
    value: {
      speak: () => {},
      cancel: () => {},
      pause: () => {},
      resume: () => {},
      getVoices: () => [],
      speaking: false,
      pending: false,
      paused: false,
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => true,
    },
  });
}

if (typeof window !== 'undefined' && !('SpeechSynthesisUtterance' in window)) {
  class MockUtterance {
    text: string;
    lang = 'en-US';
    rate = 1;
    voice: SpeechSynthesisVoice | null = null;
    onend: (() => void) | null = null;
    onerror: ((event: unknown) => void) | null = null;
    onstart: (() => void) | null = null;
    constructor(text: string) {
      this.text = text;
    }
  }
  Object.defineProperty(window, 'SpeechSynthesisUtterance', {
    writable: true,
    value: MockUtterance,
  });
}

// jsdom does not implement HTMLDialogElement.showModal / close natively
if (typeof HTMLDialogElement !== 'undefined') {
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute('open');
  };
}
