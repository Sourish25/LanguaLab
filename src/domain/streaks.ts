import { getStudentsForTeacher, normalizeAccessId } from './accessIds';
import type {
  LanguaLabState,
  MistakeRecord,
  SpeakingAttempt,
  StudentTeacherMessage,
  TestAttempt,
  WritingSubmission,
} from '../types/domain';

export type LeaderboardSortKey = 'daily' | 'correct' | 'best-daily' | 'best-correct';

export interface WeeklyLeaderboardWindow {
  weekKey: string;
  label: string;
  startsAtMs: number;
  endsAtMs: number;
  resetAtMs: number;
  resetLabel: string;
}

export interface StreakDayCell {
  key: string;
  label: string;
  active: boolean;
  isToday: boolean;
}

export interface StudentStreakStats {
  dailyStreakDays: number;
  bestDailyStreakDays: number;
  practicedToday: boolean;
  totalPracticeDays: number;
  currentCorrectStreak: number;
  bestCorrectStreak: number;
  totalAnswered: number;
  totalCorrect: number;
  accuracyPercent: number | null;
  recentDays: StreakDayCell[];
  recentOutcomes: boolean[];
}

export interface LeaderboardEntry extends StudentStreakStats {
  rank: number;
  studentId: string;
  displayName: string;
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export function toLocalDayKey(input: string | number | Date): string | null {
  const d = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(d.getTime())) return null;
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function dayKeyToUtcOrdinal(key: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  return Math.floor(Date.UTC(year, month, day) / MS_PER_DAY);
}

function computeDailyStreakFromKeys(
  dayKeys: ReadonlySet<string>,
  nowMs: number,
): { dailyStreakDays: number; bestDailyStreakDays: number; practicedToday: boolean } {
  if (dayKeys.size === 0) {
    return { dailyStreakDays: 0, bestDailyStreakDays: 0, practicedToday: false };
  }

  const todayKey = toLocalDayKey(nowMs);
  const yesterdayKey = toLocalDayKey(nowMs - MS_PER_DAY);
  const practicedToday = Boolean(todayKey && dayKeys.has(todayKey));

  const ordinals = Array.from(dayKeys)
    .map(dayKeyToUtcOrdinal)
    .filter((v): v is number => v !== null)
    .sort((a, b) => a - b);

  let best = 0;
  let run = 0;
  let prev: number | null = null;
  for (const ord of ordinals) {
    if (prev !== null && ord === prev + 1) {
      run += 1;
    } else {
      run = 1;
    }
    if (run > best) best = run;
    prev = ord;
  }

  const anchorKey = practicedToday
    ? todayKey
    : yesterdayKey && dayKeys.has(yesterdayKey)
      ? yesterdayKey
      : null;

  let current = 0;
  if (anchorKey) {
    const anchorOrd = dayKeyToUtcOrdinal(anchorKey);
    if (anchorOrd !== null) {
      const ordinalSet = new Set(ordinals);
      let cursor = anchorOrd;
      while (ordinalSet.has(cursor)) {
        current += 1;
        cursor -= 1;
      }
    }
  }

  return {
    dailyStreakDays: current,
    bestDailyStreakDays: best,
    practicedToday,
  };
}

export function computeStudentStreaks(params: {
  attempts: readonly TestAttempt[];
  writingSubmissions?: readonly WritingSubmission[];
  speakingAttempts?: readonly SpeakingAttempt[];
  mistakes?: readonly MistakeRecord[];
  nowMs?: number;
}): StudentStreakStats {
  const {
    attempts,
    writingSubmissions = [],
    speakingAttempts = [],
    mistakes = [],
    nowMs = Date.now(),
  } = params;

  const activeDayKeys = new Set<string>();
  for (const attempt of attempts) {
    const key = toLocalDayKey(attempt.completedAt || attempt.startedAt);
    if (key) activeDayKeys.add(key);
  }
  for (const sub of writingSubmissions) {
    const key = toLocalDayKey(sub.submittedAt);
    if (key) activeDayKeys.add(key);
  }
  for (const att of speakingAttempts) {
    const key = toLocalDayKey(att.submittedAt);
    if (key) activeDayKeys.add(key);
  }
  for (const mistake of mistakes) {
    if (mistake.clearedAt) {
      const key = toLocalDayKey(mistake.clearedAt);
      if (key) activeDayKeys.add(key);
    }
  }

  const { dailyStreakDays, bestDailyStreakDays, practicedToday } = computeDailyStreakFromKeys(
    activeDayKeys,
    nowMs,
  );

  // Order attempts oldest -> newest so correctness streak reflects chronological answers.
  const orderedAttempts = [...attempts].sort((a, b) => {
    const ta = new Date(a.completedAt || a.startedAt).getTime();
    const tb = new Date(b.completedAt || b.startedAt).getTime();
    return ta - tb;
  });

  let currentCorrectStreak = 0;
  let bestCorrectStreak = 0;
  let totalAnswered = 0;
  let totalCorrect = 0;
  const recentOutcomes: boolean[] = [];

  for (const attempt of orderedAttempts) {
    if (attempt.questionDetails && attempt.questionDetails.length > 0) {
      for (const detail of attempt.questionDetails) {
        totalAnswered += 1;
        recentOutcomes.push(Boolean(detail.isCorrect));
        if (detail.isCorrect) {
          totalCorrect += 1;
          currentCorrectStreak += 1;
          if (currentCorrectStreak > bestCorrectStreak) {
            bestCorrectStreak = currentCorrectStreak;
          }
        } else {
          currentCorrectStreak = 0;
        }
      }
    } else if (attempt.totalQuestions > 0) {
      totalAnswered += attempt.totalQuestions;
      totalCorrect += attempt.correctCount;
      for (let i = 0; i < attempt.wrongCount; i += 1) {
        recentOutcomes.push(false);
      }
      for (let i = 0; i < attempt.correctCount; i += 1) {
        recentOutcomes.push(true);
      }
      if (attempt.wrongCount === 0 && attempt.correctCount === attempt.totalQuestions) {
        currentCorrectStreak += attempt.correctCount;
        if (currentCorrectStreak > bestCorrectStreak) {
          bestCorrectStreak = currentCorrectStreak;
        }
      } else {
        currentCorrectStreak = 0;
      }
    }
  }

  const todayDate = new Date(nowMs);
  const weekdayShort = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
  const recentDays: StreakDayCell[] = [];
  for (let offset = 6; offset >= 0; offset -= 1) {
    const d = new Date(
      todayDate.getFullYear(),
      todayDate.getMonth(),
      todayDate.getDate() - offset,
      12,
      0,
      0,
      0,
    );
    const key = toLocalDayKey(d) ?? '';
    recentDays.push({
      key,
      label: weekdayShort[d.getDay()],
      active: key !== '' && activeDayKeys.has(key),
      isToday: offset === 0,
    });
  }

  const accuracyPercent =
    totalAnswered > 0 ? Math.round((totalCorrect / totalAnswered) * 100) : null;

  return {
    dailyStreakDays,
    bestDailyStreakDays,
    practicedToday,
    totalPracticeDays: activeDayKeys.size,
    currentCorrectStreak,
    bestCorrectStreak,
    totalAnswered,
    totalCorrect,
    accuracyPercent,
    recentDays,
    recentOutcomes: recentOutcomes.slice(-12),
  };
}

function formatShortDay(ms: number): string {
  const d = new Date(ms);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function getWeeklyLeaderboardWindow(nowMs: number = Date.now()): WeeklyLeaderboardWindow {
  const d = new Date(nowMs);
  // Shift so Monday = 0, Tuesday = 1, ..., Sunday = 6
  const dayOffset = (d.getDay() + 6) % 7;
  const start = new Date(d.getFullYear(), d.getMonth(), d.getDate() - dayOffset, 0, 0, 0, 0);
  const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6, 23, 59, 59, 999);
  const nextReset = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 7, 0, 0, 0, 0);
  const weekKey = toLocalDayKey(start) ?? `${start.getFullYear()}-01-01`;
  return {
    weekKey,
    label: `${formatShortDay(start.getTime())} - ${formatShortDay(end.getTime())}`,
    startsAtMs: start.getTime(),
    endsAtMs: end.getTime(),
    resetAtMs: nextReset.getTime(),
    resetLabel: `Mon ${formatShortDay(nextReset.getTime())}, 12:00 AM`,
  };
}

