const PRACTICED_KEY_PREFIX = 'langualab:practiced-words:v1:';

function getStorageKey(scope: 'pronunciation' | 'phonetics'): string {
  return `${PRACTICED_KEY_PREFIX}${scope}`;
}

export function loadPracticedWords(scope: 'pronunciation' | 'phonetics'): Set<string> {
  try {
    const raw = window.localStorage.getItem(getStorageKey(scope));
    if (!raw) return new Set();
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((w): w is string => typeof w === 'string').map((w) => w.toLowerCase()));
  } catch {
    return new Set();
  }
}

export function markWordPracticed(
  scope: 'pronunciation' | 'phonetics',
  word: string,
): Set<string> {
  const current = loadPracticedWords(scope);
  current.add(word.trim().toLowerCase());
  try {
    window.localStorage.setItem(getStorageKey(scope), JSON.stringify(Array.from(current)));
  } catch {
    // ignore storage quota errors
  }
  return current;
}

export function resetPracticedWords(scope: 'pronunciation' | 'phonetics'): void {
  try {
    window.localStorage.removeItem(getStorageKey(scope));
  } catch {
    // ignore
  }
}
