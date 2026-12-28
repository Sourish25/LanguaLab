import { fireEvent, render, screen } from '@testing-library/react';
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
import { WordOfTheDayCard } from '../components/WordOfTheDayCard';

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

  it('supports day-by-day archive browsing up to 30 days back and blocks future dates', () => {
    const cancelSpy = vi.fn();
    const originalSpeech = window.speechSynthesis;
    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      value: {
        cancel: cancelSpy,
        speak: vi.fn(),
      },
    });

    try {
      const baseDate = new Date(2027, 0, 5, 9, 0, 0); // Jan 5, 2027 -> crosses into Dec 2026
      const { rerender, unmount } = render(<WordOfTheDayCard date={baseDate} />);

      const card = screen.getByTestId('word-of-the-day-card');
      const body = screen.getByTestId('wotd-body');
      const expandBtn = screen.getByRole('button', { name: 'Expand Word of the Day' });
      const todayData = getWordOfTheDay(baseDate);

      // Minimized by default, with the word still visible
      expect(card).toHaveClass('is-collapsed');
      expect(body).toHaveClass('is-collapsed');
      expect(body).toHaveAttribute('aria-hidden', 'true');
      expect(expandBtn).toHaveAttribute('aria-expanded', 'false');
      expect(screen.getByRole('heading', { name: todayData.entry.word })).toBeVisible();
      expect(screen.getByRole('button', { name: `Pronounce ${todayData.entry.word}` })).toBeVisible();

      // Expand to access archive navigation and full details
      fireEvent.click(expandBtn);
      const minimizeBtn = screen.getByRole('button', { name: 'Minimize Word of the Day' });
      expect(card).not.toHaveClass('is-collapsed');
      expect(body).not.toHaveClass('is-collapsed');
      expect(body).toHaveAttribute('aria-hidden', 'false');
      expect(minimizeBtn).toHaveAttribute('aria-expanded', 'true');

      const prevBtn = screen.getByRole('button', { name: 'Previous day' });
      const todayBtn = screen.getByRole('button', { name: 'Today' });
      const nextBtn = screen.getByRole('button', { name: 'Next day' });
      const dateLabel = screen.getByTestId('wotd-date-label');

      // Initial state: Today
      expect(card.textContent).toContain(todayData.entry.word);
      expect(card.textContent).toContain(todayData.thought.text);
      expect(card.textContent).toContain(todayData.thought.author);
      expect(dateLabel.textContent).toContain('Today,');
      expect(todayBtn).toBeDisabled();
      expect(nextBtn).toBeDisabled();
      expect(prevBtn).toBeEnabled();

      // Step back 1 day -> Yesterday
      fireEvent.click(prevBtn);
      const yesterdayData = getWordOfTheDay(getArchiveDate(baseDate, 1));
      expect(cancelSpy).toHaveBeenCalled();
      expect(card.textContent).toContain(yesterdayData.entry.word);
      expect(card.textContent).toContain(yesterdayData.thought.text);
      expect(dateLabel.textContent).toContain('Yesterday,');
      expect(card.textContent).toContain('Archive · 1d ago');
      expect(todayBtn).toBeEnabled();
      expect(nextBtn).toBeEnabled();

      // Walk to the oldest allowed day (30 days ago)
      const seenWords = new Set<string>([todayData.entry.word, yesterdayData.entry.word]);
      const seenQuotes = new Set<string>([todayData.thought.text, yesterdayData.thought.text]);
      for (let step = 2; step <= MAX_WOTD_ARCHIVE_DAYS; step += 1) {
        fireEvent.click(prevBtn);
        const dayData = getWordOfTheDay(getArchiveDate(baseDate, step));
        seenWords.add(dayData.entry.word);
        seenQuotes.add(dayData.thought.text);
        expect(card.textContent).toContain(dayData.entry.word);
      }
      expect(seenWords.size).toBe(MAX_WOTD_ARCHIVE_DAYS + 1);
      expect(seenQuotes.size).toBe(MAX_WOTD_ARCHIVE_DAYS + 1);
      expect(prevBtn).toBeDisabled();
      expect(nextBtn).toBeEnabled();
      expect(card.textContent).toContain(`Archive · ${MAX_WOTD_ARCHIVE_DAYS}d ago`);

      // Step forward 1 day -> 29 days ago
      fireEvent.click(nextBtn);
      const day29Data = getWordOfTheDay(getArchiveDate(baseDate, MAX_WOTD_ARCHIVE_DAYS - 1));
      expect(card.textContent).toContain(day29Data.entry.word);
      expect(prevBtn).toBeEnabled();

      // Jump straight back to Today
      fireEvent.click(todayBtn);
      expect(card.textContent).toContain(todayData.entry.word);
      expect(dateLabel.textContent).toContain('Today,');
      expect(todayBtn).toBeDisabled();
      expect(nextBtn).toBeDisabled();
      expect(prevBtn).toBeEnabled();
      // Re-rendering with a new Date instance on the SAME calendar day keeps archive offset
      fireEvent.click(prevBtn);
      expect(card.textContent).toContain(yesterdayData.entry.word);
      rerender(<WordOfTheDayCard date={new Date(2027, 0, 5, 18, 30, 0)} />);
      expect(card.textContent).toContain(yesterdayData.entry.word);
      expect(card.textContent).toContain('Archive · 1d ago');

      // Re-rendering with a DIFFERENT calendar day resets back to Today for that date
      const nextBase = new Date(2027, 0, 6, 9, 0, 0);
      rerender(<WordOfTheDayCard date={nextBase} />);
      expect(card.textContent).toContain(getWordOfTheDay(nextBase).entry.word);
      expect(dateLabel.textContent).toContain('Today,');

      // Unmounting cancels active speechSynthesis
      cancelSpy.mockClear();
      unmount();
      expect(cancelSpy).toHaveBeenCalledTimes(1);
    } finally {
      Object.defineProperty(window, 'speechSynthesis', {
        configurable: true,
        value: originalSpeech,
      });
    }
  });

  it('renders Word of the Day at the top of the Vocabulary tab and omits it on Grammar', () => {
    const state = createInitialState();
    const { entry, thought } = getWordOfTheDay(new Date());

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
    expect(card).toHaveClass('is-collapsed');
    expect(screen.getByRole('heading', { name: entry.word })).toBeVisible();
    expect(screen.getByRole('button', { name: new RegExp(`Pronounce ${entry.word}`, 'i') })).toBeVisible();

    // Expand card to verify full editorial details
    fireEvent.click(screen.getByRole('button', { name: 'Expand Word of the Day' }));
    expect(card).not.toHaveClass('is-collapsed');
    expect(card.textContent).toContain(entry.word);
    expect(card.textContent).toContain(entry.meaning);
    expect(card.textContent).toContain(entry.pronunciation);
    expect(card.textContent).toContain(entry.phonetic);
    expect(card.textContent).toContain(entry.syllables);
    expect(card.textContent).toContain(entry.synonyms[0]);
    expect(card.textContent).toContain(entry.antonyms[0]);

    // Explicitly excludes Etymology and Notes sections
    const sectionLabels = Array.from(
      card.querySelectorAll('.wotd-section-label'),
    ).map((el) => el.textContent?.trim().toLowerCase() ?? '');
    expect(sectionLabels.some((label) => label.includes('etymology'))).toBe(false);
    expect(sectionLabels.some((label) => label.includes('notes'))).toBe(false);

    const sentencesSection = screen.getByTestId('wotd-sentences-section');
    expect(sentencesSection.textContent).toContain('Sentences');
    expect(sentencesSection.textContent).toContain(entry.example);
    expect(sentencesSection.querySelectorAll('li').length).toBeGreaterThanOrEqual(3);
    expect(sentencesSection.querySelectorAll('.wotd-context-tag').length).toBeGreaterThanOrEqual(3);

    const applicationSection = screen.getByTestId('wotd-application-section');
    expect(applicationSection.textContent).toContain('Application');
    expect(applicationSection.textContent).toContain('Try it:');

    const thoughtSection = screen.getByTestId('wotd-thought-section');
    expect(thoughtSection.textContent).toContain('Thought for Today');
    expect(thoughtSection.textContent).toContain(thought.text);
    expect(thoughtSection.textContent).toContain(thought.author);

    expect(screen.getByTestId('wotd-archive-nav')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: new RegExp(`Pronounce ${entry.word}`, 'i') })).toBeInTheDocument();

    // Can minimize back down while keeping the word visible
    fireEvent.click(screen.getByRole('button', { name: 'Minimize Word of the Day' }));
    expect(card).toHaveClass('is-collapsed');
    expect(screen.getByRole('heading', { name: entry.word })).toBeVisible();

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