export function getPreviousWeeklyLeaderboardWindow(
  nowMs: number = Date.now(),
): WeeklyLeaderboardWindow {
  const current = getWeeklyLeaderboardWindow(nowMs);
  return getWeeklyLeaderboardWindow(current.startsAtMs - MS_PER_DAY);
}

function isInWindow(iso: string | undefined, window: WeeklyLeaderboardWindow): boolean {
  if (!iso) return false;
  const ms = new Date(iso).getTime();
  if (Number.isNaN(ms)) return false;
  return ms >= window.startsAtMs && ms <= window.endsAtMs;
}

export function computeLeaderboardEntries(
  state: LanguaLabState,
  options?: {
    teacherId?: string;
    sortBy?: LeaderboardSortKey;
    nowMs?: number;
    weekWindow?: WeeklyLeaderboardWindow;
  },
): LeaderboardEntry[] {
  const sortBy = options?.sortBy ?? 'daily';
  const nowMs = options?.nowMs ?? Date.now();
  const weekWindow = options?.weekWindow ?? getWeeklyLeaderboardWindow(nowMs);
  const effectiveNowMs = Math.min(nowMs, weekWindow.endsAtMs);
  const cohort = options?.teacherId
    ? getStudentsForTeacher(state.accessIds, options.teacherId)
    : state.accessIds.filter((c) => c.role === 'student');

  const rawEntries: Omit<LeaderboardEntry, 'rank'>[] = cohort.map((cred) => {
    const normId = normalizeAccessId(cred.id);
    const studentAttempts = state.attempts.filter(
      (a) =>
        a.studentId &&
        normalizeAccessId(a.studentId) === normId &&
        isInWindow(a.completedAt || a.startedAt, weekWindow),
    );
    const studentWriting = (state.writingSubmissions ?? []).filter(
      (s) =>
        s.studentId &&
        normalizeAccessId(s.studentId) === normId &&
        isInWindow(s.submittedAt, weekWindow),
    );
    const studentSpeaking = (state.speakingAttempts ?? []).filter(
      (a) =>
        a.studentId &&
        normalizeAccessId(a.studentId) === normId &&
        isInWindow(a.submittedAt, weekWindow),
    );
    const studentMistakes = state.mistakes.filter(
      (m) =>
        m.studentId &&
        normalizeAccessId(m.studentId) === normId &&
        isInWindow(m.clearedAt, weekWindow),
    );
    const stats = computeStudentStreaks({
      attempts: studentAttempts,
      writingSubmissions: studentWriting,
      speakingAttempts: studentSpeaking,
      mistakes: studentMistakes,
      nowMs: effectiveNowMs,
    });

    return {
      studentId: cred.id,
      displayName: cred.label,
      ...stats,
    };
  });

  rawEntries.sort((a, b) => {
    const primary =
      sortBy === 'correct'
        ? b.currentCorrectStreak - a.currentCorrectStreak
        : sortBy === 'best-daily'
          ? b.bestDailyStreakDays - a.bestDailyStreakDays
          : sortBy === 'best-correct'
            ? b.bestCorrectStreak - a.bestCorrectStreak
            : b.dailyStreakDays - a.dailyStreakDays;
    if (primary !== 0) return primary;
    if (b.currentCorrectStreak !== a.currentCorrectStreak) {
      return b.currentCorrectStreak - a.currentCorrectStreak;
    }
    if (b.dailyStreakDays !== a.dailyStreakDays) {
      return b.dailyStreakDays - a.dailyStreakDays;
    }
    if (b.bestDailyStreakDays !== a.bestDailyStreakDays) {
      return b.bestDailyStreakDays - a.bestDailyStreakDays;
    }
    if (b.bestCorrectStreak !== a.bestCorrectStreak) {
      return b.bestCorrectStreak - a.bestCorrectStreak;
    }
    if (b.totalCorrect !== a.totalCorrect) {
      return b.totalCorrect - a.totalCorrect;
    }
    return a.studentId.localeCompare(b.studentId);
  });

  return rawEntries.map((entry, idx) => ({
    rank: idx + 1,
    ...entry,
  }));
}

