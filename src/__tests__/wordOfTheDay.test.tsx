import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  getWordOfTheDay,
  WORD_OF_THE_DAY_BANK,
} from '../data/wordOfTheDay';
import { createInitialState } from '../data/seedBank';
import { SkillDetailView } from '../components/SkillDetailView';

describe('Vocabulary Word of the Day', () => {
  it('contains at least 365 completely unique words with full meaning, synonyms, antonyms, pronunciation, IPA, and syllables', () => {
    expect(WORD_OF_THE_DAY_BANK.length).toBeGreaterThanOrEqual(365);

    const seen = new Set<string>();
    for (const entry of WORD_OF_THE_DAY_BANK) {
      const key = entry.word.trim().toLowerCase();
      expect(seen.has(key)).toBe(false);
      seen.add(key);

      expect(entry.partOfSpeech.trim().length).toBeGreaterThan(0);
      expect(entry.meaning.trim().length).toBeGreaterThan(8);
      expect(entry.synonyms.length).toBeGreaterThanOrEqual(2);
      expect(entry.antonyms.length).toBeGreaterThanOrEqual(2);
      expect(entry.pronunciation.trim().length).toBeGreaterThan(0);
      expect(entry.phonetic.startsWith('/') && entry.phonetic.endsWith('/')).toBe(true);
      expect(entry.syllables.trim().length).toBeGreaterThan(0);
      expect(entry.syllableCount).toBeGreaterThanOrEqual(1);
      expect(entry.example.trim().length).toBeGreaterThan(10);
    }
  });

  it('changes daily without repeating a single word across 365 consecutive days including year rollover', () => {
    const start = new Date(2026, 11, 1); // Dec 1, 2026 -> crosses into 2027
    const seen = new Set<string>();
    for (let offset = 0; offset < 365; offset += 1) {
      const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + offset);
      const { entry } = getWordOfTheDay(d);
      const key = entry.word.toLowerCase();
      expect(seen.has(key)).toBe(false);
      seen.add(key);
    }
    expect(seen.size).toBe(365);
  });

  it('renders Word of the Day at the top of the Vocabulary tab and omits it on Grammar', () => {
    const state = createInitialState();
    const { entry } = getWordOfTheDay(new Date());

    const { rerender } = render(
      <SkillDetailView
        state={state}
        skill="vocabulary"
        onBackToHome={vi.fn()}
        onStartProgressivePractice={vi.fn()}
        onStartSkillMistakeClearance={vi.fn()}
        onPracticeTopic={vi.fn()}
      />,
    );

    const card = screen.getByTestId('word-of-the-day-card');
    expect(card).toBeInTheDocument();
    expect(card.textContent).toContain(entry.word);
    expect(card.textContent).toContain(entry.meaning);
    expect(card.textContent).toContain(entry.pronunciation);
    expect(card.textContent).toContain(entry.phonetic);
    expect(card.textContent).toContain(entry.syllables);
    expect(card.textContent).toContain(entry.synonyms[0]);
    expect(card.textContent).toContain(entry.antonyms[0]);
    const sentencesSection = screen.getByTestId('wotd-sentences-section');
    expect(sentencesSection.textContent).toContain('Sentences');
    expect(sentencesSection.textContent).toContain(entry.example);
    expect(sentencesSection.querySelectorAll('li').length).toBeGreaterThanOrEqual(3);
    const applicationSection = screen.getByTestId('wotd-application-section');
    expect(applicationSection.textContent).toContain('Application');
    expect(applicationSection.textContent).toContain('Try it:');
    expect(screen.getByRole('button', { name: new RegExp(`Pronounce ${entry.word}`, 'i') })).toBeInTheDocument();

    // Does not render on Grammar tab
    rerender(
      <SkillDetailView
        state={state}
        skill="grammar"
        onBackToHome={vi.fn()}
        onStartProgressivePractice={vi.fn()}
        onStartSkillMistakeClearance={vi.fn()}
        onPracticeTopic={vi.fn()}
      />,
    );
    expect(screen.queryByTestId('word-of-the-day-card')).not.toBeInTheDocument();
  });
});
