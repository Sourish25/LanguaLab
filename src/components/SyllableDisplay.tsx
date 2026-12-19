import type { WordOfTheDayEntry } from '../data/wordOfTheDay';

/**
 * Determines the 0-based index of the primary stressed syllable by locating
 * the ALL-CAPS chunk in the pronunciation respelling (e.g. "ih-FEM-ur-ul" -> 1).
 */
export function getPrimaryStressSyllableIndex(
  entry: Pick<WordOfTheDayEntry, 'pronunciation' | 'syllables'>,
): number {
  const parts = entry.syllables.split('·').map((s) => s.trim()).filter(Boolean);
  if (parts.length <= 1) return 0;

  const pronChunks = entry.pronunciation
    .split(/[\s-]+/)
    .map((c) => c.trim())
    .filter(Boolean);

  const stressedPronIdx = pronChunks.findIndex((chunk) => {
    const letters = chunk.replace(/[^A-Za-z]/g, '');
    return letters.length > 0 && letters === letters.toUpperCase();
  });

  if (stressedPronIdx === -1) return 0;
  if (stressedPronIdx >= parts.length) return parts.length - 1;
  return stressedPronIdx;
}

export function SyllableDisplay({
  entry,
}: {
  entry: Pick<WordOfTheDayEntry, 'pronunciation' | 'syllables'>;
}) {
  const parts = entry.syllables.split('·').map((s) => s.trim()).filter(Boolean);
  const stressIdx = getPrimaryStressSyllableIndex(entry);

  return (
    <span className="syllable-breakdown" aria-label={`Syllables: ${entry.syllables}`}>
      {parts.map((part, idx) => (
        <span key={`${part}-${idx}`}>
          {idx > 0 && <span className="syllable-dot"> · </span>}
          <span className={idx === stressIdx ? 'syllable-stressed' : 'syllable-unstressed'}>
            {part}
          </span>
        </span>
      ))}
    </span>
  );
}
