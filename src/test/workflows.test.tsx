import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { AVAILABLE_SYMBOLS } from '../data/symbols';
import { resetDBConnectionForTests } from '../services/storage';

describe('SpeakEase core workflows', () => {
  beforeEach(async () => {
    await resetDBConnectionForTests();
    await new Promise<void>((resolve) => {
      const req = indexedDB.deleteDatabase('speakease-db');
      req.onsuccess = () => resolve();
      req.onerror = () => resolve();
      req.onblocked = () => resolve();
    });
    window.history.pushState({}, '', '/');
  });

  it('completes first-time setup with skip link, opens Food -> Rice -> Sentence Builder -> Speak', async () => {
    const user = userEvent.setup();
    const speakSpy = vi.spyOn(window.speechSynthesis, 'speak');

    render(<App />);

    // Screen 1: Welcome & Skip link
    expect(await screen.findByText('Welcome to SpeakEase')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Skip to main content' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Continue/i }));

    // Screen 2: Communication Home
    expect(await screen.findByRole('heading', { name: 'Communication Home' })).toBeInTheDocument();

    // Open Food category
    await user.click(screen.getByRole('link', { name: /Food/i }));
    expect(await screen.findByRole('heading', { name: 'Food' })).toBeInTheDocument();

    // Add Rice to Sentence Builder
    const addButtons = screen.getAllByRole('button', { name: /Add to Sentence/i });
    await user.click(addButtons[0]);

    // Open Sentence Builder
    await user.click(screen.getByRole('link', { name: /Open Sentence Builder/i }));
    expect(await screen.findByRole('heading', { name: 'Sentence Builder' })).toBeInTheDocument();

    const editor = screen.getByLabelText('Edit sentence text') as HTMLTextAreaElement;
    expect(editor.value).toBe('I would like rice.');

    // Click SPEAK
    await user.click(screen.getByRole('button', { name: 'SPEAK' }));
    expect(speakSpy).toHaveBeenCalled();
  });

  it('preserves manual Sentence Builder edits across board navigation and token changes', async () => {
    const user = userEvent.setup();
    render(<App />);

    expect(await screen.findByText('Welcome to SpeakEase')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Continue/i }));

    await user.click(screen.getAllByRole('link', { name: /Sentence Builder/i })[0]);
    const editor = (await screen.findByLabelText('Edit sentence text')) as HTMLTextAreaElement;

    // Add Water token and edit text manually
    await user.click(screen.getByRole('button', { name: 'Water' }));
    expect(editor.value).toBe('I need water.');

    await user.clear(editor);
    await user.type(editor, 'Custom edited request');
    expect(editor.value).toBe('Custom edited request');

    // Navigate away to Home and back to Sentence Builder
    await user.click(screen.getAllByRole('link', { name: /Home/i })[0]);
    await user.click(screen.getAllByRole('link', { name: /Sentence Builder/i })[0]);

    const editorAfterNav = (await screen.findByLabelText('Edit sentence text')) as HTMLTextAreaElement;
    expect(editorAfterNav.value).toBe('Custom edited request');

    // Removing the token should not discard the manual edit
    await user.click(screen.getByRole('button', { name: /Remove Water/i }));
    expect(editorAfterNav.value).toBe('Custom edited request');

    // Adding another token appends without discarding manual edit
    await user.click(screen.getByRole('button', { name: 'Please' }));
    expect(editorAfterNav.value).toBe('Custom edited request Please');
  });

  it('saves a custom phrase, switches to Telugu, and updates accessibility attributes', async () => {
    const user = userEvent.setup();
    render(<App />);

    expect(await screen.findByText('Welcome to SpeakEase')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Continue/i }));

    // Go to My Phrases
    await user.click(screen.getAllByRole('link', { name: /My Phrases/i })[0]);
    expect(await screen.findByRole('heading', { name: 'My Phrases' })).toBeInTheDocument();

    await user.type(screen.getByLabelText('Phrase text'), 'Please open the door.');
    await user.click(screen.getByRole('button', { name: /Save Phrase/i }));
    expect(await screen.findByText('Please open the door.')).toBeInTheDocument();

    // Go to Settings: disambiguated Font size & Button size groups
    await user.click(screen.getAllByRole('link', { name: /Settings/i })[0]);
    expect(
      await screen.findByRole('heading', { name: 'Accessibility & Settings' }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Font size: Extra Large' }));
    await user.click(screen.getByLabelText('High-contrast mode'));

    expect(document.documentElement.dataset.fontSize).toBe('xlarge');
    expect(document.documentElement.dataset.highContrast).toBe('true');

    // Switch to Telugu
    await user.click(screen.getByRole('button', { name: /తెలుగు/i }));
    await waitFor(() => {
      expect(document.documentElement.lang).toBe('te');
    });
    expect(
      await screen.findByRole('heading', { name: 'యాక్సెసిబిలిటీ & సెట్టింగ్స్' }),
    ).toBeInTheDocument();
  });

  it('supports bilingual caregiver customization without overwriting languages and shows all symbols', async () => {
    const user = userEvent.setup();
    render(<App />);

    expect(await screen.findByText('Welcome to SpeakEase')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Continue/i }));

    // Navigate to Caregiver
    await user.click(screen.getAllByRole('link', { name: /Caregiver/i })[0]);
    expect(
      await screen.findByRole('heading', { name: 'Caregiver Customization' }),
    ).toBeInTheDocument();

    // Verify all symbols are rendered in the item symbol picker
    const symbolGroups = screen.getAllByRole('group', { name: 'Symbol' });
    const itemSymbolGroup = symbolGroups[symbolGroups.length - 1];
    expect(itemSymbolGroup.querySelectorAll('button').length).toBe(AVAILABLE_SYMBOLS.length);

    // Add bilingual item
    await user.type(screen.getByLabelText('Button Label (English)'), 'Warm Tea');
    await user.type(screen.getByLabelText('Button Label (Telugu — optional)'), 'వేడి టీ');
    await user.type(screen.getByLabelText('Spoken Phrase (English)'), 'I would like warm tea.');
    await user.type(
      screen.getByLabelText('Spoken Phrase (Telugu — optional)'),
      'నాకు వేడి టీ కావాలి.',
    );
    await user.click(screen.getByRole('button', { name: /Add Item to Board/i }));

    expect(await screen.findByText(/Warm Tea \/ వేడి టీ/)).toBeInTheDocument();

    // Switch to Telugu and edit item — English fields must remain preserved
    await user.click(screen.getByRole('button', { name: /తెలుగు/i }));
    await user.click(screen.getByRole('button', { name: /సవరించు/i }));
    expect(
      (screen.getByLabelText('బటన్ పేరు (ఇంగ్లీష్)') as HTMLInputElement).value,
    ).toBe('Warm Tea');
    expect(
      (screen.getByLabelText('బటన్ పేరు (తెలుగు — ఐచ్ఛికం)') as HTMLInputElement).value,
    ).toBe('వేడి టీ');

    // Simulate offline event
    act(() => {
      window.dispatchEvent(new Event('offline'));
    });
    expect(await screen.findByText('ఆఫ్‌లైన్ మోడ్')).toBeInTheDocument();
  });
});
