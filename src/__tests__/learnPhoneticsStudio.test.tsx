import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { LearnPhoneticsStudio } from '../components/LearnPhoneticsStudio';
import {
  buildLearnPhoneticsQuiz,
  getCambridgePronunciationUrl,
  IPA_SOUND_CARDS,
  lookupPhoneticsEntry,
  PHONETICS_SPOTLIGHT_ENTRIES,
} from '../data/phoneticsStudio';

describe('Learn Phonetics Studio (Clubbed Pronunciation + Phonetics + IPA)', () => {
  it('supports spotlight UK/US lookups, WORD_OF_THE_DAY lookups, custom words, and Cambridge reference URLs', () => {
    const dict = lookupPhoneticsEntry('dictionary');
    expect(dict.source).toBe('spotlight');
    expect(dict.ukIpa).toBe('/ˈdɪk.ʃən.ər.i/');
    expect(dict.usIpa).toBe('/ˈdɪk.ʃə.ner.i/');
    expect(dict.syllables).toEqual(['dic', 'tio', 'nar', 'y']);
    expect(dict.stressIndex).toBe(0);

    const subtle = lookupPhoneticsEntry('subtle');
    expect(subtle.silentLetters).toContain('b');

    const wotd = lookupPhoneticsEntry('abate');
    expect(wotd.source).toBe('wotd');
    expect(wotd.word).toBe('abate');

    const custom = lookupPhoneticsEntry('supercalifragilistic');
    expect(custom.source).toBe('custom');
    expect(getCambridgePronunciationUrl('dictionary')).toBe(
      'https://dictionary.cambridge.org/pronunciation/english/dictionary',
    );
    expect(PHONETICS_SPOTLIGHT_ENTRIES.length).toBeGreaterThanOrEqual(25);
    expect(IPA_SOUND_CARDS.length).toBeGreaterThanOrEqual(25);
  });

  it('builds phonetics quiz sets across focus areas and difficulties', () => {
    const silentQs = buildLearnPhoneticsQuiz({
      focus: 'silent-letters',
      difficulty: 'all',
      count: 4,
    });
    expect(silentQs).toHaveLength(4);
    expect(silentQs.every((q) => q.focus === 'silent-letters')).toBe(true);

    const mixedQs = buildLearnPhoneticsQuiz({
      focus: 'mixed',
      difficulty: 'all',
      count: 6,
    });
    expect(mixedQs).toHaveLength(6);
  });

  it('renders Sound & Lookup, IPA Sound Lab, and Phonetics Quiz inside Learn Phonetics', async () => {
    const user = userEvent.setup({ delay: null });
    render(<LearnPhoneticsStudio onClose={vi.fn()} />);

    // Default tab: Sound & Lookup showing "dictionary"
    expect(screen.getByRole('heading', { name: /^Learn Phonetics$/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /^dictionary$/i })).toBeInTheDocument();
    expect(screen.getByText('/ˈdɪk.ʃən.ər.i/')).toBeInTheDocument();
    expect(screen.getByText('/ˈdɪk.ʃə.ner.i/')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Open on Cambridge/i })).toHaveAttribute(
      'href',
      'https://dictionary.cambridge.org/pronunciation/english/dictionary',
    );

    // Search "subtle" -> displays Silent: b badge
    const search = screen.getByLabelText(/Search any English word for pronunciation/i);
    await user.clear(search);
    await user.type(search, 'subtle');
    await user.click(screen.getByRole('button', { name: /^Look Up$/i }));
    expect(screen.getByRole('heading', { name: /^subtle$/i })).toBeInTheDocument();
    expect(screen.getByText(/Silent: b/i)).toBeInTheDocument();

    // Integrated pronunciation evaluation (typed fallback)
    await user.type(screen.getByLabelText(/Your Spoken Attempt/i), 'subtle');
    expect(screen.getByText(/100% Accuracy/i)).toBeInTheDocument();

    // Switch to IPA Sound Lab & filter Diphthongs
    await user.click(screen.getByRole('tab', { name: /IPA Sound Lab/i }));
    await user.click(screen.getByRole('button', { name: /^Diphthongs$/i }));
    expect(screen.getByRole('heading', { name: /AY Glide/i })).toBeInTheDocument();

    // Switch to Phonetics Quiz, answer Q1, check instant explanation, finish round
    await user.click(screen.getByRole('tab', { name: /^Phonetics Quiz$/i }));
    await user.selectOptions(screen.getByLabelText(/Question Focus/i), 'silent-letters');
    expect(screen.getByText(/Question 1 of/i)).toBeInTheDocument();
    await user.click(screen.getAllByRole('radio')[0]);
    await user.click(screen.getByRole('button', { name: /Check Answer/i }));
    expect(screen.getByRole('status')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Next Question/i }));
    expect(screen.getByText(/Question 2 of/i)).toBeInTheDocument();

    // Inspect word button jumps back to Lookup tab
    const inspectBtn = screen.getByRole('button', { name: /Inspect .* in Lookup/i });
    await user.click(inspectBtn);
    expect(screen.getByRole('tab', { name: /Sound & Lookup/i })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(within(screen.getByTestId('learn-phonetics-studio')).getByRole('link', { name: /Open on Cambridge/i })).toBeInTheDocument();
  });
});
