import { areEnglishVariantsEquivalent, toCanonicalEnglishToken } from './ukUsVariants';

export type DictationMode = 'quiz' | 'gap' | 'type' | 'shadow';
export type DictationAccent = 'en-US' | 'en-GB' | 'en-IN' | 'en-AU';
export type DictationSpeed = 0.75 | 0.9 | 1 | 1.15;

export const DICTATION_SPEED_CYCLE: readonly DictationSpeed[] = [0.75, 0.9, 1, 1.15];

export function getNextPlaybackSpeed(current: DictationSpeed): DictationSpeed {
  const idx = DICTATION_SPEED_CYCLE.indexOf(current);
  if (idx === -1) return 1;
  return DICTATION_SPEED_CYCLE[(idx + 1) % DICTATION_SPEED_CYCLE.length];
}

export interface DictationWordDiff {
  expected: string;
  actual: string;
  status: 'match' | 'close' | 'wrong' | 'missing';
}

export interface DictationEvalResult {
  exactMatch: boolean;
  accuracyPercent: number;
  matchedCount: number;
  totalWords: number;
  diff: DictationWordDiff[];
  extraWords: string[];
}

export interface EchoGapPart {
  kind: 'text' | 'gap';
  value: string;
  gapIndex?: number;
}

export interface DictationProgressState {
  completedSentenceIds: string[];
  completedLessonIds: string[];
  bestAccuracyBySentence: Record<string, number>;
  totalWordsDecoded: number;
  streakDays: number;
  lastActiveDate?: string;
}

export interface DictationPrefs {
  mode: DictationMode;
  accent: DictationAccent;
  speed: DictationSpeed;
  autoPlay: boolean;
}

const PROGRESS_STORAGE_KEY = 'langualab:listening-dictation:v1';
const PREFS_STORAGE_KEY = 'langualab:listening-dictation:prefs:v1';

export const DEFAULT_DICTATION_PREFS: DictationPrefs = {
  mode: 'quiz',
  accent: 'en-US',
  speed: 1,
  autoPlay: false,
};

export function normalizeDictationToken(raw: string): string {
  return raw
    .replace(/[\u2018\u2019]/g, "'")
    .toLowerCase()
    .replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, '');
}

function splitWords(text: string): string[] {
  return text
    .trim()
    .split(/\s+/)
    .map((w) => w.trim())
    .filter(Boolean);
}

function editDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i += 1) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j += 1) {
      const temp = dp[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost);
      prev = temp;
    }
  }
  return dp[n];
}

export function evaluateDictation(target: string, input: string): DictationEvalResult {
  const expectedRaw = splitWords(target);
  const actualRaw = splitWords(input);
  const expectedNorm = expectedRaw.map((w) => toCanonicalEnglishToken(normalizeDictationToken(w)));
  const actualNorm = actualRaw.map((w) => toCanonicalEnglishToken(normalizeDictationToken(w)));

  const diff: DictationWordDiff[] = [];
  let matchedCount = 0;

  for (let i = 0; i < expectedRaw.length; i += 1) {
    const expWord = expectedRaw[i];
    const exp = expectedNorm[i];
    const actRaw = actualRaw[i] ?? '';
    const act = actualNorm[i] ?? '';

    if (!act) {
      diff.push({ expected: expWord, actual: '', status: 'missing' });
    } else if (act === exp) {
      diff.push({ expected: expWord, actual: actRaw, status: 'match' });
      matchedCount += 1;
    } else {
      const maxClose = exp.length >= 6 ? 2 : exp.length >= 4 ? 1 : 0;
      const close = maxClose > 0 && editDistance(act, exp) <= maxClose;
      diff.push({ expected: expWord, actual: actRaw, status: close ? 'close' : 'wrong' });
    }
  }

  const extraWords = actualRaw.length > expectedRaw.length ? actualRaw.slice(expectedRaw.length) : [];
  const totalWords = expectedRaw.length;
  const accuracyPercent = totalWords > 0 ? Math.round((matchedCount / totalWords) * 100) : 0;
  const exactMatch = matchedCount === totalWords && extraWords.length === 0;

  return {
    exactMatch,
    accuracyPercent,
    matchedCount,
    totalWords,
    diff,
    extraWords,
  };
}

/** Builds DailyDictation-style masked word slots with progressive reveals. */
export function buildHintSentence(target: string, revealedCount: number): string[] {
  const words = splitWords(target);
  return words.map((word, idx) => {
    const clean = normalizeDictationToken(word);
    if (idx < revealedCount) return word;
    const underscores = '_'.repeat(Math.max(2, Math.min(8, clean.length || 3)));
    return underscores;
  });
}

