import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import App from '../App';
import { NotificationsDialog } from '../components/NotificationsDialog';
import { LeaderboardView } from '../components/LeaderboardView';
import { createInitialState } from '../data/seedBank';
import {
  DEMO_STUDENT_ID,
  DEMO_STUDENT_PASSWORD,
  DEMO_TEACHER_ID,
  DEMO_TEACHER_PASSWORD,
} from '../domain/accessIds';
import { recordAssessmentSubmission } from '../domain/actions';
import {
  awardCompletedWeeklyLeaderboardCycle,
  computeLeaderboardEntries,
  computeStudentStreaks,
  getPreviousWeeklyLeaderboardWindow,
  getWeeklyLeaderboardWindow,
} from '../domain/streaks';

async function signInWithId(
  user: ReturnType<typeof userEvent.setup>,
  id: string,
  password = id.startsWith('TCH-') ? DEMO_TEACHER_PASSWORD : DEMO_STUDENT_PASSWORD,
) {
  await user.type(screen.getByLabelText(/^Access ID$/i), id);
  await user.type(screen.getByLabelText(/^Password$/i), password);
  await user.click(screen.getByRole('button', { name: /^Sign In$/i }));
}

function isoDaysAgo(baseMs: number, daysAgo: number): string {
  return new Date(baseMs - daysAgo * 24 * 60 * 60 * 1000).toISOString();
}

