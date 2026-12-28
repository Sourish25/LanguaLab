import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  formatArchiveDateLabel,
  getArchiveDate,
  getThoughtForDay,
  getWordOfTheDay,
  MAX_WOTD_ARCHIVE_DAYS,
  WORD_OF_THE_DAY_BANK,
} from '../data/wordOfTheDay';
import { WORD_OF_THE_DAY_QUOTES } from '../data/wordOfTheDayQuotes';
import {
  getWordOfTheDayUsage,
  type WordUsageContext,
} from '../data/wordOfTheDayUsage';
import { createInitialState } from '../data/seedBank';
import { SkillDetailView } from '../components/SkillDetailView';

const ALLOWED_CONTEXTS = new Set<WordUsageContext>([
  'Academic',
  'News',
  'Workplace',
  'Everyday',
]);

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

      // Enforce zero em dashes across the entire word bank
      expect(entry.word).not.toContain('—');
      expect(entry.partOfSpeech).not.toContain('—');
      expect(entry.meaning).not.toContain('—');
      expect(entry.example).not.toContain('—');
      expect(entry.pronunciation).not.toContain('—');
      expect(entry.phonetic).not.toContain('—');
      expect(entry.syllables).not.toContain('—');
      for (const syn of entry.synonyms) expect(syn).not.toContain('—');
      for (const ant of entry.antonyms) expect(ant).not.toContain('—');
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

  it('provides context-tagged usage sentences and application guidance without em dashes for every word', () => {
    for (const entry of WORD_OF_THE_DAY_BANK) {
      const usage = getWordOfTheDayUsage(entry);
      expect(usage.usageExamples.length).toBeGreaterThanOrEqual(3);
      expect(usage.sentences).toEqual(usage.usageExamples.map((item) => item.sentence));
      expect(usage.sentences).toContain(entry.example);

      for (const ex of usage.usageExamples) {
        expect(ALLOWED_CONTEXTS.has(ex.context)).toBe(true);
        expect(ex.sentence.trim().length).toBeGreaterThan(12);
        expect(ex.sentence).not.toContain('—');
        expect(ex.sentence.toLowerCase()).not.toContain('fit the intended tone');
        const escaped = entry.word.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        expect(ex.sentence).not.toMatch(new RegExp(`checked whether\\s+"${escaped}"`, 'i'));
        expect(ex.sentence).toMatch(new RegExp(`\\b${escaped}`, 'i'));
      }

      expect(usage.application.trim().length).toBeGreaterThan(15);
      expect(usage.application).not.toContain('—');
      expect(usage.promptToTry.trim().length).toBeGreaterThan(10);
      expect(usage.promptToTry).not.toContain('—');
    }

    const unanimous = WORD_OF_THE_DAY_BANK.find((w) => w.word === 'Unanimous');
    expect(unanimous).toBeDefined();
    expect(getWordOfTheDayUsage(unanimous!).application).toContain('"a unanimous approach"');
    expect(getWordOfTheDayUsage(unanimous!).application).not.toContain('"an unanimous approach"');

    const ubiquitous = WORD_OF_THE_DAY_BANK.find((w) => w.word === 'Ubiquitous');
    expect(ubiquitous).toBeDefined();
    expect(getWordOfTheDayUsage(ubiquitous!).application).toContain('"a ubiquitous approach"');

    const urbane = WORD_OF_THE_DAY_BANK.find((w) => w.word === 'Urbane');
    expect(urbane).toBeDefined();
    expect(getWordOfTheDayUsage(urbane!).application).toContain('"an urbane approach"');
  });

  it('provides curated, non-empty Thought for Today quotes with zero em dashes and 31 distinct quotes across the 30-day archive', () => {
    expect(WORD_OF_THE_DAY_QUOTES.length).toBeGreaterThan(MAX_WOTD_ARCHIVE_DAYS);

    const bankSeen = new Set<string>();
    for (const quote of WORD_OF_THE_DAY_QUOTES) {
      expect(quote.text.trim().length).toBeGreaterThan(10);
      expect(quote.author.trim().length).toBeGreaterThan(2);
      expect(quote.text).not.toContain('—');
      expect(quote.author).not.toContain('—');

      const key = quote.text.trim().toLowerCase();
      expect(bankSeen.has(key)).toBe(false);
      bankSeen.add(key);
    }

    const baseDate = new Date(2027, 0, 5); // crosses back into Dec 2026
    const archiveQuotes = new Set<string>();
    for (let daysAgo = 0; daysAgo <= MAX_WOTD_ARCHIVE_DAYS; daysAgo += 1) {
      const d = getArchiveDate(baseDate, daysAgo);
      const quote = getThoughtForDay(d);
      expect(quote).toEqual(getWordOfTheDay(d).thought);
      archiveQuotes.add(quote.text);
    }
    expect(archiveQuotes.size).toBe(MAX_WOTD_ARCHIVE_DAYS + 1);
  });

  it('clamps archive dates strictly between today and 30 days back and formats labels clearly', () => {
    const base = new Date(2027, 0, 5); // Jan 5, 2027

    expect(getArchiveDate(base, -5)).toEqual(new Date(2027, 0, 5));
    expect(getArchiveDate(base, 0)).toEqual(new Date(2027, 0, 5));
    expect(getArchiveDate(base, 1)).toEqual(new Date(2027, 0, 4));
    expect(getArchiveDate(base, 30)).toEqual(new Date(2026, 11, 6));
    expect(getArchiveDate(base, 45)).toEqual(new Date(2026, 11, 6));

    expect(formatArchiveDateLabel(base, base)).toContain('Today,');
    expect(formatArchiveDateLabel(getArchiveDate(base, 1), base)).toContain('Yesterday,');
    const olderLabel = formatArchiveDateLabel(getArchiveDate(base, 5), base);
    expect(olderLabel).not.toContain('Today');
    expect(olderLabel).not.toContain('Yesterday');
  });

  it('does not render Word of the Day on the Vocabulary or Grammar tabs (moved to The Lexicon)', () => {
    const state = createInitialState();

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

    expect(screen.queryByTestId('word-of-the-day-card')).not.toBeInTheDocument();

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
