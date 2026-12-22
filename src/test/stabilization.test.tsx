import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { openDB } from 'idb';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { loadInitialData, resetDBConnectionForTests } from '../services/storage';

describe('SpeakEase stabilization & data safety', () => {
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

  it('migrates IndexedDB v1 records cleanly to v2 without losing data', async () => {
    const v1 = await openDB('speakease-db', 1, {
      upgrade(db) {
        db.createObjectStore('profile', { keyPath: 'id' });
        db.createObjectStore('phrases', { keyPath: 'id' });
        db.createObjectStore('customItems', { keyPath: 'id' });
        db.createObjectStore('meta', { keyPath: 'key' });
      },
    });

    await v1.put('profile', {
      id: 'active-profile',
      userMode: 'user',
      setupCompleted: true,
      preferences: {
        language: 'en',
        fontSize: 'large',
        highContrast: false,
        reducedMotion: false,
        buttonSize: 'large',
        selectedVoice: '',
        speechRate: 1,
        symbolMode: 'symbols',
      },
    });
    await v1.put('phrases', {
      id: 'v1-phrase-1',
      text: 'Legacy saved phrase',
      category: 'daily',
      createdAt: 1700000000000,
    });
    await v1.put('meta', { key: 'phrases-seeded', value: true });
    v1.close();

    const migrated = await loadInitialData();
    expect(migrated.storageAvailable).toBe(true);
    expect(migrated.profile.setupCompleted).toBe(true);
    expect(migrated.profile.preferences.fontSize).toBe('large');
    expect(migrated.phrases.some((p) => p.text === 'Legacy saved phrase')).toBe(true);
    expect(migrated.favorites).toEqual([]);
    expect(migrated.recentHistory).toEqual([]);
    expect(migrated.customCategories).toEqual([]);
  });

  it('allows caregiver to hide, restore, and reorder default board items', async () => {
    const user = userEvent.setup();
    render(<App />);

    expect(await screen.findByText('Welcome to SpeakEase')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Continue/i }));

    await user.click(screen.getAllByRole('link', { name: /Caregiver/i })[0]);
    expect(
      await screen.findByRole(
        'heading',
        { name: 'Manage Default Board Items' },
        { timeout: 5000 },
      ),
    ).toBeInTheDocument();

    // Move Bread up above Rice in Food category
    await user.click(screen.getByRole('button', { name: 'Move up: Bread' }));

    // Hide Rice
    const riceRow = screen.getByText('Rice').closest('li')!;
    const hideBtn = riceRow.querySelector('button[aria-pressed="false"]') as HTMLButtonElement;
    await user.click(hideBtn);
    expect(await screen.findByText('Hidden')).toBeInTheDocument();

    // Verify Rice is hidden on Food board and Bread is first
    await user.click(screen.getAllByRole('link', { name: /Home/i })[0]);
    await user.click(screen.getByRole('link', { name: /Food/i }));
    expect(await screen.findByRole('heading', { name: 'Food' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Rice' })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Bread' })).toBeInTheDocument();

    // Restore Rice in Caregiver
    await user.click(screen.getAllByRole('link', { name: /Caregiver/i })[0]);
    await user.click(await screen.findByRole('button', { name: 'Restore' }));

    await user.click(screen.getAllByRole('link', { name: /Home/i })[0]);
    await user.click(screen.getByRole('link', { name: /Food/i }));
    expect(await screen.findByRole('heading', { name: 'Rice' })).toBeInTheDocument();
  });

  it('prompts for reassignment or deletion when deleting a custom category with items', async () => {
    const user = userEvent.setup();
    render(<App />);

    expect(await screen.findByText('Welcome to SpeakEase')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Continue/i }));

    await user.click(screen.getAllByRole('link', { name: /Caregiver/i })[0]);

    // Create custom category Therapy
    await user.type(screen.getByLabelText('Category Name (English)'), 'Therapy');
    await user.click(screen.getByRole('button', { name: /Add Category/i }));
    expect(
      await screen.findByRole('button', { name: 'Remove: Therapy' }),
    ).toBeInTheDocument();

    // Add custom item assigned to Therapy
    await user.type(screen.getByLabelText('Button Label (English)'), 'Stretch');
    await user.type(screen.getByLabelText('Spoken Phrase (English)'), 'I need to stretch.');
    const catSelect = screen.getAllByLabelText('Category')[0] as HTMLSelectElement;
    const therapyOpt = Array.from(catSelect.options).find((o) => o.text === 'Therapy')!;
    await user.selectOptions(catSelect, therapyOpt.value);
    await user.click(screen.getByRole('button', { name: /Add Item to Board/i }));
    expect(await screen.findByText('Stretch')).toBeInTheDocument();

    // Delete Therapy -> prompts for reassignment
    await user.click(screen.getByRole('button', { name: 'Remove: Therapy' }));
    expect(
      await screen.findByText(/This category contains saved items/i),
    ).toBeInTheDocument();

    // Reassign to Daily Activities & delete category
    await user.click(
      screen.getByRole('button', { name: 'Move Items & Delete Category' }),
    );
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: 'Remove: Therapy' })).not.toBeInTheDocument();
    });

    // Verify Stretch survived and is now in Daily Activities
    await user.click(screen.getAllByRole('link', { name: /Home/i })[0]);
    await user.click(screen.getByRole('link', { name: /Daily Activities/i }));
    expect(await screen.findByRole('heading', { name: 'Stretch' })).toBeInTheDocument();
  });

  it('keeps message visible when speech synthesis throws an error', async () => {
    const user = userEvent.setup();
    vi.spyOn(window.speechSynthesis, 'speak').mockImplementation(() => {
      throw new Error('Audio unavailable');
    });

    render(<App />);
    expect(await screen.findByText('Welcome to SpeakEase')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Continue/i }));

    await user.click(await screen.findByRole('button', { name: 'I need water, please.' }));
    expect(
      await screen.findByText(/Could not play speech audio\. Showing visible text instead\./i),
    ).toBeInTheDocument();
    expect(screen.getAllByText('I need water, please.').length).toBeGreaterThanOrEqual(2);
  });
});