export function awardCompletedWeeklyLeaderboardCycle(
  state: LanguaLabState,
  nowMs: number = Date.now(),
): { nextState: LanguaLabState; awardedCount: number } {
  const prevWindow = getPreviousWeeklyLeaderboardWindow(nowMs);
  const existingCycles = new Set(state.rewardedLeaderboardCycles ?? []);
  const teacherIds = state.accessIds
    .filter((c) => c.role === 'teacher')
    .map((c) => normalizeAccessId(c.id));

  if (teacherIds.length === 0) {
    return { nextState: state, awardedCount: 0 };
  }

  const createdMessages: StudentTeacherMessage[] = [];
  const nextCycles = [...existingCycles];
  const createdAt = new Date(nowMs).toISOString();

  for (const teacherId of teacherIds) {
    const cycleKey = `${prevWindow.weekKey}:${teacherId}`;
    if (existingCycles.has(cycleKey)) continue;

    const entries = computeLeaderboardEntries(state, {
      teacherId,
      sortBy: 'daily',
      nowMs,
      weekWindow: prevWindow,
    });
    const activeWinners = entries
      .filter((e) => e.totalPracticeDays > 0 || e.totalAnswered > 0)
      .slice(0, 10);

    if (activeWinners.length === 0) continue;

    const teacherCred = state.accessIds.find(
      (c) => c.role === 'teacher' && normalizeAccessId(c.id) === teacherId,
    );
    const senderName = teacherCred ? `${teacherCred.label} · Weekly Leaderboard` : 'Weekly Leaderboard';

    for (const winner of activeWinners) {
      createdMessages.push({
        id: `lb-win-${prevWindow.weekKey}-${teacherId}-${winner.studentId}`,
        studentId: winner.studentId,
        studentName: winner.displayName,
        teacherId,
        teacherName: senderName,
        kind: 'announcement',
        assignmentTitle: `Weekly Top 10 · Rank #${winner.rank}`,
        message: `Congratulations! You finished #${winner.rank} on the Weekly Leaderboard (${prevWindow.label}) with a ${winner.bestDailyStreakDays}-day streak and ${winner.bestCorrectStreak} best correctness streak.`,
        createdAt,
      });
    }

    nextCycles.push(cycleKey);
  }

  if (createdMessages.length === 0) {
    return { nextState: state, awardedCount: 0 };
  }

  return {
    nextState: {
      ...state,
      teacherMessages: [...createdMessages, ...state.teacherMessages],
      rewardedLeaderboardCycles: nextCycles,
    },
    awardedCount: createdMessages.length,
  };
}