/** Splits a sentence into plain words and focus blanks for CLSL's Echo Gap mode. */
export function buildEchoGapPrompt(target: string, focusWords: readonly string[]): {
  parts: EchoGapPart[];
  answers: string[];
} {
  const targetNormSet = new Set(
    focusWords.map((w) => toCanonicalEnglishToken(normalizeDictationToken(w))).filter(Boolean),
  );
  const used = new Set<string>();
  const words = splitWords(target);
  const parts: EchoGapPart[] = [];
  const answers: string[] = [];

  for (const raw of words) {
    const norm = toCanonicalEnglishToken(normalizeDictationToken(raw));
    const trailingMatch = raw.match(/([^a-zA-Z0-9]+)$/);
    const trailingPunct = trailingMatch ? trailingMatch[1] : '';
    const bare = trailingPunct ? raw.slice(0, -trailingPunct.length) : raw;

    if (targetNormSet.has(norm) && !used.has(norm)) {
      used.add(norm);
      const gapIndex = answers.length;
      answers.push(bare);
      parts.push({ kind: 'gap', value: bare, gapIndex });
      if (trailingPunct) {
        parts.push({ kind: 'text', value: trailingPunct });
      }
    } else {
      parts.push({ kind: 'text', value: raw });
    }
  }

  return { parts, answers };
}

export function evaluateEchoGaps(
  expectedAnswers: readonly string[],
  userInputs: readonly string[],
): {
  results: boolean[];
  correctCount: number;
  accuracyPercent: number;
  allCorrect: boolean;
} {
  const results = expectedAnswers.map((expected, idx) => {
    const act = normalizeDictationToken(userInputs[idx] ?? '');
    const exp = normalizeDictationToken(expected);
    return act.length > 0 && areEnglishVariantsEquivalent(act, exp);
  });
  const correctCount = results.filter(Boolean).length;
  const accuracyPercent =
    expectedAnswers.length > 0 ? Math.round((correctCount / expectedAnswers.length) * 100) : 0;
  return {
    results,
    correctCount,
    accuracyPercent,
    allCorrect: expectedAnswers.length > 0 && correctCount === expectedAnswers.length,
  };
}

function todayKey(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function yesterdayKey(now: Date = new Date()): string {
  const prev = new Date(now.getTime() - 86_400_000);
  return todayKey(prev);
}

function emptyProgress(): DictationProgressState {
  return {
    completedSentenceIds: [],
    completedLessonIds: [],
    bestAccuracyBySentence: {},
    totalWordsDecoded: 0,
    streakDays: 0,
  };
}

function readAllProgress(): Record<string, DictationProgressState> {
  try {
    const raw = window.localStorage.getItem(PROGRESS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return parsed as Record<string, DictationProgressState>;
  } catch {
    return {};
  }
}

export function loadDictationProgress(studentKey = 'guest'): DictationProgressState {
  const norm = studentKey.trim() || 'guest';
  const entry = readAllProgress()[norm];
  if (!entry || typeof entry !== 'object') return emptyProgress();
  return {
    completedSentenceIds: Array.isArray(entry.completedSentenceIds) ? entry.completedSentenceIds : [],
    completedLessonIds: Array.isArray(entry.completedLessonIds) ? entry.completedLessonIds : [],
    bestAccuracyBySentence:
      entry.bestAccuracyBySentence && typeof entry.bestAccuracyBySentence === 'object'
        ? entry.bestAccuracyBySentence
        : {},
    totalWordsDecoded: typeof entry.totalWordsDecoded === 'number' ? entry.totalWordsDecoded : 0,
    streakDays: typeof entry.streakDays === 'number' ? entry.streakDays : 0,
    ...(typeof entry.lastActiveDate === 'string' ? { lastActiveDate: entry.lastActiveDate } : {}),
  };
}

export function recordDictationCompletion(
  studentKey: string,
  payload: {
    sentenceId: string;
    lessonId: string;
    lessonSentenceIds: readonly string[];
    accuracyPercent: number;
    wordsDecoded: number;
    now?: Date;
  },
): DictationProgressState {
  const norm = studentKey.trim() || 'guest';
  const all = readAllProgress();
  const prev = loadDictationProgress(norm);

  const completedSet = new Set(prev.completedSentenceIds);
  const wasNewSentence = !completedSet.has(payload.sentenceId);
  if (payload.accuracyPercent >= 80) {
    completedSet.add(payload.sentenceId);
  }

  const bestMap = { ...prev.bestAccuracyBySentence };
  const prevBest = bestMap[payload.sentenceId] ?? 0;
  if (payload.accuracyPercent > prevBest) {
    bestMap[payload.sentenceId] = payload.accuracyPercent;
  }

  const lessonSet = new Set(prev.completedLessonIds);
  const allLessonDone =
    payload.lessonSentenceIds.length > 0 &&
    payload.lessonSentenceIds.every((id) => completedSet.has(id));
  if (allLessonDone) {
    lessonSet.add(payload.lessonId);
  }

  const now = payload.now ?? new Date();
  const today = todayKey(now);
  const yesterday = yesterdayKey(now);
  let nextStreak = prev.streakDays;
  if (prev.lastActiveDate === today) {
    nextStreak = Math.max(1, prev.streakDays);
  } else if (prev.lastActiveDate === yesterday) {
    nextStreak = Math.max(1, prev.streakDays) + 1;
  } else {
    nextStreak = 1;
  }

  const next: DictationProgressState = {
    completedSentenceIds: [...completedSet],
    completedLessonIds: [...lessonSet],
    bestAccuracyBySentence: bestMap,
    totalWordsDecoded: prev.totalWordsDecoded + (wasNewSentence ? Math.max(0, payload.wordsDecoded) : 0),
    streakDays: nextStreak,
    lastActiveDate: today,
  };

  all[norm] = next;
  try {
    window.localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(all));
  } catch {
    // Ignore storage quota errors.
  }
  return next;
}

export function recordFullLessonCompletion(
  studentKey: string,
  payload: {
    lessonId: string;
    lessonSentenceIds: readonly string[];
    accuracyPercent: number;
    wordsDecoded: number;
    now?: Date;
  },
): DictationProgressState {
  const norm = studentKey.trim() || 'guest';
  const all = readAllProgress();
  const prev = loadDictationProgress(norm);

  const completedSet = new Set(prev.completedSentenceIds);
  let newWordContribution = 0;
  const bestMap = { ...prev.bestAccuracyBySentence };

  for (const sId of payload.lessonSentenceIds) {
    if (!completedSet.has(sId)) {
      newWordContribution = payload.wordsDecoded;
    }
    if (payload.accuracyPercent >= 70) {
      completedSet.add(sId);
    }
    const prevBest = bestMap[sId] ?? 0;
    if (payload.accuracyPercent > prevBest) {
      bestMap[sId] = payload.accuracyPercent;
    }
  }

  const lessonSet = new Set(prev.completedLessonIds);
  if (payload.accuracyPercent >= 70 && payload.lessonSentenceIds.length > 0) {
    lessonSet.add(payload.lessonId);
  }

  const now = payload.now ?? new Date();
  const today = todayKey(now);
  const yesterday = yesterdayKey(now);
  let nextStreak = prev.streakDays;
  if (prev.lastActiveDate === today) {
    nextStreak = Math.max(1, prev.streakDays);
  } else if (prev.lastActiveDate === yesterday) {
    nextStreak = Math.max(1, prev.streakDays) + 1;
  } else {
    nextStreak = 1;
  }

  const next: DictationProgressState = {
    completedSentenceIds: [...completedSet],
    completedLessonIds: [...lessonSet],
    bestAccuracyBySentence: bestMap,
    totalWordsDecoded: prev.totalWordsDecoded + Math.max(0, newWordContribution),
    streakDays: nextStreak,
    lastActiveDate: today,
  };

  all[norm] = next;
  try {
    window.localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(all));
  } catch {
    // Ignore storage quota errors.
  }
  return next;
}