describe('Daily Practice Streak, Correctness Streak & Leaderboard', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('computes daily practice streak and chronological correctness streak accurately', () => {
    const base = createInitialState();
    const qs = base.bank.slice(0, 5);
    const nowMs = new Date(2026, 5, 10, 12, 0, 0).getTime();

    // Day -2: 2 correct
    const r2 = recordAssessmentSubmission(base, {
      assignmentId: 'd-2',
      assignmentTitle: 'Day -2',
      startedAt: isoDaysAgo(nowMs, 2),
      items: [
        { sectionNumber: 1, question: qs[0] },
        { sectionNumber: 1, question: qs[1] },
      ],
      answers: { [qs[0].id]: qs[0].correctIndex, [qs[1].id]: qs[1].correctIndex },
      student: { accessId: DEMO_STUDENT_ID, displayName: 'Demo Student' },
    });
    let s = r2.nextState;
    s = {
      ...s,
      attempts: s.attempts.map((a) =>
        a.id === r2.attempt.id ? { ...a, completedAt: isoDaysAgo(nowMs, 2) } : a,
      ),
    };

    // Day -1: 1 wrong then 1 correct (resets correctness streak to 1)
    const r1 = recordAssessmentSubmission(s, {
      assignmentId: 'd-1',
      assignmentTitle: 'Day -1',
      startedAt: isoDaysAgo(nowMs, 1),
      items: [
        { sectionNumber: 1, question: qs[2] },
        { sectionNumber: 1, question: qs[3] },
      ],
      answers: { [qs[2].id]: (qs[2].correctIndex + 1) % 4, [qs[3].id]: qs[3].correctIndex },
      student: { accessId: DEMO_STUDENT_ID, displayName: 'Demo Student' },
    });
    s = r1.nextState;
    s = {
      ...s,
      attempts: s.attempts.map((a) =>
        a.id === r1.attempt.id ? { ...a, completedAt: isoDaysAgo(nowMs, 1) } : a,
      ),
    };

    // Day 0: 1 correct (daily streak = 3, correctness streak = 2, best correct = 2)
    const r0 = recordAssessmentSubmission(s, {
      assignmentId: 'd-0',
      assignmentTitle: 'Today',
      startedAt: isoDaysAgo(nowMs, 0),
      items: [{ sectionNumber: 1, question: qs[4] }],
      answers: { [qs[4].id]: qs[4].correctIndex },
      student: { accessId: DEMO_STUDENT_ID, displayName: 'Demo Student' },
    });
    s = r0.nextState;
    s = {
      ...s,
      attempts: s.attempts.map((a) =>
        a.id === r0.attempt.id ? { ...a, completedAt: isoDaysAgo(nowMs, 0) } : a,
      ),
    };

    const stats = computeStudentStreaks({ attempts: s.attempts, nowMs });
    expect(stats.dailyStreakDays).toBe(3);
    expect(stats.bestDailyStreakDays).toBe(3);
    expect(stats.practicedToday).toBe(true);
    expect(stats.currentCorrectStreak).toBe(2);
    expect(stats.bestCorrectStreak).toBe(2);
    expect(stats.totalCorrect).toBe(4);
    expect(stats.totalAnswered).toBe(5);
    expect(stats.accuracyPercent).toBe(80);

    // Grace window: 1 day later with no practice today keeps streak of 3 alive
    const nextDayStats = computeStudentStreaks({
      attempts: s.attempts,
      nowMs: nowMs + 24 * 60 * 60 * 1000,
    });
    expect(nextDayStats.dailyStreakDays).toBe(3);
    expect(nextDayStats.practicedToday).toBe(false);

    // Gap >= 2 days resets current daily streak to 0 while preserving bestDailyStreakDays
    const brokenStats = computeStudentStreaks({
      attempts: s.attempts,
      nowMs: nowMs + 2 * 24 * 60 * 60 * 1000,
    });
    expect(brokenStats.dailyStreakDays).toBe(0);
    expect(brokenStats.bestDailyStreakDays).toBe(3);

    // Leaderboard ranks STU-00001-1-1 #1 ahead of idle classmates
    const board = computeLeaderboardEntries(s, {
      teacherId: DEMO_TEACHER_ID,
      sortBy: 'daily',
      nowMs,
    });
    expect(board[0].studentId).toBe(DEMO_STUDENT_ID);
    expect(board[0].rank).toBe(1);
    expect(board[0].dailyStreakDays).toBe(3);
    expect(board.length).toBeGreaterThanOrEqual(3);
  });

  it('shows streaks on Student Home and ranks Student ID & Name on Student and Teacher Leaderboard tabs', async () => {
    const user = userEvent.setup({ delay: null });
    const base = createInitialState();
    const qs = base.bank.slice(0, 3);
    const nowIso = new Date().toISOString();

    const s1 = recordAssessmentSubmission(base, {
      assignmentId: 's1-run',
      assignmentTitle: 'Today Quiz',
      startedAt: nowIso,
      items: qs.map((question) => ({ sectionNumber: 1 as const, question })),
      answers: {
        [qs[0].id]: qs[0].correctIndex,
        [qs[1].id]: qs[1].correctIndex,
        [qs[2].id]: qs[2].correctIndex,
      },
      student: { accessId: 'STU-00001-1-2', displayName: 'Student 1-2' },
    }).nextState;
    window.localStorage.setItem('langualab:workspace:v1', JSON.stringify(s1));

    render(<App />);
    await signInWithId(user, DEMO_STUDENT_ID);

    // Home streak strip visible for Demo Student
    const streakRegion = screen.getByLabelText(/Your practice and correctness streaks/i);
    expect(within(streakRegion).getByText(/DAILY DRILLING/i)).toBeInTheDocument();
    expect(within(streakRegion).getByText(/Correctness Prizing/i)).toBeInTheDocument();

    // Jump to Leaderboard via button -> STU-00001-1-2 ranks #1 with 1 day daily & 3 correct
    await user.click(within(streakRegion).getByRole('button', { name: /View Leaderboard/i }));
    const boardRegion = screen.getByRole('region', { name: /Student streak leaderboard/i });
    expect(within(boardRegion).getByText('STU-00001-1-2')).toBeInTheDocument();
    expect(within(boardRegion).getByText('Student 1-2')).toBeInTheDocument();
    expect(within(boardRegion).getByText('STU-00001-1-1')).toBeInTheDocument();
    expect(within(boardRegion).getByText('You')).toBeInTheDocument();

    // Sort by Correctness Prizing
    await user.click(screen.getByRole('button', { name: /^Correctness Prizing$/i }));
    const rows = within(boardRegion).getAllByRole('row').slice(1);
    expect(rows[0].textContent).toContain('STU-00001-1-2');
    expect(rows[0].textContent).toContain('3');

    // Verify Teacher also has Leaderboard tab showing Student IDs & Names
    await user.click(screen.getByRole('button', { name: /Sign Out/i }));
    await signInWithId(user, DEMO_TEACHER_ID);
    const teacherNav = screen.getByRole('navigation', { name: /Teacher workspace/i });
    await user.click(within(teacherNav).getByRole('button', { name: /^Leaderboard$/i }));
    const teacherBoard = screen.getByRole('region', { name: /Student streak leaderboard/i });
    expect(within(teacherBoard).getByText('STU-00001-1-2')).toBeInTheDocument();
    expect(within(teacherBoard).getByText('Student 1-2')).toBeInTheDocument();
  });

  it('resets leaderboard weekly and sends winning notifications to Top 10 active students once per cycle', () => {
    const base = createInitialState();
    const qs = base.bank.slice(0, 12);
    // Use Wednesday 2026-06-10 so Mon-Sun current week is Jun 8 - Jun 14 and prev week is Jun 1 - Jun 7
    const nowMs = new Date(2026, 5, 10, 12, 0, 0).getTime();
    const currentWeek = getWeeklyLeaderboardWindow(nowMs);
    const prevWeek = getPreviousWeeklyLeaderboardWindow(nowMs);
    expect(currentWeek.weekKey).toBe('2026-06-08');
    expect(prevWeek.weekKey).toBe('2026-06-01');

    // Add 12 students assigned to DEMO_TEACHER_ID
    const extraStudents = Array.from({ length: 12 }, (_, idx) => {
      const n = idx + 1;
      const id = `STU-00001-1-${100 + n}`;
      return {
        id,
        role: 'student' as const,
        instituteId: '00001',
        teacherCode: '1',
        studentCode: String(100 + n),
        assignedTeacherId: DEMO_TEACHER_ID,
        label: `Weekly Student ${n}`,
        passwordHash: 'salt:hash',
        createdAt: new Date(prevWeek.startsAtMs).toISOString(),
      };
    });

    let state = {
      ...base,
      accessIds: [...base.accessIds.filter((c) => c.role !== 'student'), ...extraStudents],
    };

    // Give each of the 12 students activity in the previous week (student 1 gets 12 correct, student 12 gets 1 correct)
    for (let i = 0; i < 12; i += 1) {
      const stu = extraStudents[i];
      const count = 12 - i;
      const items = qs.slice(0, count).map((question) => ({ sectionNumber: 1 as const, question }));
      const answers: Record<string, number> = {};
      for (const item of items) answers[item.question.id] = item.question.correctIndex;
      const res = recordAssessmentSubmission(state, {
        assignmentId: `prev-${i}`,
        assignmentTitle: 'Prev Week Quiz',
        startedAt: new Date(prevWeek.startsAtMs + 3600_000).toISOString(),
        items,
        answers,
        student: { accessId: stu.id, displayName: stu.label },
      });
      state = {
        ...res.nextState,
        attempts: res.nextState.attempts.map((a) =>
          a.id === res.attempt.id
            ? { ...a, completedAt: new Date(prevWeek.startsAtMs + 7200_000).toISOString() }
            : a,
        ),
      };
    }

    // Current week leaderboard has reset cleanly to 0 for everyone
    const currentBoard = computeLeaderboardEntries(state, {
      teacherId: DEMO_TEACHER_ID,
      nowMs,
      weekWindow: currentWeek,
    });
    expect(currentBoard.every((e) => e.dailyStreakDays === 0 && e.currentCorrectStreak === 0)).toBe(true);

    // Award completed previous week -> exactly Top 10 get winning announcements (ranks #11 and #12 do NOT)
    const awarded = awardCompletedWeeklyLeaderboardCycle(state, nowMs);
    expect(awarded.awardedCount).toBe(10);
    const winMessages = awarded.nextState.teacherMessages.filter((m) =>
      m.assignmentTitle?.startsWith('Weekly Top 10'),
    );
    expect(winMessages).toHaveLength(10);
    expect(winMessages.every((m) => m.kind === 'announcement')).toBe(true);
    expect(winMessages.some((m) => m.studentId === extraStudents[0].id)).toBe(true);
    expect(winMessages.some((m) => m.studentId === extraStudents[9].id)).toBe(true);
    expect(winMessages.some((m) => m.studentId === extraStudents[10].id)).toBe(false);
    expect(winMessages.some((m) => m.studentId === extraStudents[11].id)).toBe(false);

    // Running again is idempotent (0 duplicate notifications sent)
    const secondRun = awardCompletedWeeklyLeaderboardCycle(awarded.nextState, nowMs);
    expect(secondRun.awardedCount).toBe(0);
    expect(secondRun.nextState.teacherMessages).toHaveLength(awarded.nextState.teacherMessages.length);
  });

  it('hides Class Announcements for individual accounts and enforces Class vs Global leaderboard scoping', async () => {
    const user = userEvent.setup({ delay: null });
    const state = createInitialState();

    // 1. Individual student Notifications popup hides Class Announcements and shows Personal Inbox
    const notifView = render(
      <NotificationsDialog
        open={true}
        messages={[]}
        isIndividualStudent={true}
        onMarkRead={() => undefined}
        onMarkAllRead={() => undefined}
        onClose={() => undefined}
      />,
    );
    expect(notifView.queryByRole('tab', { name: /Class Announcements/i })).not.toBeInTheDocument();
    expect(notifView.getByRole('tab', { name: /Personal Inbox/i })).toBeInTheDocument();
    notifView.unmount();

    // 2. Classroom student sees Class Leaderboard (default, scoped to TCH-00001-1) & can switch to Global Leaderboard
    const classBoard = render(
      <LeaderboardView
        state={state}
        teacherId={DEMO_TEACHER_ID}
        currentStudentId={DEMO_STUDENT_ID}
      />,
    );
    expect(classBoard.getByRole('heading', { name: /^Class Leaderboard$/i })).toBeInTheDocument();
    expect(classBoard.getByRole('button', { name: /^Class Leaderboard$/i })).toHaveAttribute('aria-pressed', 'true');
    // Individual student STU-00000-0-1 is NOT in the class leaderboard (total 100 in TCH-00001-1)
    expect(classBoard.getByRole('heading', { name: /Student Streak Rankings \(100\)/i })).toBeInTheDocument();

    // Switch to Global Leaderboard -> includes all eligible student IDs (1000 classroom + 100 individual = 1100)
    await user.click(classBoard.getByRole('button', { name: /^Global Leaderboard$/i }));
    expect(classBoard.getByRole('heading', { name: /^Global Leaderboard$/i })).toBeInTheDocument();
    expect(classBoard.getByRole('heading', { name: /Student Streak Rankings \(1100\)/i })).toBeInTheDocument();
    classBoard.unmount();

    // 3. Individual student sees Global Leaderboard ONLY (no Class Leaderboard button)
    const indBoard = render(
      <LeaderboardView
        state={state}
        isIndividualStudent={true}
        currentStudentId="STU-00000-0-1"
      />,
    );
    expect(indBoard.getByRole('heading', { name: /^Global Leaderboard$/i })).toBeInTheDocument();
    expect(indBoard.queryByRole('button', { name: /^Class Leaderboard$/i })).not.toBeInTheDocument();
    expect(indBoard.getByRole('heading', { name: /Student Streak Rankings \(1100\)/i })).toBeInTheDocument();
  });
});
