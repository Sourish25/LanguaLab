import {
  WORD_OF_THE_DAY_PART_1,
  type WordOfTheDayEntry,
} from './wordOfTheDayPart1';
import { WORD_OF_THE_DAY_PART_2 } from './wordOfTheDayPart2';

export type { WordOfTheDayEntry };

const RAW_BANK: readonly WordOfTheDayEntry[] = [
  ...WORD_OF_THE_DAY_PART_1,
  ...WORD_OF_THE_DAY_PART_2,
];

// Deduplicate defensively by lowercase word so no entry can ever repeat in a cycle
const seenWords = new Set<string>();
export const WORD_OF_THE_DAY_BANK: readonly WordOfTheDayEntry[] = RAW_BANK.filter(
  (entry) => {
    const key = entry.word.trim().toLowerCase();
    if (seenWords.has(key)) return false;
    seenWords.add(key);
    return true;
  },
);

/**
 * Returns a deterministic local calendar day index since epoch,
 * immune to DST transitions and year boundaries so every day displays
 * a distinct Word of the Day across the entire 620-word cycle without repeating.
 */
export function getDayOfYearIndex(date: Date = new Date()): number {
  const utcMidnight = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  return Math.max(0, Math.floor(utcMidnight / 86_400_000));
}

export function getWordOfTheDay(date: Date = new Date()): {
  entry: WordOfTheDayEntry;
  dayNumber: number;
  totalWords: number;
  dateLabel: string;
} {
  const totalWords = WORD_OF_THE_DAY_BANK.length;
  const dayOfYear = getDayOfYearIndex(date);
  const index = dayOfYear % totalWords;
  const dateLabel = date.toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
  return {
    entry: WORD_OF_THE_DAY_BANK[index],
    dayNumber: index + 1,
    totalWords,
    dateLabel,
  };
}
