import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { resetDBConnectionForTests } from '../services/storage';

describe('SpeakEase Phase 2 communication workflows', () => {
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

  it('creates, persists across reload, and removes Favorites', async () => {
    const user = userEvent.setup();
    const { unmount } = render(<App />);

    expect(await screen.findByText('Welcome to SpeakEase')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Continue/i }));

    // Open Food board and favorite Rice
    await user.click(screen.getByRole('link', { name: /Food/i }));
    const favBtn = await screen.findByRole('button', { name: 'Add to favorites: Rice' });
    await user.click(favBtn);

    // Go to Favorites view
    await user.click(screen.getAllByRole('link', { name: /Favorites/i })[0]);
    expect(await screen.findByRole('heading', { name: 'Favorites' })).toBeInTheDocument();
    expect(screen.getByText('Rice')).toBeInTheDocument();

    // Simulate app reload by unmounting and re-mounting
    unmount();
    await resetDBConnectionForTests();
    window.history.pushState({}, '', '/favorites');
    render(<App />);

    expect(await screen.findByRole('heading', { name: 'Favorites' })).toBeInTheDocument();
    expect(await screen.findByText('Rice')).toBeInTheDocument();

    // Remove favorite
    await user.click(screen.getByRole('button', { name: 'Remove from favorites: Rice' }));
    expect(await screen.findByText(/No favorites yet/i)).toBeInTheDocument();
  });

  it('handles Quick Communication, One-Tap Active Message, Recent History, and Clear History', async () => {
    const user = userEvent.setup();
    const speakSpy = vi.spyOn(window.speechSynthesis, 'speak');
    render(<App />);

    expect(await screen.findByText('Welcome to SpeakEase')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Continue/i }));

    // Tap a Quick Communication button on Home
    const quickBtn = await screen.findByRole('button', { name: 'I need water, please.' });
    await user.click(quickBtn);

    expect(speakSpy).toHaveBeenCalled();
    expect(screen.getByText('Selected message')).toBeInTheDocument();

    // Verify it appears in Recent Communication
    const recentHeading = screen.getByRole('heading', { name: 'Recent Communication' });
    const recentSection = recentHeading.closest('section')!;
    expect(within(recentSection).getByText('I need water, please.')).toBeInTheDocument();

    // Clear history
    await user.click(screen.getByRole('button', { name: 'Clear History' }));
    expect(
      await screen.findByText(/Your recently spoken messages will appear here/i),
    ).toBeInTheDocument();
  });

  it('supports custom category management and bilingual custom items', async () => {
    const user = userEvent.setup();
    render(<App />);

    expect(await screen.findByText('Welcome to SpeakEase')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Continue/i }));

    // Navigate to Caregiver
    await user.click(screen.getAllByRole('link', { name: /Caregiver/i })[0]);

    // Create custom category (wait for lazy CaregiverPage chunk)
    await user.type(
      await screen.findByLabelText('Category Name (English)'),
      'School',
    );
    await user.type(screen.getByLabelText('Category Name (Telugu — optional)'), 'పాఠశాల');
    await user.click(screen.getByRole('button', { name: /Add Category/i }));
    expect(await screen.findByText(/School \/ పాఠశాల/)).toBeInTheDocument();

    // Add bilingual custom item assigned to School
    await user.type(screen.getByLabelText('Button Label (English)'), 'Notebook');
    await user.type(screen.getByLabelText('Button Label (Telugu — optional)'), 'నోట్‌బుక్');
    await user.type(screen.getByLabelText('Spoken Phrase (English)'), 'I need my notebook.');
    await user.type(
      screen.getByLabelText('Spoken Phrase (Telugu — optional)'),
      'నాకు నా నోట్‌బుక్ కావాలి.',
    );

    const categorySelect = screen.getAllByLabelText('Category')[0] as HTMLSelectElement;
    const schoolOption = Array.from(categorySelect.options).find(
      (opt) => opt.text === 'School',
    )!;
    await user.selectOptions(categorySelect, schoolOption.value);
    await user.click(screen.getByRole('button', { name: /Add Item to Board/i }));

    // Navigate to Home and open the custom School category
    await user.click(screen.getAllByRole('link', { name: /Home/i })[0]);
    const schoolLink = await screen.findByRole('link', { name: /School/i });
    await user.click(schoolLink);

    expect(await screen.findByRole('heading', { name: 'School' })).toBeInTheDocument();
    expect(screen.getByText('Notebook')).toBeInTheDocument();
  });

  it('reorders sentence elements and preserves manual edits in Sentence Builder', async () => {
    const user = userEvent.setup();
    render(<App />);

    expect(await screen.findByText('Welcome to SpeakEase')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Continue/i }));

    await user.click(screen.getAllByRole('link', { name: /Sentence Builder/i })[0]);
    const editor = (await screen.findByLabelText('Edit sentence text')) as HTMLTextAreaElement;

    // Add I, Feel, Pain
    await user.click(screen.getByRole('button', { name: 'I' }));
    await user.click(screen.getByRole('button', { name: 'Feel' }));
    await user.click(screen.getByRole('button', { name: 'Pain' }));
    expect(editor.value).toBe('I am feeling pain.');

    // Reorder: move Pain earlier
    await user.click(screen.getByRole('button', { name: 'Move earlier: Pain' }));
    expect(editor.value).toBe('I Pain Feel.');

    // Edit manually and verify reordering preserves manual edit
    await user.clear(editor);
    await user.type(editor, 'My custom sentence');
    await user.click(screen.getByRole('button', { name: 'Move later: Pain' }));
    expect(editor.value).toBe('My custom sentence');
  });

  it('opens Emergency communication modal, speaks message, and displays disclaimer', async () => {
    const user = userEvent.setup();
    const speakSpy = vi.spyOn(window.speechSynthesis, 'speak');
    render(<App />);

    expect(await screen.findByText('Welcome to SpeakEase')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Continue/i }));

    await user.click(screen.getByRole('button', { name: /Emergency Help/i }));
    expect(
      await screen.findByRole('heading', { name: 'Emergency Communication' }),
    ).toBeInTheDocument();

    expect(
      screen.getByText(/SpeakEase does not automatically dial emergency services/i),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Emergency! Help me now/i }));
    expect(speakSpy).toHaveBeenCalled();
    expect(
      screen.getAllByText('This is an emergency. Please help me immediately.').length,
    ).toBeGreaterThanOrEqual(1);
  });
});
