import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from '../App';
import { DictionaryPage } from '../components/DictionaryPage';
import { getWordOfTheDay } from '../data/wordOfTheDay';
import { DEMO_STUDENT_ID, DEMO_STUDENT_PASSWORD } from '../domain/accessIds';
import {
  getCambridgeDictionaryUrl,
  getLocalDictionaryEntry,
  getLocalSuggestions,
  getLocalWordsByLetter,
  getTwoLetterPrefixes,
} from '../domain/dictionary';

async function signInAsStudent(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText(/^Access ID$/i), DEMO_STUDENT_ID);
  await user.type(screen.getByLabelText(/^Password$/i), DEMO_STUDENT_PASSWORD);
  await user.click(screen.getByRole('button', { name: /^Sign In$/i }));
}

describe('The Lexicon (Dictionary Page)', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    window.history.replaceState({}, '', '/');
  });

  it('provides instant local A-Z browsing, suggestions, and word details offline', () => {
    const aWords = getLocalWordsByLetter('A');
    expect(aWords.length).toBeGreaterThan(20);
    expect(aWords[0].word.startsWith('A')).toBe(true);

    const suggestions = getLocalSuggestions('ephem');
    expect(suggestions.some((s) => s.word.toLowerCase() === 'ephemeral')).toBe(true);

    const entry = getLocalDictionaryEntry('ephemeral');
    expect(entry).not.toBeNull();
    expect(entry?.meanings.length).toBeGreaterThanOrEqual(1);
    expect(entry?.phonetic).toBeTruthy();
    expect(entry?.syllables).toBeTruthy();
  });

  it('opens The Lexicon full page from the left rail book icon without the main header menu', async () => {
    const user = userEvent.setup({ delay: null });
    render(<App />);
    await signInAsStudent(user);

    const rail = screen.getByRole('complementary', { name: /Workspace tools/i });
    const dictBtn = within(rail).getByRole('button', { name: /Open The Lexicon dictionary/i });
    await user.click(dictBtn);

    const page = screen.getByTestId('dictionary-page');
    expect(page).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Welcome to The Lexicon/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Open Dictionary$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Return to Home/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Live Battle/i })).not.toBeInTheDocument();
    expect(page.textContent ?? '').not.toContain('\u2014');

    // Return to workspace via top-left Home button
    await user.click(screen.getByRole('button', { name: /Return to Home/i }));
    expect(screen.queryByTestId('dictionary-page')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Skill Lab/i })).toBeInTheDocument();
  });

  it('browses A-Z words, opens a word detail view, supports search, and navigates back cleanly', async () => {
    const user = userEvent.setup({ delay: null });
    const onGoHome = () => {};
    render(<DictionaryPage onGoHome={onGoHome} />);

    // Enter A-Z browser via Open Dictionary
    await user.click(screen.getByRole('button', { name: /^Open Dictionary$/i }));
    expect(screen.getByRole('navigation', { name: /Browse dictionary by letter/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'A' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Search dictionary/i })).toBeInTheDocument();

    // Switch to letter E
    await user.click(screen.getByRole('button', { name: 'E' }));
    expect(screen.getByRole('heading', { name: 'E' })).toBeInTheDocument();

    // Click Ephemeral to open Word Detail view
    const ephemeralBtn = screen.getByRole('button', { name: /Ephemeral/i });
    await user.click(ephemeralBtn);
    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: 'Ephemeral' })).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: /Pronounce Ephemeral/i })).toBeInTheDocument();
    expect(screen.getByText(/Back to E/i)).toBeInTheDocument();
    expect(screen.getByTestId('dictionary-page').textContent ?? '').not.toContain('\u2014');

    // Top-right Search finds another word
    await user.click(screen.getByRole('button', { name: /Search dictionary/i }));
    const topInput = screen.getByLabelText(/Search any word/i);
    await user.type(topInput, 'Lucid');
    fireEvent.keyDown(topInput, { key: 'Enter' });
    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: 'Lucid' })).toBeInTheDocument();
    });
  });

  it('shows today’s Word of the Day in the top-right pill and opens it inside The Lexicon', async () => {
    const user = userEvent.setup({ delay: null });
    const today = getWordOfTheDay();
    render(<DictionaryPage onGoHome={() => {}} />);

    const pill = screen.getByTestId('lexicon-wotd-pill');
    expect(pill).toBeInTheDocument();
    expect(pill.textContent).toContain('Word of the Day');
    expect(pill.textContent).toContain(today.entry.word);

    await user.click(pill);
    await waitFor(() => {
      expect(
        screen.getByRole('heading', { level: 1, name: today.entry.word }),
      ).toBeInTheDocument();
    });
    expect(screen.getByTestId('lexicon-wotd-eyebrow')).toBeInTheDocument();
    expect(screen.getByTestId('lexicon-wotd-thought')).toBeInTheDocument();
    expect(screen.getByTestId('dictionary-page').textContent ?? '').not.toContain('\u2014');

    // Clicking a synonym clears the Word of the Day framing
    const synBtn = screen.getByRole('button', { name: today.entry.synonyms[0] });
    await user.click(synBtn);
    await waitFor(() => {
      expect(screen.queryByTestId('lexicon-wotd-eyebrow')).not.toBeInTheDocument();
    });
  });

  it('orders matching bank part of speech first, keeps examples on the matching PoS, and sanitizes underscores', async () => {
    const { getLocalDictionaryEntry: getLocal } = await import('../domain/dictionary');
    const local = getLocal('ephemeral');
    expect(local?.meanings[0].partOfSpeech).toBe('adjective');
    expect(local?.synonyms[0]).not.toBe('ephemeron');
    expect(local?.synonyms.some((s) => s.includes('_'))).toBe(false);
  });

  it('supports 2-letter prefix drilling and renders a Cambridge Dictionary link on word pages', async () => {
    const user = userEvent.setup({ delay: null });
    expect(getTwoLetterPrefixes('E')).toContain('Ep');
    expect(getLocalWordsByLetter('Ep').every((w) => w.word.toLowerCase().startsWith('ep'))).toBe(true);
    expect(getCambridgeDictionaryUrl('Ephemeral')).toBe(
      'https://dictionary.cambridge.org/dictionary/english/ephemeral',
    );

    render(<DictionaryPage onGoHome={() => {}} />);
    await user.click(screen.getByRole('button', { name: /^Open Dictionary$/i }));
    await user.click(screen.getByRole('button', { name: 'E' }));
    await user.click(screen.getByRole('button', { name: /More prefixes/i }));
    await user.click(screen.getByRole('button', { name: 'Ep' }));
    expect(screen.getByRole('heading', { name: 'Ep' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Ephemeral/i }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: 'Ephemeral' })).toBeInTheDocument();
    });
    expect(screen.getByText(/Back to Ep/i)).toBeInTheDocument();

    const cambridgeLink = screen.getByRole('link', { name: /Open in Cambridge/i });
    expect(cambridgeLink).toHaveAttribute(
      'href',
      'https://dictionary.cambridge.org/dictionary/english/ephemeral',
    );
    expect(cambridgeLink).toHaveAttribute('target', '_blank');
    expect(cambridgeLink).toHaveAttribute('rel', 'noopener noreferrer');
  });
});