export function evaluateComprehensionAnswers(
  questions: readonly { id: string; correctIndex: number }[],
  selectedByQuestionId: Readonly<Record<string, number>>,
): {
  answeredCount: number;
  correctCount: number;
  totalQuestions: number;
  accuracyPercent: number;
  allCorrect: boolean;
  allAnswered: boolean;
  resultsByQuestionId: Record<string, boolean>;
} {
  const resultsByQuestionId: Record<string, boolean> = {};
  let answeredCount = 0;
  let correctCount = 0;

  for (const q of questions) {
    const picked = selectedByQuestionId[q.id];
    if (typeof picked === 'number') {
      answeredCount += 1;
      const ok = picked === q.correctIndex;
      resultsByQuestionId[q.id] = ok;
      if (ok) correctCount += 1;
    } else {
      resultsByQuestionId[q.id] = false;
    }
  }

  const totalQuestions = questions.length;
  const accuracyPercent = totalQuestions > 0 ? Math.round((correctCount / totalQuestions) * 100) : 0;

  return {
    answeredCount,
    correctCount,
    totalQuestions,
    accuracyPercent,
    allCorrect: totalQuestions > 0 && correctCount === totalQuestions,
    allAnswered: totalQuestions > 0 && answeredCount === totalQuestions,
    resultsByQuestionId,
  };
}

export function loadDictationPrefs(): DictationPrefs {
  try {
    const raw = window.localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_DICTATION_PREFS;
    const parsed = JSON.parse(raw) as Partial<DictationPrefs>;
    const mode: DictationMode =
      parsed.mode === 'gap' || parsed.mode === 'shadow' || parsed.mode === 'type' || parsed.mode === 'quiz'
        ? parsed.mode
        : 'quiz';
    const accent: DictationAccent =
      parsed.accent === 'en-GB' || parsed.accent === 'en-IN' || parsed.accent === 'en-AU'
        ? parsed.accent
        : 'en-US';
    const speed: DictationSpeed =
      parsed.speed === 0.75 || parsed.speed === 0.9 || parsed.speed === 1.15 ? parsed.speed : 1;
    return {
      mode,
      accent,
      speed,
      autoPlay: Boolean(parsed.autoPlay),
    };
  } catch {
    return DEFAULT_DICTATION_PREFS;
  }
}

export function saveDictationPrefs(prefs: DictationPrefs): void {
  try {
    window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors.
  }
}
